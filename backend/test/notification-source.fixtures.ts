import type {
  XNotificationDataDto,
  XNotificationWebhookDto,
} from '../src/tweets/tweet-content.dto.js';

type NotificationData = {
  [Key in keyof XNotificationDataDto]: XNotificationDataDto[Key];
};
type NotificationPayload = Omit<XNotificationWebhookDto, 'data'> & {
  data?: NotificationData;
};

const direct: NotificationPayload = {
  title: '公式アカウント',
  body: 'グッズの予約販売は12/7まで',
  tag: 'tweet-123',
  data: {
    type: 'tweet',
    title: '公式アカウント',
    body: 'グッズの予約販売は12/7まで',
    tag: 'tweet-123',
    uri: '/official/status/123',
  },
};

function payload(
  top: Partial<NotificationPayload> = {},
  data: Partial<NotificationData> = {},
): NotificationPayload {
  return { ...direct, ...top, data: { ...direct.data, ...data } };
}

export const notificationSourceFixtures: {
  name: string;
  payload: NotificationPayload;
  direct: boolean;
}[] = [
  { name: 'matching hyphenated tags', payload: payload(), direct: true },
  {
    name: 'line breaks and tabs are trimmed',
    payload: payload(
      { tag: '\ntweet-123\t' },
      { tag: '\ttweet-123\r\n', type: '\ttweet\n', scribe_target: '\ttweet\n' },
    ),
    direct: true,
  },
  {
    name: 'repost title with trailing whitespace',
    payload: payload({}, { title: '通知元さんがリポストしました \n' }),
    direct: false,
  },
  {
    name: 'matching underscored tags',
    payload: payload({ tag: 'tweet_123' }, { tag: 'tweet_123' }),
    direct: true,
  },
  {
    name: 'nested tag only',
    payload: payload({ tag: undefined }),
    direct: true,
  },
  {
    name: 'top-level tag only',
    payload: payload({}, { tag: undefined }),
    direct: true,
  },
  {
    name: 'empty nested tag',
    payload: payload({}, { tag: ' ' }),
    direct: true,
  },
  {
    name: 'whitespace is trimmed',
    payload: payload(
      { tag: ' tweet-123 ' },
      { tag: ' tweet-123 ', type: ' tweet ', scribe_target: ' tweet ' },
    ),
    direct: true,
  },
  {
    name: 'missing tags',
    payload: payload({ tag: undefined }, { tag: undefined }),
    direct: false,
  },
  {
    name: 'retweet tag points to another post',
    payload: payload({ tag: 'tweet-999' }, { tag: 'tweet-999' }),
    direct: false,
  },
  {
    name: 'conflicting tags',
    payload: payload({ tag: 'tweet-999' }),
    direct: false,
  },
  {
    name: 'retweet type',
    payload: payload({}, { type: 'retweet' }),
    direct: false,
  },
  {
    name: 'retweet scribe target',
    payload: payload({}, { scribe_target: 'retweet' }),
    direct: false,
  },
  {
    name: 'Japanese repost title',
    payload: payload({}, { title: '通知元さんがリポストしました' }),
    direct: false,
  },
  {
    name: 'Japanese retweet title',
    payload: payload({ title: '通知元さんがリツイート' }),
    direct: false,
  },
  {
    name: 'English repost title',
    payload: payload({}, { title: 'Official reposted' }),
    direct: false,
  },
  {
    name: 'English retweet title',
    payload: payload({}, { title: 'Official Retweeted a post' }),
    direct: false,
  },
  {
    name: 'RT body prefix',
    payload: payload({}, { body: 'RT @original: グッズの予約販売は12/7まで' }),
    direct: false,
  },
  {
    name: 'top-level RP body prefix',
    payload: payload({ body: 'RP @original: グッズの予約販売は12/7まで' }),
    direct: false,
  },
];
