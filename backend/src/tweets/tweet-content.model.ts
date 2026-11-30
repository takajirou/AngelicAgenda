import {
  extractAnnouncementDates,
  type AnnouncementDate,
} from '../tweet-filters/announcement-dates.js';

export interface TweetContent {
  tweetId: string;
  text: string;
  authorDisplayName: string;
  authorHandle: string | null;
  profileImageUrl: string | null;
  originalUrl: string;
  notificationType: string | null;
  sourceTag: string | null;
  notifiedAt: Date | null;
  receivedAt: Date;
}

export interface StoredTweetContent extends Omit<
  TweetContent,
  'notifiedAt' | 'receivedAt'
> {
  announcementDates: AnnouncementDate[];
  notifiedAt: string | null;
  receivedAt: string;
}

export type TweetIngestionResult =
  | {
      status: 'accepted';
      duplicate: boolean;
      tweet: StoredTweetContent;
    }
  | {
      status: 'ignored';
      reason: 'not_a_tweet_notification' | 'filtered_by_preferences';
    };

export function serializeTweetContent(tweet: TweetContent): StoredTweetContent {
  return {
    ...tweet,
    announcementDates: extractAnnouncementDates(tweet.text),
    notifiedAt: tweet.notifiedAt?.toISOString() ?? null,
    receivedAt: tweet.receivedAt.toISOString(),
  };
}
