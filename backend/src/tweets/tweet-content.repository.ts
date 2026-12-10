import type { TweetContent } from './tweet-content.model.js';

export interface SaveTweetContentResult {
  duplicate: boolean;
  tweet: TweetContent;
}

export abstract class TweetContentRepository {
  abstract saveSourceAccount(
    userId: string,
    authorHandle: string,
    authorDisplayName: string,
    lastSeenAt: Date,
  ): Promise<void>;

  abstract save(
    userId: string,
    tweet: TweetContent,
    rawPayload: Readonly<Record<string, unknown>>,
  ): Promise<SaveTweetContentResult>;

  abstract findById(
    userId: string,
    tweetId: string,
  ): Promise<TweetContent | null>;

  abstract findLatest(userId: string, limit: number): Promise<TweetContent[]>;
}
