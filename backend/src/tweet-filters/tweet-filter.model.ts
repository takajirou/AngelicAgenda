export {
  tweetFilterCategories,
  type TweetFilterCategory,
} from './tweet-filter-categories.generated.js';
import type { TweetFilterCategory } from './tweet-filter-categories.generated.js';

export interface TweetFilterSettings {
  filteringEnabled: boolean;
  /** Missing in legacy clients/settings means the former date-only behavior. */
  requireDate?: boolean;
  categories: TweetFilterCategory[];
}

export interface TweetFilterAccountSource {
  authorHandle: string;
  authorDisplayName: string;
  profileImageUrl: string | null;
  settings: TweetFilterSettings | null;
}

export interface TweetFilterAccountSettings extends TweetFilterSettings {
  authorHandle: string;
  authorDisplayName: string;
  profileImageUrl: string | null;
  isOverridden: boolean;
}

export interface TweetFilterRuleSet {
  defaultSettings: TweetFilterSettings;
  accountOverrides: ReadonlyMap<string, TweetFilterSettings>;
}
