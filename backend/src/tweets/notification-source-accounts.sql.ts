export const confirmedSourceAccountUpsertSql = `
  ON CONFLICT (user_id, author_handle) DO UPDATE SET
    author_display_name = EXCLUDED.author_display_name,
    last_seen_at = EXCLUDED.last_seen_at,
    direct_notification_confirmed = true
  WHERE NOT user_tweet_source_accounts.direct_notification_confirmed
    OR user_tweet_source_accounts.last_seen_at <= EXCLUDED.last_seen_at
`;

const matchingTagsSql = `('tweet-' || t.tweet_id, 'tweet_' || t.tweet_id)`;
const trimmedSql = (field: string) =>
  `regexp_replace(${field}, '^\\s+|\\s+$', '', 'g')`;
const tagFields = ["t.raw_payload #>> '{data,tag}'", "t.raw_payload ->> 'tag'"];
const titleFields = [
  "t.raw_payload #>> '{data,title}'",
  "t.raw_payload ->> 'title'",
  't.author_display_name',
];
const bodyFields = [
  "t.raw_payload #>> '{data,body}'",
  "t.raw_payload ->> 'body'",
  't.text',
];

// 不明な既存候補は残して非表示にする。元投稿・個別設定を削除せず、直接通知の証拠だけを復元する。
export const backfillConfirmedSourceAccountsSql = `
  INSERT INTO user_tweet_source_accounts (
    user_id, author_handle, author_display_name, last_seen_at,
    direct_notification_confirmed
  )
  SELECT DISTINCT ON (t.user_id, lower(t.author_handle))
    t.user_id, lower(t.author_handle), t.author_display_name, t.received_at, true
  FROM user_tweet_contents t
  WHERE t.notification_type = 'tweet'
    AND ${trimmedSql("t.raw_payload #>> '{data,type}'")} = 'tweet'
    AND t.author_handle ~* '^[a-z0-9_]{1,15}$'
    AND t.source_tag IN ${matchingTagsSql}
    AND COALESCE(NULLIF(${trimmedSql("t.raw_payload #>> '{data,scribe_target}'")}, ''), 'tweet') = 'tweet'
    ${tagFields.map((field) => `AND (NULLIF(${trimmedSql(field)}, '') IS NULL OR ${trimmedSql(field)} IN ${matchingTagsSql})`).join('\n')}
    ${titleFields.map((field) => `AND COALESCE(${field}, '') !~* $1`).join('\n')}
    ${bodyFields.map((field) => `AND COALESCE(${field}, '') !~* $2`).join('\n')}
  ORDER BY t.user_id, lower(t.author_handle), t.received_at DESC, t.tweet_id DESC
  ${confirmedSourceAccountUpsertSql}
`;
