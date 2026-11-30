import type { XNotificationWebhookDto } from './tweet-content.dto.js';
import type { XProfile } from '../x-profiles/x-profile.model.js';
import { XProfileService } from '../x-profiles/x-profile.service.js';
import type { TweetContent } from './tweet-content.model.js';
import { TweetContentRepository } from './tweet-content.repository.js';
import { TweetContentService } from './tweet-content.service.js';
import { TweetClassifierService } from '../tweet-filters/tweet-classifier.service.js';
import { TweetFilterSettingsService } from '../tweet-filters/tweet-filter-settings.service.js';

class FakeTweetContentRepository extends TweetContentRepository {
  readonly saveSourceAccount = vi.fn(
    async (
      _userId: string,
      _authorHandle: string,
      _authorDisplayName: string,
      _lastSeenAt: Date,
    ) => undefined,
  );
  readonly save = vi.fn(
    async (
      _userId: string,
      tweet: TweetContent,
      _rawPayload: Readonly<Record<string, unknown>>,
    ) => ({ duplicate: false, tweet }),
  );
  readonly findLatest = vi.fn(
    async (_userId: string, _limit: number) => [] as TweetContent[],
  );
}

describe('TweetContentService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const profile: XProfile = {
    xUserId: '987654321',
    username: 'officialacct',
    displayName: '公式アカウント',
    profileImageUrl:
      'https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg',
    fetchedAt: new Date('2026-10-29T12:00:00.000Z'),
  };
  let repository: FakeTweetContentRepository;
  let getProfileByUsername: ReturnType<typeof vi.fn>;
  let findFilterSettings: ReturnType<typeof vi.fn>;
  let getFilterRuleSet: ReturnType<typeof vi.fn>;
  let service: TweetContentService;

  beforeEach(() => {
    repository = new FakeTweetContentRepository();
    getProfileByUsername = vi.fn().mockResolvedValue({
      status: 'cached',
      profile,
    });
    findFilterSettings = vi.fn().mockResolvedValue(null);
    getFilterRuleSet = vi.fn().mockResolvedValue({
      defaultSettings: {
        filteringEnabled: false,
        categories: ['live_ticket', 'goods'],
      },
      accountOverrides: new Map(),
    });
    service = new TweetContentService(
      repository,
      {
        getByUsername: getProfileByUsername,
      } as unknown as XProfileService,
      new TweetClassifierService(),
      {
        findEffective: findFilterSettings,
        getRuleSet: getFilterRuleSet,
      } as unknown as TweetFilterSettingsService,
    );
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-29T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('extracts tweet text and metadata from a notification', async () => {
    const payload: XNotificationWebhookDto = {
      title: 'fallback title',
      body: 'fallback body',
      timestamp: 1_793_273_400_000,
      tag: 'tweet_1234567890123456789',
      data: {
        type: 'tweet',
        uri: 'https://x.com/officialacct/status/1234567890123456789?ref=push',
        title: '公式アカウント',
        body: '  先行抽選は11月1日までです。  ',
      },
    };

    const result = await service.ingest(userId, payload);

    expect(result).toEqual({
      status: 'accepted',
      duplicate: false,
      tweet: {
        tweetId: '1234567890123456789',
        text: '先行抽選は11月1日までです。',
        announcementDates: [{ text: '11月1日', kind: 'deadline' }],
        authorDisplayName: '公式アカウント',
        authorHandle: 'officialacct',
        profileImageUrl:
          'https://pbs.twimg.com/profile_images/987654321/icon_normal.jpg',
        originalUrl: 'https://x.com/i/web/status/1234567890123456789',
        notificationType: 'tweet',
        sourceTag: 'tweet_1234567890123456789',
        notifiedAt: '2026-10-29T11:30:00.000Z',
        receivedAt: '2026-10-29T12:00:00.000Z',
      },
    });
    expect(repository.save).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({ tweetId: '1234567890123456789' }),
      payload,
    );
    expect(getProfileByUsername).toHaveBeenCalledWith('officialacct');
  });

  it('uses top-level text and handles the generic status URL', async () => {
    const result = await service.ingest(userId, {
      title: '@official',
      body: '予約販売を開始しました',
      timestamp: 1_793_273_400,
      data: {
        type: 'tweet',
        uri: 'https://twitter.com/i/web/status/20',
      },
    });

    expect(result).toMatchObject({
      status: 'accepted',
      tweet: {
        tweetId: '20',
        text: '予約販売を開始しました',
        authorHandle: null,
        profileImageUrl: null,
        notifiedAt: '2026-10-29T11:30:00.000Z',
      },
    });
    expect(getProfileByUsername).not.toHaveBeenCalled();
  });

  it('accepts the relative status path used by X Web Push', async () => {
    const result = await service.ingest(userId, {
      title: '公式アカウント',
      body: 'ライブ先行受付を開始しました',
      data: {
        type: 'tweet',
        uri: '/official/status/1234567890123456789',
      },
    });

    expect(result).toMatchObject({
      status: 'accepted',
      tweet: {
        tweetId: '1234567890123456789',
        authorHandle: 'official',
        originalUrl: 'https://x.com/i/web/status/1234567890123456789',
      },
    });
  });

  it('falls back to top-level values when nested strings are empty', async () => {
    const result = await service.ingest(userId, {
      title: '公式',
      body: '受付中です',
      tag: 'tweet_21',
      data: {
        type: 'tweet',
        uri: 'https://x.com/official/status/21',
        title: '  ',
        body: '',
        tag: '',
      },
    });

    expect(result).toMatchObject({
      status: 'accepted',
      tweet: {
        text: '受付中です',
        authorDisplayName: '公式',
        sourceTag: 'tweet_21',
      },
    });
  });

  it.each([
    {
      title: '公式',
      body: '本文',
      data: { uri: 'https://example.com/user/status/123' },
    },
    {
      title: '公式',
      data: { uri: 'https://x.com/user/status/123' },
    },
    {
      title: '公式',
      body: '本文',
      data: { uri: 'https://x.com/settings/notifications' },
    },
  ] satisfies XNotificationWebhookDto[])(
    'ignores a payload that does not contain tweet content',
    async (payload) => {
      await expect(service.ingest(userId, payload)).resolves.toEqual({
        status: 'ignored',
        reason: 'not_a_tweet_notification',
      });
      expect(repository.save).not.toHaveBeenCalled();
    },
  );

  it('ignores a non-tweet notification even when it references a post', async () => {
    await expect(
      service.ingest(userId, {
        title: '公式',
        body: '本文',
        data: {
          type: 'mention',
          uri: 'https://x.com/official/status/123',
        },
      }),
    ).resolves.toEqual({
      status: 'ignored',
      reason: 'not_a_tweet_notification',
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('stores a tweet that matches the selected category', async () => {
    findFilterSettings.mockResolvedValueOnce({
      filteringEnabled: true,
      categories: ['live_ticket'],
    });

    await expect(
      service.ingest(userId, {
        title: '公式',
        body: 'ライブチケットの先行抽選受付は11月1日まで',
        data: { type: 'tweet', uri: 'https://x.com/official/status/124' },
      }),
    ).resolves.toMatchObject({ status: 'accepted' });
    expect(repository.save).toHaveBeenCalledOnce();
  });

  it('ignores a tweet that does not match the selected category', async () => {
    findFilterSettings.mockResolvedValueOnce({
      filteringEnabled: true,
      categories: ['goods'],
    });

    await expect(
      service.ingest(userId, {
        title: '公式',
        body: 'ライブチケットの先行抽選受付は11月1日まで',
        data: {
          type: 'tweet',
          uri: 'https://x.com/official/status/125',
          tag: 'tweet-125',
        },
      }),
    ).resolves.toEqual({
      status: 'ignored',
      reason: 'filtered_by_preferences',
    });
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.saveSourceAccount).toHaveBeenCalledWith(
      userId,
      'official',
      '公式',
      new Date('2026-10-29T12:00:00.000Z'),
    );
    expect(getProfileByUsername).not.toHaveBeenCalled();
  });

  it.each(['ライブチケットの先行受付開始', 'グッズの予約販売開始'])(
    'excludes undated announcements when filtering: %s',
    async (text) => {
      findFilterSettings.mockResolvedValueOnce({
        filteringEnabled: true,
        categories: ['live_ticket', 'goods'],
      });
      await expect(
        service.ingest(userId, {
          title: '12/1公式',
          body: text,
          data: { type: 'tweet', uri: 'https://x.com/official/status/126' },
        }),
      ).resolves.toEqual({
        status: 'ignored',
        reason: 'filtered_by_preferences',
      });
      expect(repository.save).not.toHaveBeenCalled();
    },
  );

  it('returns the stored row when the notification is a duplicate', async () => {
    repository.save.mockImplementationOnce(async (_userId, tweet) => ({
      duplicate: true,
      tweet: { ...tweet, text: '最初の予約締切は11月1日まで' },
    }));

    const result = await service.ingest(userId, {
      title: '公式',
      body: '再送された本文では11月2日まで',
      data: { type: 'tweet', uri: 'https://x.com/official/status/123' },
    });

    expect(result).toMatchObject({
      status: 'accepted',
      duplicate: true,
      tweet: {
        text: '最初の予約締切は11月1日まで',
        announcementDates: [{ text: '11月1日', kind: 'deadline' }],
      },
    });
  });

  it('stores the notification when profile lookup fails', async () => {
    getProfileByUsername.mockRejectedValueOnce(new Error('X API unavailable'));

    const result = await service.ingest(userId, {
      title: '公式',
      body: '受付中です',
      data: { type: 'tweet', uri: 'https://x.com/official/status/456' },
    });

    expect(result).toMatchObject({
      status: 'accepted',
      tweet: {
        tweetId: '456',
        profileImageUrl: null,
      },
    });
    expect(repository.save).toHaveBeenCalledOnce();
  });

  it.each([
    { tag: 'tweet-999', body: 'グッズの予約販売は12/7まで' },
    { tag: 'tweet-456', body: 'RT @original: グッズの予約販売は12/7まで' },
    { tag: undefined, body: 'グッズの予約販売は12/7まで' },
  ])(
    'stores posts without promoting unverified or repost authors to settings: %s',
    async ({ tag, body }) => {
      await expect(
        service.ingest(userId, {
          title: 'RT先の作者',
          body,
          data: { type: 'tweet', uri: '/original/status/456', tag },
        }),
      ).resolves.toMatchObject({ status: 'accepted' });
      expect(repository.save).toHaveBeenCalledOnce();
      expect(repository.saveSourceAccount).not.toHaveBeenCalled();
    },
  );

  it('registers a direct source before an undated post is excluded', async () => {
    findFilterSettings.mockResolvedValueOnce({
      filteringEnabled: true,
      categories: ['goods'],
    });
    await expect(
      service.ingest(userId, {
        title: '公式',
        body: 'グッズの販売を開始します',
        data: { type: 'tweet', uri: '/official/status/456', tag: 'tweet-456' },
      }),
    ).resolves.toEqual({
      status: 'ignored',
      reason: 'filtered_by_preferences',
    });
    expect(repository.saveSourceAccount).toHaveBeenCalledWith(
      userId,
      'official',
      '公式',
      new Date('2026-10-29T12:00:00.000Z'),
    );
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('serializes dates when listing saved tweets', async () => {
    repository.findLatest.mockResolvedValueOnce([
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
        receivedAt: new Date('2026-10-29T10:00:00.000Z'),
      },
    ]);

    await expect(service.findLatest(userId, 10)).resolves.toEqual([
      expect.objectContaining({
        tweetId: '123',
        notifiedAt: null,
        receivedAt: '2026-10-29T10:00:00.000Z',
        announcementDates: [],
      }),
    ]);
    expect(repository.findLatest).toHaveBeenCalledWith(userId, 10);
  });

  it('filters previously saved tweets when listing with preferences enabled', async () => {
    getFilterRuleSet.mockResolvedValueOnce({
      defaultSettings: {
        filteringEnabled: true,
        categories: ['goods'],
      },
      accountOverrides: new Map(),
    });
    repository.findLatest.mockResolvedValueOnce([
      {
        tweetId: '1',
        text: 'ライブチケットの先行受付は11月1日まで',
        authorDisplayName: '公式',
        authorHandle: 'official',
        profileImageUrl: null,
        originalUrl: 'https://x.com/i/web/status/1',
        notificationType: 'tweet',
        sourceTag: null,
        notifiedAt: null,
        receivedAt: new Date('2026-10-29T10:00:00.000Z'),
      },
      {
        tweetId: '2',
        text: '新作グッズの予約販売は11月1日まで',
        authorDisplayName: '公式',
        authorHandle: 'official',
        profileImageUrl: null,
        originalUrl: 'https://x.com/i/web/status/2',
        notificationType: 'tweet',
        sourceTag: null,
        notifiedAt: null,
        receivedAt: new Date('2026-10-29T11:00:00.000Z'),
      },
      {
        tweetId: '5',
        text: '新作グッズの予約販売を開始します',
        authorDisplayName: '12/1グッズ公式',
        authorHandle: 'official',
        profileImageUrl: null,
        originalUrl: 'https://x.com/i/web/status/5',
        notificationType: 'tweet',
        sourceTag: null,
        notifiedAt: null,
        receivedAt: new Date('2026-10-29T12:00:00.000Z'),
      },
    ]);

    await expect(service.findLatest(userId, 10)).resolves.toEqual([
      expect.objectContaining({
        tweetId: '2',
        announcementDates: [{ text: '11月1日', kind: 'deadline' }],
      }),
    ]);
    expect(repository.findLatest).toHaveBeenCalledWith(userId, 100);
  });

  it('uses an account override instead of the default filter', async () => {
    getFilterRuleSet.mockResolvedValueOnce({
      defaultSettings: {
        filteringEnabled: true,
        categories: ['live_ticket'],
      },
      accountOverrides: new Map([
        ['goods_official', { filteringEnabled: true, categories: ['goods'] }],
      ]),
    });
    repository.findLatest.mockResolvedValueOnce([
      {
        tweetId: '3',
        text: '新作グッズの予約販売は11月1日まで',
        authorDisplayName: 'グッズ公式',
        authorHandle: 'Goods_Official',
        profileImageUrl: null,
        originalUrl: 'https://x.com/i/web/status/3',
        notificationType: 'tweet',
        sourceTag: null,
        notifiedAt: null,
        receivedAt: new Date('2026-10-29T12:00:00.000Z'),
      },
      {
        tweetId: '4',
        text: '新作グッズの予約販売は11月1日まで',
        authorDisplayName: '別の公式',
        authorHandle: 'other_official',
        profileImageUrl: null,
        originalUrl: 'https://x.com/i/web/status/4',
        notificationType: 'tweet',
        sourceTag: null,
        notifiedAt: null,
        receivedAt: new Date('2026-10-29T11:00:00.000Z'),
      },
    ]);

    await expect(service.findLatest(userId, 10)).resolves.toEqual([
      expect.objectContaining({ tweetId: '3' }),
    ]);
  });
});
