import type {
  TweetFilterAccountSource,
  TweetFilterCategory,
  TweetFilterSettings,
} from './tweet-filter.model.js';
import { TweetFilterSettingsRepository } from './tweet-filter-settings.repository.js';
import { TweetFilterSettingsService } from './tweet-filter-settings.service.js';

class FakeTweetFilterSettingsRepository extends TweetFilterSettingsRepository {
  defaultSettings: TweetFilterSettings | null = null;
  accountSettings = new Map<string, TweetFilterSettings>();
  accounts: TweetFilterAccountSource[] = [];

  async find(): Promise<TweetFilterSettings | null> {
    return this.defaultSettings;
  }

  async save(
    _userId: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings> {
    this.defaultSettings = settings;
    return settings;
  }

  async findAccount(
    _userId: string,
    authorHandle: string,
  ): Promise<TweetFilterSettings | null> {
    return this.accountSettings.get(authorHandle) ?? null;
  }

  async findAccountOverrides(): Promise<
    ReadonlyMap<string, TweetFilterSettings>
  > {
    return this.accountSettings;
  }

  recommendations = new Map<string, TweetFilterCategory[]>();
  async findRecommendations() {
    return this.recommendations;
  }

  async listAccounts(): Promise<TweetFilterAccountSource[]> {
    return this.accounts;
  }

  async saveAccount(
    _userId: string,
    authorHandle: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings> {
    this.accountSettings.set(authorHandle, settings);
    return settings;
  }

  async deleteAccount(_userId: string, authorHandle: string): Promise<void> {
    this.accountSettings.delete(authorHandle);
  }
}

describe('TweetFilterSettingsService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  let repository: FakeTweetFilterSettingsRepository;
  let service: TweetFilterSettingsService;

  beforeEach(() => {
    repository = new FakeTweetFilterSettingsRepository();
    service = new TweetFilterSettingsService(repository);
  });

  it('uses an account override before the default setting', async () => {
    repository.defaultSettings = {
      filteringEnabled: true,
      categories: ['live_ticket'],
    };
    repository.accountSettings.set('official', {
      filteringEnabled: true,
      categories: ['goods'],
    });

    await expect(service.findEffective(userId, 'Official')).resolves.toEqual({
      filteringEnabled: true,
      categories: ['goods'],
    });
  });

  it('falls back to the default setting for an account without an override', async () => {
    repository.defaultSettings = {
      filteringEnabled: true,
      categories: ['live_ticket'],
    };

    await expect(service.findEffective(userId, 'new_account')).resolves.toEqual(
      repository.defaultSettings,
    );
  });

  it('lists effective account settings and marks whether they are overridden', async () => {
    repository.defaultSettings = {
      filteringEnabled: false,
      categories: ['live_ticket', 'goods'],
    };
    repository.accounts = [
      {
        authorHandle: 'default_account',
        authorDisplayName: '既定設定の公式',
        profileImageUrl: null,
        settings: null,
      },
      {
        authorHandle: 'goods_account',
        authorDisplayName: 'グッズ公式',
        profileImageUrl: 'https://example.com/profile.jpg',
        settings: {
          filteringEnabled: true,
          categories: ['goods'],
        },
      },
    ];

    await expect(service.listAccounts(userId)).resolves.toEqual([
      {
        authorHandle: 'default_account',
        authorDisplayName: '既定設定の公式',
        profileImageUrl: null,
        requireDate: true,
        filteringEnabled: false,
        categories: ['live_ticket', 'goods'],
        isOverridden: false,
        isRecommended: false,
      },
      {
        authorHandle: 'goods_account',
        authorDisplayName: 'グッズ公式',
        profileImageUrl: 'https://example.com/profile.jpg',
        requireDate: true,
        filteringEnabled: true,
        categories: ['goods'],
        isOverridden: true,
        isRecommended: false,
      },
    ]);
  });
});
