import { Injectable } from '@nestjs/common';
import type { UpdateTweetFilterSettingsDto } from './tweet-filter-settings.dto.js';
import {
  tweetFilterCategories,
  type TweetFilterAccountSettings,
  type TweetFilterRuleSet,
  type TweetFilterSettings,
} from './tweet-filter.model.js';
import { TweetFilterSettingsRepository } from './tweet-filter-settings.repository.js';

@Injectable()
export class TweetFilterSettingsService {
  constructor(private readonly repository: TweetFilterSettingsRepository) {}

  async get(userId: string): Promise<TweetFilterSettings> {
    return (await this.repository.find(userId)) ?? this.defaultSettings();
  }

  async findEffective(
    userId: string,
    authorHandle: string | null,
  ): Promise<TweetFilterSettings | null> {
    const normalizedHandle = authorHandle
      ? this.normalizeAuthorHandle(authorHandle)
      : null;
    if (normalizedHandle) {
      const accountSettings = await this.repository.findAccount(
        userId,
        normalizedHandle,
      );
      if (accountSettings) return accountSettings;
    }
    return this.repository.find(userId);
  }

  async getRuleSet(userId: string): Promise<TweetFilterRuleSet> {
    const [defaultSettings, accountOverrides] = await Promise.all([
      this.get(userId),
      this.repository.findAccountOverrides(userId),
    ]);
    return { defaultSettings, accountOverrides };
  }

  async listAccounts(userId: string): Promise<TweetFilterAccountSettings[]> {
    const [defaultSettings, accounts] = await Promise.all([
      this.get(userId),
      this.repository.listAccounts(userId),
    ]);
    return accounts.map((account) => ({
      authorHandle: account.authorHandle,
      authorDisplayName: account.authorDisplayName,
      profileImageUrl: account.profileImageUrl,
      filteringEnabled:
        account.settings?.filteringEnabled ?? defaultSettings.filteringEnabled,
      requireDate: account.settings
        ? (account.settings.requireDate ?? true)
        : (defaultSettings.requireDate ?? true),
      categories: [
        ...(account.settings?.categories ?? defaultSettings.categories),
      ],
      isOverridden: account.settings !== null,
    }));
  }

  save(
    userId: string,
    settings: UpdateTweetFilterSettingsDto,
  ): Promise<TweetFilterSettings> {
    return this.repository.save(userId, {
      filteringEnabled: settings.filteringEnabled,
      requireDate: settings.requireDate ?? true,
      categories: [...settings.categories],
    });
  }

  saveAccount(
    userId: string,
    authorHandle: string,
    settings: UpdateTweetFilterSettingsDto,
  ): Promise<TweetFilterSettings> {
    return this.repository.saveAccount(
      userId,
      this.normalizeAuthorHandle(authorHandle),
      {
        filteringEnabled: settings.filteringEnabled,
        requireDate: settings.requireDate ?? true,
        categories: [...settings.categories],
      },
    );
  }

  deleteAccount(userId: string, authorHandle: string): Promise<void> {
    return this.repository.deleteAccount(
      userId,
      this.normalizeAuthorHandle(authorHandle),
    );
  }

  private defaultSettings(): TweetFilterSettings {
    return {
      filteringEnabled: false,
      requireDate: false,
      categories: [...tweetFilterCategories],
    };
  }

  private normalizeAuthorHandle(authorHandle: string): string {
    return authorHandle.toLowerCase();
  }
}
