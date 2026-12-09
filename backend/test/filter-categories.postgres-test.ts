import { Pool } from 'pg';
import { tweetFilterCategories } from '../src/tweet-filters/tweet-filter.model.js';
import { tweetFilterSettingsMigrationSql } from '../src/tweet-filters/tweet-filter-settings-migration.js';

describe('filter category migration (PostgreSQL)', () => {
  let pool: Pool;

  beforeAll(() => {
    if (!process.env.TEST_DATABASE_URL)
      throw new Error(
        'TEST_DATABASE_URL must point to an isolated test database',
      );
    pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('preserves legacy settings, supports every category and is idempotent', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const table of [
        'user_tweet_filter_settings',
        'user_tweet_filter_account_settings',
      ]) {
        await client.query(`CREATE TEMP TABLE ${table} (
          id integer PRIMARY KEY, filtering_enabled boolean NOT NULL, categories varchar(32)[] NOT NULL,
          CHECK (cardinality(categories) BETWEEN 1 AND 2),
          CHECK (categories <@ ARRAY['live_ticket', 'goods']::varchar[])
        ) ON COMMIT DROP`);
        await client.query(
          `INSERT INTO ${table} VALUES (1, true, ARRAY['goods'])`,
        );
      }
      await client.query(tweetFilterSettingsMigrationSql);
      for (const table of [
        'user_tweet_filter_settings',
        'user_tweet_filter_account_settings',
      ]) {
        expect(
          (
            await client.query(
              `SELECT categories, require_date FROM ${table} WHERE id = 1`,
            )
          ).rows,
        ).toEqual([{ categories: ['goods'], require_date: true }]);
        await client.query(`INSERT INTO ${table} VALUES (2, true, $1, false)`, [
          tweetFilterCategories,
        ]);
        expect(
          (
            await client.query(
              `SELECT categories, require_date FROM ${table} WHERE id = 2`,
            )
          ).rows,
        ).toEqual([{ categories: tweetFilterCategories, require_date: false }]);
        for (const invalid of [[], ['unknown'], ['goods', null]]) {
          await client.query('SAVEPOINT invalid_category');
          await expect(
            client.query(`INSERT INTO ${table} VALUES (3, true, $1, false)`, [
              invalid,
            ]),
          ).rejects.toMatchObject({ code: '23514' });
          await client.query('ROLLBACK TO SAVEPOINT invalid_category');
        }
      }
      await client.query(tweetFilterSettingsMigrationSql);
      expect(
        (
          await client.query(
            'SELECT count(*)::integer AS count FROM user_tweet_filter_settings',
          )
        ).rows[0].count,
      ).toBe(2);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });
});
