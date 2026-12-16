export {
  tweetFilterCategories,
  type TweetFilterCategory,
} from './tweet-filter-categories.generated.js';
import type { TweetFilterCategory } from './tweet-filter-categories.generated.js';

export interface TweetFilterSettings {
  filteringEnabled: boolean;
  /** 旧クライアントや既存設定で省略された場合は、従来どおり日付のある告知だけを対象にする。 */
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
  isRecommended: boolean;
}

export interface TweetFilterRuleSet {
  defaultSettings: TweetFilterSettings;
  accountOverrides: ReadonlyMap<string, TweetFilterSettings>;
}
