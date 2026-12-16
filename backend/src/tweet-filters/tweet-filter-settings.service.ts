import { Injectable } from '@nestjs/common';
import type { UpdateTweetFilterSettingsDto } from './tweet-filter-settings.dto.js';
import {
  tweetFilterCategories,
  type TweetFilterAccountSettings,
  type TweetFilterCategory,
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
    if (!normalizedHandle) return this.repository.find(userId);
    const override = await this.repository.findAccount(
      userId,
      normalizedHandle,
    );
    if (override) return override;
    const [fallback, recommendations] = await Promise.all([
      this.repository.find(userId),
      this.repository.findRecommendations(userId),
    ]);
    const categories = recommendations.get(normalizedHandle);
    return categories
      ? this.recommendedSettings(categories, fallback ?? this.defaultSettings())
      : fallback;
  }

  async getRuleSet(userId: string): Promise<TweetFilterRuleSet> {
    const [defaultSettings, overrides, recommendations] = await Promise.all([
      this.get(userId),
      this.repository.findAccountOverrides(userId),
      this.repository.findRecommendations(userId),
    ]);
    const accountOverrides = new Map(overrides);
    for (const [handle, categories] of recommendations) {
      if (!accountOverrides.has(handle)) {
        accountOverrides.set(
          handle,
          this.recommendedSettings(categories, defaultSettings),
        );
      }
    }
    return { defaultSettings, accountOverrides };
  }

  async listAccounts(userId: string): Promise<TweetFilterAccountSettings[]> {
    const [fallback, accounts, recommendations] = await Promise.all([
      this.get(userId),
      this.repository.listAccounts(userId),
      this.repository.findRecommendations(userId),
    ]);
    return accounts.map((account) => {
      const categories = recommendations.get(account.authorHandle);
      const settings =
        account.settings ??
        (categories
          ? this.recommendedSettings(categories, fallback)
          : fallback);
      return {
        authorHandle: account.authorHandle,
        authorDisplayName: account.authorDisplayName,
        profileImageUrl: account.profileImageUrl,
        ...settings,
        requireDate: settings.requireDate ?? true,
        isOverridden: account.settings !== null,
        isRecommended: account.settings === null && categories !== undefined,
      };
    });
  }

  private recommendedSettings(
    categories: TweetFilterCategory[],
    fallback: TweetFilterSettings,
  ): TweetFilterSettings {
    return {
      filteringEnabled: true,
      categories,
      requireDate: fallback.requireDate ?? true,
    };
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
