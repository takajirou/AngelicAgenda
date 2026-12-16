import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../src/database/database.service.js';
import { PostgresTweetContentRepository } from '../src/tweets/postgres-tweet-content.repository.js';
import { PostgresTweetFilterSettingsRepository } from '../src/tweet-filters/postgres-tweet-filter-settings.repository.js';
import { TweetFilterSettingsService } from '../src/tweet-filters/tweet-filter-settings.service.js';
import { notificationSourceFixtures } from './notification-source.fixtures.js';

describe('confirmed notification source accounts (PostgreSQL)', () => {
  const database = new DatabaseService();
  const tweets = new PostgresTweetContentRepository(database);
  const settings = new PostgresTweetFilterSettingsRepository(database);
  let userId: string;
  let otherUserId: string;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL)
      throw new Error(
        'TEST_DATABASE_URL must point to an isolated test database',
      );
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    await database.onModuleInit();
  });

  beforeEach(async () => {
    userId = randomUUID();
    otherUserId = randomUUID();
    for (const id of [userId, otherUserId]) {
      await database.query(
        `INSERT INTO app_users (id, email, password_salt, password_hash) VALUES ($1, $2, $3, $4)`,
        [id, `${id}@example.com`, Buffer.from('test'), Buffer.from('test')],
      );
    }
  });

  afterAll(async () => {
    await database.onModuleDestroy();
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it('restores only direct sources from legacy posts using the same rules as ingestion', async () => {
    for (const [index, fixture] of notificationSourceFixtures.entries()) {
      const authorHandle = `account${index}`;
      if (index !== 0) {
        await database.query(
          `INSERT INTO user_tweet_source_accounts (user_id, author_handle, author_display_name, last_seen_at) VALUES ($1, $2, '旧キャッシュ', '2026-12-01T00:00:00Z')`,
          [userId, authorHandle],
        );
      }
      const payload = fixture.payload;
      const nonEmpty = (value: string | undefined) =>
        value?.trim() || undefined;
      const rawPayload = {
        ...payload,
        data: { ...payload.data, uri: `/${authorHandle}/status/123` },
      };
      // タグとURLを揃え、ケースごとに独立した通知として保存する。
      const tweetId = `${index + 1000}`;
      const replaceId = (value: string | undefined) =>
        value?.replace(/123/g, tweetId);
      rawPayload.tag = replaceId(payload.tag);
      rawPayload.data.tag = replaceId(payload.data?.tag);
      rawPayload.data.uri = `/${authorHandle}/status/${tweetId}`;
      await tweets.save(
        userId,
        {
          tweetId,
          text:
            nonEmpty(payload.data?.body) ?? nonEmpty(payload.body) ?? '本文',
          authorDisplayName:
            nonEmpty(payload.data?.title) ?? nonEmpty(payload.title) ?? '公式',
          authorHandle,
          profileImageUrl: null,
          originalUrl: `https://x.com/i/web/status/${tweetId}`,
          notificationType: nonEmpty(payload.data?.type) ?? null,
          sourceTag:
            nonEmpty(rawPayload.data.tag) ?? nonEmpty(rawPayload.tag) ?? null,
          notifiedAt: null,
          receivedAt: new Date('2026-11-30T00:00:00Z'),
        },
        rawPayload,
      );
    }

    // 再起動で既存DBへの列追加・バックフィルとその冪等性を検証する。
    await database.onModuleDestroy();
    await database.onModuleInit();
    await database.onModuleDestroy();
    await database.onModuleInit();
    const accounts = await settings.listAccounts(userId);
    expect(accounts.map((account) => account.authorHandle).sort()).toEqual(
      notificationSourceFixtures
        .flatMap((fixture, index) =>
          fixture.direct ? [`account${index}`] : [],
        )
        .sort(),
    );
    expect(await settings.listAccounts(otherUserId)).toEqual([]);
    expect(
      accounts.every(
        (account) => account.authorDisplayName === '公式アカウント',
      ),
    ).toBe(true);
    const count = await database.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM user_tweet_contents WHERE user_id = $1',
      [userId],
    );
    expect(Number(count.rows[0].count)).toBe(notificationSourceFixtures.length);
  });

  it('does not list or apply legacy overrides for repost-only authors', async () => {
    await database.query(
      `INSERT INTO user_tweet_source_accounts (user_id, author_handle, author_display_name, last_seen_at) VALUES ($1, 'repost_only', 'RT先', now())`,
      [userId],
    );
    await database.query(
      `INSERT INTO user_tweet_filter_account_settings (user_id, author_handle, filtering_enabled, categories) VALUES ($1, 'repost_only', true, ARRAY['goods'])`,
      [userId],
    );
    expect(await settings.findAccount(userId, 'repost_only')).toBeNull();
    expect(
      (await settings.findAccountOverrides(userId)).has('repost_only'),
    ).toBe(false);
    expect(
      (await settings.listAccounts(userId)).some(
        (account) => account.authorHandle === 'repost_only',
      ),
    ).toBe(false);
    await expect(
      settings.saveAccount(userId, 'repost_only', {
        filteringEnabled: true,
        categories: ['goods'],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists direct sources even when their posts were filtered out and keeps user isolation', async () => {
    await tweets.saveSourceAccount(
      userId,
      'Direct_Only',
      '通知オンの公式',
      new Date('2026-11-30T12:00:00Z'),
    );
    await tweets.saveSourceAccount(
      userId,
      'Direct_Only',
      '古い名前',
      new Date('2026-11-29T12:00:00Z'),
    );
    expect(
      (await settings.listAccounts(userId)).find(
        (account) => account.authorHandle === 'direct_only',
      )?.authorDisplayName,
    ).toBe('通知オンの公式');
    await settings.saveAccount(userId, 'direct_only', {
      filteringEnabled: true,
      categories: ['goods'],
    });
    expect(await settings.findAccount(userId, 'direct_only')).toEqual({
      filteringEnabled: true,
      requireDate: true,
      categories: ['goods'],
    });
    expect(
      (await settings.findAccountOverrides(userId)).has('direct_only'),
    ).toBe(true);
    expect(await settings.findAccount(otherUserId, 'direct_only')).toBeNull();
    await expect(
      settings.saveAccount(otherUserId, 'direct_only', {
        filteringEnabled: true,
        categories: ['goods'],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('applies shared majorities to a new viewer and prioritizes personal overrides', async () => {
    const handle = 'r' + randomUUID().slice(0, 8);
    const service = new TweetFilterSettingsService(settings);
    const voters = [userId, randomUUID(), randomUUID()];
    for (const id of voters.slice(1)) {
      await database.query(
        `INSERT INTO app_users (id, email, password_salt, password_hash)
         VALUES ($1, $2, 'test', 'test')`,
        [id, `${id}@example.com`],
      );
    }
    for (const id of voters)
      await tweets.saveSourceAccount(id, handle, '公式', new Date());
    const vote = {
      filteringEnabled: true,
      requireDate: true,
      categories: ['event', 'media_appearance'] as const,
    };
    // 既存の個別設定も1人分として扱う。
    await database.query(
      `INSERT INTO user_tweet_filter_account_settings (user_id, author_handle, filtering_enabled, categories)
       VALUES ($1, $2, true, $3)`,
      [voters[0], handle, vote.categories],
    );
    await settings.saveAccount(voters[1], handle, {
      ...vote,
      categories: [...vote.categories],
    });
    expect(await settings.findRecommendations(voters[0])).toEqual(new Map());

    const goods = { filteringEnabled: true, categories: ['goods'] as const };
    for (let n = 0; n < 22; n++) {
      await settings.saveAccount(voters[2], handle, {
        ...goods,
        categories: [...goods.categories],
        requireDate: n % 2 === 0,
      });
    }
    const logCount = async (id: string) =>
      (
        await database.query<{ count: number }>(
          'SELECT count(*)::int AS count FROM tweet_filter_selection_history WHERE user_id = $1 AND author_handle = $2',
          [id, handle],
        )
      ).rows[0].count;
    expect(await logCount(voters[2])).toBe(20);
    await Promise.all(
      [vote.categories, [...vote.categories].reverse()].map((categories) =>
        settings.saveAccount(voters[1], handle, {
          ...vote,
          categories: [...categories],
        }),
      ),
    );
    expect(await logCount(voters[1])).toBe(1);

    expect(await settings.findRecommendations(otherUserId)).toEqual(new Map());
    await tweets.saveSourceAccount(otherUserId, handle, '公式', new Date());
    const recommended = {
      filteringEnabled: true,
      requireDate: false,
      categories: [...vote.categories],
    };
    expect((await service.listAccounts(otherUserId))[0]).toMatchObject({
      ...recommended,
      isOverridden: false,
      isRecommended: true,
    });
    expect(
      (await service.getRuleSet(otherUserId)).accountOverrides.get(handle),
    ).toEqual(recommended);
    expect(
      await service.findEffective(otherUserId, handle.toUpperCase()),
    ).toEqual(recommended);
    expect(await logCount(otherUserId)).toBe(0);

    const manual = {
      filteringEnabled: false,
      requireDate: true,
      categories: ['event'] as const,
    };
    await settings.saveAccount(otherUserId, handle, {
      ...manual,
      categories: [...manual.categories],
    });
    expect(
      (await service.getRuleSet(otherUserId)).accountOverrides.get(handle),
    ).toEqual(manual);
    expect((await service.listAccounts(otherUserId))[0]).toMatchObject({
      isOverridden: true,
      isRecommended: false,
    });
    // 4人中2人の支持は過半数に届かない。「すべてのポスト」も分母に含む。
    expect(await settings.findRecommendations(otherUserId)).toEqual(new Map());
    await settings.deleteAccount(otherUserId, handle);
    expect(await logCount(otherUserId)).toBe(0);
    expect(await service.findEffective(otherUserId, handle)).toEqual(
      recommended,
    );

    // 本人の2回の選択が割れたとき、両方に含まれる種類だけがその人の票になる。
    await settings.saveAccount(voters[1], handle, {
      filteringEnabled: true,
      categories: ['event'],
    });
    expect(
      (await settings.findRecommendations(otherUserId)).get(handle),
    ).toEqual(['event']);
    await settings.saveAccount(voters[1], handle, {
      ...vote,
      categories: [...vote.categories],
    });
    expect(
      (await settings.findRecommendations(otherUserId)).get(handle),
    ).toEqual(vote.categories);

    await database.query('DELETE FROM app_users WHERE id = $1', [voters[1]]);
    expect(await logCount(voters[1])).toBe(0);
    expect(
      (await service.getRuleSet(otherUserId)).accountOverrides.has(handle),
    ).toBe(false);
  });

  it('round-trips new categories and independent date flags for defaults and account overrides', async () => {
    await tweets.saveSourceAccount(
      userId,
      'official',
      '公式',
      new Date('2026-12-09T00:00:00Z'),
    );
    const defaults = {
      filteringEnabled: true,
      requireDate: false,
      categories: ['media_appearance', 'event', 'important_update'] as const,
    };
    const override = {
      filteringEnabled: true,
      requireDate: true,
      categories: ['livestream', 'game_event'] as const,
    };
    await settings.save(userId, {
      ...defaults,
      categories: [...defaults.categories],
    });
    await settings.saveAccount(userId, 'official', {
      ...override,
      categories: [...override.categories],
    });
    expect(await settings.find(userId)).toEqual(defaults);
    expect(await settings.findAccount(userId, 'official')).toEqual(override);
    expect((await settings.listAccounts(userId))[0].settings).toEqual(override);
    expect(await settings.find(otherUserId)).toBeNull();
    expect(await settings.findAccount(otherUserId, 'official')).toBeNull();
    await settings.deleteAccount(userId, 'official');
    expect((await settings.listAccounts(userId))[0].settings).toBeNull();
    expect(await settings.find(userId)).toEqual(defaults);
  });
});
