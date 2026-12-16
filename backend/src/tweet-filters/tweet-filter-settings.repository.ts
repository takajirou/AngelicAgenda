import type {
  TweetFilterAccountSource,
  TweetFilterCategory,
  TweetFilterSettings,
} from './tweet-filter.model.js';

export abstract class TweetFilterSettingsRepository {
  abstract find(userId: string): Promise<TweetFilterSettings | null>;
  abstract save(
    userId: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings>;

  abstract findAccount(
    userId: string,
    authorHandle: string,
  ): Promise<TweetFilterSettings | null>;

  abstract findAccountOverrides(
    userId: string,
  ): Promise<ReadonlyMap<string, TweetFilterSettings>>;

  abstract findRecommendations(
    userId: string,
  ): Promise<ReadonlyMap<string, TweetFilterCategory[]>>;

  abstract listAccounts(userId: string): Promise<TweetFilterAccountSource[]>;

  abstract saveAccount(
    userId: string,
    authorHandle: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings>;

  abstract deleteAccount(userId: string, authorHandle: string): Promise<void>;
}
