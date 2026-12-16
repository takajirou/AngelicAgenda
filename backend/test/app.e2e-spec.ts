import {
  INestApplication,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import {
  AppAuthGuard,
  type AuthenticatedRequest,
} from '../src/auth/app-auth.guard.js';
import { AuthService } from '../src/auth/auth.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { AngelicAngelService } from '../src/integrations/angelic-angel/angelic-angel.service.js';
import { AppModule } from '../src/app.module.js';
import type { TweetContent } from '../src/tweets/tweet-content.model.js';
import { TweetContentRepository } from '../src/tweets/tweet-content.repository.js';
import { XProfileService } from '../src/x-profiles/x-profile.service.js';
import { tweetFilterCategories } from '../src/tweet-filters/tweet-filter.model.js';
import { TweetFilterSettingsRepository } from '../src/tweet-filters/tweet-filter-settings.repository.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.com',
  };
  const authToken = 'test-session-token';
  const provision = vi.fn();
  const disconnect = vi.fn();
  const verifyWebhookRoute = vi.fn();
  const saveTweet = vi.fn();
  const saveSourceAccount = vi.fn();
  const findLatestTweets = vi.fn();
  const getXProfile = vi.fn();
  const findFilterSettings = vi.fn();
  const saveFilterSettings = vi.fn();
  const findAccountFilterSettings = vi.fn();
  const findAccountFilterOverrides = vi.fn();
  const findRecommendations = vi.fn();
  const listFilterAccounts = vi.fn();
  const saveAccountFilterSettings = vi.fn();
  const deleteAccountFilterSettings = vi.fn();
  const authSession = {
    token: authToken,
    expiresAt: '2026-12-01T00:00:00.000Z',
    user,
  };

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({})
      .overrideProvider(AuthService)
      .useValue({
        register: vi.fn(async () => authSession),
        login: vi.fn(async () => authSession),
        logout: vi.fn(),
        deleteAccount: vi.fn(),
      })
      .overrideGuard(AppAuthGuard)
      .useValue({
        canActivate: (context: {
          switchToHttp: () => { getRequest: () => AuthenticatedRequest };
        }) => {
          const incoming = context.switchToHttp().getRequest();
          if (incoming.header('authorization') !== `Bearer ${authToken}`) {
            throw new UnauthorizedException();
          }
          incoming.appUser = user;
          incoming.appSessionToken = authToken;
          return true;
        },
      })
      .overrideProvider(AngelicAngelService)
      .useValue({
        provision,
        disconnect,
        isConnected: vi.fn(async () => true),
        verifyWebhookRoute,
      })
      .overrideProvider(TweetContentRepository)
      .useValue({
        saveSourceAccount,
        save: saveTweet,
        findLatest: findLatestTweets,
      })
      .overrideProvider(XProfileService)
      .useValue({ getByUsername: getXProfile })
      .overrideProvider(TweetFilterSettingsRepository)
      .useValue({
        find: findFilterSettings,
        save: saveFilterSettings,
        findAccount: findAccountFilterSettings,
        findAccountOverrides: findAccountFilterOverrides,
        findRecommendations,
        listAccounts: listFilterAccounts,
        saveAccount: saveAccountFilterSettings,
        deleteAccount: deleteAccountFilterSettings,
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    provision.mockReset();
    disconnect.mockReset();
    verifyWebhookRoute.mockReset();
    saveTweet.mockReset();
    saveSourceAccount.mockReset();
    findLatestTweets.mockReset();
    getXProfile.mockReset();
    findFilterSettings.mockReset();
    saveFilterSettings.mockReset();
    findAccountFilterSettings.mockReset();
    findAccountFilterOverrides.mockReset();
    findRecommendations.mockReset().mockResolvedValue(new Map());
    listFilterAccounts.mockReset();
    saveAccountFilterSettings.mockReset();
    deleteAccountFilterSettings.mockReset();
    saveTweet.mockImplementation(
      async (_userId: string, tweet: TweetContent) => ({
        duplicate: false,
        tweet,
      }),
    );
    saveSourceAccount.mockResolvedValue(undefined);
    findLatestTweets.mockResolvedValue([]);
    findFilterSettings.mockResolvedValue(null);
    findAccountFilterSettings.mockResolvedValue(null);
    findAccountFilterOverrides.mockResolvedValue(new Map());
    listFilterAccounts.mockResolvedValue([]);
    saveFilterSettings.mockImplementation(
      async (_userId, settings) => settings,
    );
    saveAccountFilterSettings.mockImplementation(
      async (_userId, _authorHandle, settings) => settings,
    );
    deleteAccountFilterSettings.mockResolvedValue(undefined);
    getXProfile.mockResolvedValue({
      status: 'cached',
      profile: {
        xUserId: '987654321',
        username: 'official',
        displayName: '公式アカウント',
        profileImageUrl:
          'https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg',
        fetchedAt: new Date('2026-10-29T12:00:00.000Z'),
      },
    });
    await app.init();
  });

  it('/health (GET)', () =>
    request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok' }));

  it('/auth/register creates an app session', () =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: user.email, password: 'password-1234' })
      .expect(201)
      .expect(authSession));

  it('/auth/register validates credentials', () =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'invalid', password: 'short' })
      .expect(400));

  it('/auth/register rate limits repeated attempts', async () => {
    const credentials = { email: user.email, password: 'password-1234' };
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send(credentials)
        .expect(201);
    }
    await request(app.getHttpServer())
      .post('/auth/register')
      .send(credentials)
      .expect(429);
  });

  it('/integrations/angelic-angel/session requires an app session', () =>
    request(app.getHttpServer())
      .post('/integrations/angelic-angel/session')
      .send({ authToken: 'a'.repeat(32), ct0: 'b'.repeat(32) })
      .expect(401));

  it('/integrations/angelic-angel/session provisions only the current user', async () => {
    const credentials = { authToken: 'a'.repeat(32), ct0: 'b'.repeat(32) };
    await request(app.getHttpServer())
      .post('/integrations/angelic-angel/session')
      .set('Authorization', `Bearer ${authToken}`)
      .send(credentials)
      .expect(200)
      .expect({ status: 'registered' });
    expect(provision).toHaveBeenCalledWith(user.id, credentials);
  });

  it('/webhooks/x routes content to the signed user', async () => {
    const signature = 'signed-route';
    await request(app.getHttpServer())
      .post(`/webhooks/x/${user.id}/${signature}`)
      .send({
        title: '公式アカウント',
        body: '予約販売は11月1日までです',
        data: { type: 'tweet', uri: 'https://x.com/official/status/123' },
      })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          status: 'accepted',
          tweet: {
            tweetId: '123',
            announcementDates: [{ text: '11月1日', kind: 'deadline' }],
            profileImageUrl:
              'https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg',
          },
        });
      });
    expect(verifyWebhookRoute).toHaveBeenCalledWith(user.id, signature);
    expect(saveTweet).toHaveBeenCalledWith(
      user.id,
      expect.objectContaining({ tweetId: '123' }),
      expect.any(Object),
    );
  });

  it('keeps concrete event details from notification ingestion through the app list', async () => {
    const text =
      '【TV出演情報】\n番組名：音楽の時間\n2026年12月25日19:00〜21:00\n出演：Novelbright、なとり\n会場：東京スタジオ';
    const ingestion = await request(app.getHttpServer())
      .post(`/webhooks/x/${user.id}/signed-route`)
      .send({
        title: 'Novelbright OFFICIAL',
        body: text,
        data: { type: 'tweet', uri: 'https://x.com/official/status/123' },
      })
      .expect(200);
    const candidate = ingestion.body.tweet.calendarCandidates[0];
    expect(candidate).toMatchObject({
      title: '音楽の時間',
      location: '東京スタジオ',
      requiresReview: false,
      details: {
        eventName: '音楽の時間',
        performers: ['Novelbright', 'なとり'],
        performersSource: 'body',
      },
    });
    findLatestTweets.mockResolvedValueOnce([
      saveTweet.mock.calls[0][1] as TweetContent,
    ]);
    await request(app.getHttpServer())
      .get('/tweets')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body[0].calendarCandidates[0]).toEqual(candidate);
      });
  });

  it('/webhooks/x ignores notifications other than tweets', async () => {
    const signature = 'signed-route';
    await request(app.getHttpServer())
      .post(`/webhooks/x/${user.id}/${signature}`)
      .send({
        title: '公式アカウント',
        body: 'あなたへのメンションです',
        data: { type: 'mention', uri: 'https://x.com/official/status/123' },
      })
      .expect(200)
      .expect({ status: 'ignored', reason: 'not_a_tweet_notification' });

    expect(verifyWebhookRoute).toHaveBeenCalledWith(user.id, signature);
    expect(saveTweet).not.toHaveBeenCalled();
  });

  it('/webhooks/x preserves posts while /tweets applies dated display filters', async () => {
    findFilterSettings.mockResolvedValue({
      filteringEnabled: true,
      categories: ['goods'],
    });
    for (const [tweetId, text, expectedStatus] of [
      ['201', 'グッズの予約販売を開始しました', 'accepted'],
      ['202', 'グッズの予約販売は12/7 23:59まで', 'accepted'],
      ['203', 'ライブチケット先行受付は12/7まで', 'accepted'],
    ]) {
      await request(app.getHttpServer())
        .post(`/webhooks/x/${user.id}/signed-route`)
        .send({
          title: '公式',
          body: text,
          data: {
            type: 'tweet',
            uri: `https://x.com/official/status/${tweetId}`,
          },
        })
        .expect(200)
        .expect(({ body }) => expect(body.status).toBe(expectedStatus));
    }
    expect(saveTweet).toHaveBeenCalledTimes(3);
    const savedTweet = saveTweet.mock.calls[1][1] as TweetContent;
    findLatestTweets.mockResolvedValueOnce([
      { ...savedTweet, tweetId: '200', text: 'グッズの予約販売を開始しました' },
      savedTweet,
    ]);
    await request(app.getHttpServer())
      .get('/tweets')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(1);
        expect(body[0]).toMatchObject({
          tweetId: '202',
          text: 'グッズの予約販売は12/7 23:59まで',
          announcementDates: [{ text: '12/7 23:59', kind: 'deadline' }],
        });
      });
  });

  it('/tweet-filter-settings returns defaults and saves user preferences', async () => {
    await request(app.getHttpServer())
      .get('/tweet-filter-settings')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect({
        filteringEnabled: false,
        requireDate: false,
        categories: tweetFilterCategories,
      });

    await request(app.getHttpServer())
      .put('/tweet-filter-settings')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ filteringEnabled: true, categories: ['goods'] })
      .expect(200)
      .expect({
        filteringEnabled: true,
        requireDate: true,
        categories: ['goods'],
      });

    expect(saveFilterSettings).toHaveBeenCalledWith(user.id, {
      filteringEnabled: true,
      requireDate: true,
      categories: ['goods'],
    });
  });

  it('saves all 31 categories and an independent date condition', async () => {
    const settings = {
      filteringEnabled: true,
      requireDate: false,
      categories: [...tweetFilterCategories],
    };
    await request(app.getHttpServer())
      .put('/tweet-filter-settings')
      .set('Authorization', `Bearer ${authToken}`)
      .send(settings)
      .expect(200)
      .expect(settings);
    expect(saveFilterSettings).toHaveBeenCalledWith(user.id, settings);
    await request(app.getHttpServer())
      .put('/tweet-filter-settings/accounts/Official')
      .set('Authorization', `Bearer ${authToken}`)
      .send(settings)
      .expect(200)
      .expect(settings);
    expect(saveAccountFilterSettings).toHaveBeenCalledWith(
      user.id,
      'official',
      settings,
    );
  });

  it.each([
    { filteringEnabled: true, categories: [] },
    { filteringEnabled: true, categories: ['event', 'event'] },
    {
      filteringEnabled: true,
      categories: ['media_appearance'],
      requireDate: 'false',
    },
    { filteringEnabled: true, categories: ['event'], requireDate: null },
  ])('rejects invalid filter settings: %j', async (settings) => {
    await request(app.getHttpServer())
      .put('/tweet-filter-settings')
      .set('Authorization', `Bearer ${authToken}`)
      .send(settings)
      .expect(400);
    expect(saveFilterSettings).not.toHaveBeenCalled();
  });

  it('shows undated appearances and events when selected, using OR between categories', async () => {
    const defaults = {
      filteringEnabled: true,
      requireDate: false,
      categories: ['media_appearance', 'event'],
    };
    findFilterSettings.mockResolvedValue(defaults);
    const rows = [
      { id: '601', text: 'テレビ番組出演が決定しました' },
      { id: '602', text: 'トークショー開催決定' },
      { id: '603', text: 'グッズの予約販売を開始します' },
    ];
    for (const row of rows) {
      await request(app.getHttpServer())
        .post(`/webhooks/x/${user.id}/signed-route`)
        .send({
          title: '公式',
          body: row.text,
          data: { type: 'tweet', uri: `/official/status/${row.id}` },
        })
        .expect(200)
        .expect(({ body }) => expect(body.status).toBe('accepted'));
    }
    findLatestTweets.mockResolvedValue(
      saveTweet.mock.calls.map((call) => call[1] as TweetContent),
    );
    await request(app.getHttpServer())
      .get('/tweets')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.map((tweet: { tweetId: string }) => tweet.tweetId)).toEqual(
          ['601', '602'],
        );
        expect(
          body.every(
            (tweet: { announcementDates: unknown[] }) =>
              tweet.announcementDates.length === 0,
          ),
        ).toBe(true);
      });
    findFilterSettings.mockResolvedValue({ ...defaults, requireDate: true });
    await request(app.getHttpServer())
      .get('/tweets')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect([]);
    expect(saveTweet).toHaveBeenCalledTimes(3);
  });

  it('applies a source recommendation to the feed on the first visit without saving a preference', async () => {
    findRecommendations.mockResolvedValue(
      new Map([['official', ['media_appearance']]]),
    );
    listFilterAccounts.mockResolvedValue([
      {
        authorHandle: 'official',
        authorDisplayName: '公式',
        profileImageUrl: null,
        settings: null,
      },
    ]);
    for (const [handle, tweetId, text] of [
      ['official', '701', 'テレビ番組出演が決定しました'],
      ['official', '702', 'グッズの予約販売を開始しました'],
      ['another', '703', 'グッズの予約販売を開始しました'],
    ]) {
      await request(app.getHttpServer())
        .post(`/webhooks/x/${user.id}/signed-route`)
        .send({
          title: '公式',
          body: text,
          data: { type: 'tweet', uri: `/${handle}/status/${tweetId}` },
        })
        .expect(200);
    }
    findLatestTweets.mockResolvedValue(
      saveTweet.mock.calls.map((call) => call[1]),
    );
    await request(app.getHttpServer())
      .get('/tweet-filter-settings/accounts')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect(({ body }) =>
        expect(body[0]).toMatchObject({
          categories: ['media_appearance'],
          isRecommended: true,
          isOverridden: false,
          requireDate: false,
        }),
      );
    await request(app.getHttpServer())
      .get('/tweets')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect(({ body }) =>
        expect(body.map((tweet: TweetContent) => tweet.tweetId)).toEqual([
          '701',
          '703',
        ]),
      );
    expect(saveAccountFilterSettings).not.toHaveBeenCalled();
  });

  it('/tweet-filter-settings rejects unsupported categories', () =>
    request(app.getHttpServer())
      .put('/tweet-filter-settings')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ filteringEnabled: true, categories: ['sports'] })
      .expect(400));

  it('/tweet-filter-settings/accounts rejects an invalid X handle', () =>
    request(app.getHttpServer())
      .put('/tweet-filter-settings/accounts/invalid-handle')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ filteringEnabled: true, categories: ['goods'] })
      .expect(400));

  it('/tweet-filter-settings/accounts rejects unconfirmed authors with 404', async () => {
    saveAccountFilterSettings.mockRejectedValueOnce(
      new NotFoundException('Account has no confirmed direct notification'),
    );
    await request(app.getHttpServer())
      .put('/tweet-filter-settings/accounts/repost_only')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ filteringEnabled: true, categories: ['goods'] })
      .expect(404);
  });

  it('lists direct notification sources without adding repost authors', async () => {
    const accounts = new Map<
      string,
      {
        authorHandle: string;
        authorDisplayName: string;
        profileImageUrl: null;
        settings: null;
      }
    >();
    saveSourceAccount.mockImplementation(
      async (_userId, authorHandle: string, authorDisplayName: string) => {
        accounts.set(authorHandle, {
          authorHandle,
          authorDisplayName,
          profileImageUrl: null,
          settings: null,
        });
      },
    );
    listFilterAccounts.mockImplementation(async () => [...accounts.values()]);
    findFilterSettings.mockResolvedValue({
      filteringEnabled: true,
      categories: ['goods'],
    });

    for (const notification of [
      {
        handle: 'repost_only',
        id: '501',
        tag: 'tweet-999',
        text: 'グッズ予約は12/7まで',
        status: 'accepted',
      },
      {
        handle: 'followed',
        id: '502',
        tag: 'tweet-502',
        text: 'グッズ予約は12/7まで',
        status: 'accepted',
      },
      {
        handle: 'repost_target',
        id: '503',
        tag: 'tweet-503',
        text: 'グッズ予約は12/7まで',
        scribeTarget: 'retweet',
        status: 'accepted',
      },
      {
        handle: 'filtered_source',
        id: '504',
        tag: 'tweet-504',
        text: 'グッズ予約受付開始',
        status: 'accepted',
      },
    ]) {
      await request(app.getHttpServer())
        .post(`/webhooks/x/${user.id}/signed-route`)
        .send({
          title: '公式',
          body: notification.text,
          data: {
            type: 'tweet',
            uri: `/${notification.handle}/status/${notification.id}`,
            tag: notification.tag,
            scribe_target: notification.scribeTarget,
          },
        })
        .expect(200)
        .expect(({ body }) => expect(body.status).toBe(notification.status));
    }
    await request(app.getHttpServer())
      .get('/tweet-filter-settings/accounts')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(
          body.map((account: { authorHandle: string }) => account.authorHandle),
        ).toEqual(['followed', 'filtered_source']);
      });
    expect(saveTweet).toHaveBeenCalledTimes(4);
  });

  it('/tweet-filter-settings/accounts manages account overrides', async () => {
    listFilterAccounts.mockResolvedValueOnce([
      {
        authorHandle: 'official',
        authorDisplayName: '公式アカウント',
        profileImageUrl: null,
        settings: null,
      },
    ]);
    await request(app.getHttpServer())
      .get('/tweet-filter-settings/accounts')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect([
        {
          authorHandle: 'official',
          authorDisplayName: '公式アカウント',
          profileImageUrl: null,
          filteringEnabled: false,
          requireDate: false,
          categories: tweetFilterCategories,
          isOverridden: false,
          isRecommended: false,
        },
      ]);

    await request(app.getHttpServer())
      .put('/tweet-filter-settings/accounts/Official')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ filteringEnabled: true, categories: ['goods'] })
      .expect(200)
      .expect({
        filteringEnabled: true,
        requireDate: true,
        categories: ['goods'],
      });
    expect(saveAccountFilterSettings).toHaveBeenCalledWith(
      user.id,
      'official',
      { filteringEnabled: true, requireDate: true, categories: ['goods'] },
    );

    await request(app.getHttpServer())
      .delete('/tweet-filter-settings/accounts/official')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(204);
    expect(deleteAccountFilterSettings).toHaveBeenCalledWith(
      user.id,
      'official',
    );
  });

  it('/tweets returns only the current user content', async () => {
    findLatestTweets.mockResolvedValueOnce([
      {
        tweetId: '123',
        text: '本文',
        authorDisplayName: '公式',
        authorHandle: 'official',
        profileImageUrl:
          'https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg',
        originalUrl: 'https://x.com/i/web/status/123',
        notificationType: 'tweet',
        sourceTag: null,
        notifiedAt: null,
        receivedAt: new Date('2026-10-29T12:00:00.000Z'),
      },
    ]);
    await request(app.getHttpServer())
      .get('/tweets?limit=10')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);
    expect(findLatestTweets).toHaveBeenCalledWith(user.id, 10);
  });

  afterEach(async () => app.close());
});
