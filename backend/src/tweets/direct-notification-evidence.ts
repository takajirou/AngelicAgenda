import type { XNotificationWebhookDto } from './tweet-content.dto.js';

// JavaScriptとPostgreSQLの両方で利用し、新規受信と既存データの判定を揃える。
export const repostTitlePattern = String.raw`(^|\s)(retweeted|reposted)(\s|$)|(リポスト|リツイート)(しました)?[。.!！]?\s*$|さんが(RT|RP)しました[。.!！]?\s*$`;
export const repostBodyPattern = String.raw`^\s*(RT|RP)\s+@`;

/** 投稿URLだけではRT先の作者も含むため、通知タグの投稿IDとの一致を要求する。 */
export function isDirectTweetNotification(
  payload: XNotificationWebhookDto,
  tweetId: string,
): boolean {
  if (payload.data?.type?.trim() !== 'tweet') return false;
  const target = payload.data.scribe_target?.trim();
  if (target && target !== 'tweet') return false;

  const tags = [payload.data.tag, payload.tag]
    .map((tag) => tag?.trim())
    .filter((tag): tag is string => Boolean(tag));
  if (
    tags.length === 0 ||
    !tags.every(
      (tag) => tag === `tweet-${tweetId}` || tag === `tweet_${tweetId}`,
    )
  )
    return false;

  const titlePattern = new RegExp(repostTitlePattern, 'iu');
  const bodyPattern = new RegExp(repostBodyPattern, 'iu');
  return (
    ![payload.data.title, payload.title].some((title) =>
      titlePattern.test(title ?? ''),
    ) &&
    ![payload.data.body, payload.body].some((body) =>
      bodyPattern.test(body ?? ''),
    )
  );
}
