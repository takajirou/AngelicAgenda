import { tweetFilterCategories } from './tweet-filter.model.js';

// 値は共有カタログから生成された定数のみ。外部入力をSQLへ埋め込まない。
const allowedCategories = tweetFilterCategories
  .map((category) => `'${category}'`)
  .join(', ');

/** 旧2種類制限と保存済み設定を、同じ起動トランザクション内で移行する。 */
export const tweetFilterSettingsMigrationSql = [
  'user_tweet_filter_settings',
  'user_tweet_filter_account_settings',
]
  .map(
    (table) => `
  ALTER TABLE ${table}
    ADD COLUMN IF NOT EXISTS require_date boolean NOT NULL DEFAULT true;
  ALTER TABLE ${table}
    DROP CONSTRAINT IF EXISTS ${table}_categories_check,
    DROP CONSTRAINT IF EXISTS ${table}_categories_check1,
    DROP CONSTRAINT IF EXISTS ${table}_category_count,
    DROP CONSTRAINT IF EXISTS ${table}_categories_allowed;
  ALTER TABLE ${table}
    ADD CONSTRAINT ${table}_category_count CHECK (cardinality(categories) BETWEEN 1 AND ${tweetFilterCategories.length}),
    ADD CONSTRAINT ${table}_categories_allowed CHECK (
      categories <@ ARRAY[${allowedCategories}]::varchar[] AND array_position(categories, NULL) IS NULL
    );
`,
  )
  .join('\n');
