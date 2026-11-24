export const tweetFilterCategories = ['live_ticket', 'goods'] as const;

export type TweetFilterCategory = (typeof tweetFilterCategories)[number];

export interface TweetFilterSettings {
  filteringEnabled: boolean;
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
