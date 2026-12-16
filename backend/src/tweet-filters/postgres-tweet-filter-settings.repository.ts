import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { toHighResolutionXProfileImageUrl } from '../x-profiles/x-profile-image-url.js';
import type {
  TweetFilterAccountSource,
  TweetFilterCategory,
  TweetFilterSettings,
} from './tweet-filter.model.js';
import { TweetFilterSettingsRepository } from './tweet-filter-settings.repository.js';

interface TweetFilterSettingsRow {
  filtering_enabled: boolean;
  require_date: boolean;
  categories: TweetFilterCategory[];
}

interface TweetFilterAccountRow extends TweetFilterSettingsRow {
  author_handle: string;
}

interface TweetFilterAccountSourceRow {
  author_handle: string;
  author_display_name: string;
  profile_image_url: string | null;
  filtering_enabled: boolean | null;
  require_date: boolean | null;
  categories: TweetFilterCategory[] | null;
}

@Injectable()
export class PostgresTweetFilterSettingsRepository extends TweetFilterSettingsRepository {
  constructor(private readonly database: DatabaseService) {
    super();
  }

  async find(userId: string): Promise<TweetFilterSettings | null> {
    const result = await this.database.query<TweetFilterSettingsRow>(
      `SELECT filtering_enabled, require_date, categories
       FROM user_tweet_filter_settings
       WHERE user_id = $1`,
      [userId],
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  async save(
    userId: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings> {
    const result = await this.database.query<TweetFilterSettingsRow>(
      `INSERT INTO user_tweet_filter_settings (
         user_id, filtering_enabled, categories, require_date, updated_at
       ) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (user_id) DO UPDATE SET
         filtering_enabled = EXCLUDED.filtering_enabled,
         categories = EXCLUDED.categories,
         require_date = EXCLUDED.require_date,
         updated_at = now()
       RETURNING filtering_enabled, require_date, categories`,
      [
        userId,
        settings.filteringEnabled,
        settings.categories,
        settings.requireDate ?? true,
      ],
    );
    const saved = result.rows[0];
    if (!saved) throw new Error('Tweet filter settings were not saved');
    return this.mapRow(saved);
  }

  async findAccount(
    userId: string,
    authorHandle: string,
  ): Promise<TweetFilterSettings | null> {
    const result = await this.database.query<TweetFilterSettingsRow>(
      `SELECT settings.filtering_enabled, settings.require_date, settings.categories
       FROM user_tweet_filter_account_settings settings
       JOIN user_tweet_source_accounts account
         ON account.user_id = settings.user_id
         AND account.author_handle = settings.author_handle
         AND account.direct_notification_confirmed
       WHERE settings.user_id = $1 AND settings.author_handle = $2`,
      [userId, authorHandle],
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  async findAccountOverrides(
    userId: string,
  ): Promise<ReadonlyMap<string, TweetFilterSettings>> {
    const result = await this.database.query<TweetFilterAccountRow>(
      `SELECT settings.author_handle, settings.filtering_enabled, settings.require_date, settings.categories
       FROM user_tweet_filter_account_settings settings
       JOIN user_tweet_source_accounts account
         ON account.user_id = settings.user_id
         AND account.author_handle = settings.author_handle
         AND account.direct_notification_confirmed
       WHERE settings.user_id = $1`,
      [userId],
    );
    return new Map(
      result.rows.map((row) => [row.author_handle, this.mapRow(row)]),
    );
  }

  async findRecommendations(
    userId: string,
  ): Promise<ReadonlyMap<string, TweetFilterCategory[]>> {
    // 変更回数の多い人に偏らないよう、まず本人の履歴内、次に利用者間で過半数を取る。
    const result = await this.database.query<{
      author_handle: string;
      category: TweetFilterCategory;
    }>(
      `WITH samples AS (
         SELECT saved.author_handle, saved.user_id,
           coalesce(history.filtering_enabled, saved.filtering_enabled) AS enabled,
           coalesce(history.categories, saved.categories) AS categories,
           count(*) OVER (PARTITION BY saved.author_handle, saved.user_id) AS sample_count
         FROM user_tweet_source_accounts viewer
         JOIN user_tweet_filter_account_settings saved USING (author_handle)
         JOIN user_tweet_source_accounts voter
           ON voter.user_id = saved.user_id AND voter.author_handle = saved.author_handle
         LEFT JOIN tweet_filter_selection_history history
           ON history.user_id = saved.user_id AND history.author_handle = saved.author_handle
         WHERE viewer.user_id = $1 AND viewer.direct_notification_confirmed
           AND voter.direct_notification_confirmed
       ), audience AS (
         SELECT author_handle, count(DISTINCT user_id) AS voters
         FROM samples GROUP BY author_handle HAVING count(DISTINCT user_id) >= 3
       ), votes AS (
         SELECT author_handle, user_id, category
         FROM samples CROSS JOIN LATERAL unnest(categories) AS item(category)
         WHERE enabled
         GROUP BY author_handle, user_id, category, sample_count
         HAVING count(*) * 2 > sample_count
       )
       SELECT author_handle, category
       FROM votes JOIN audience USING (author_handle)
       GROUP BY author_handle, category, voters
       HAVING count(*) * 2 > voters
       ORDER BY author_handle, count(*) DESC, category`,
      [userId],
    );
    const recommendations = new Map<string, TweetFilterCategory[]>();
    for (const { author_handle, category } of result.rows) {
      const categories = recommendations.get(author_handle);
      if (categories) categories.push(category);
      else recommendations.set(author_handle, [category]);
    }
    return recommendations;
  }

  async listAccounts(userId: string): Promise<TweetFilterAccountSource[]> {
    const result = await this.database.query<TweetFilterAccountSourceRow>(
      `SELECT account.author_handle,
         account.author_display_name,
         profile.profile_image_url,
         settings.filtering_enabled,
         settings.require_date,
         settings.categories
       FROM user_tweet_source_accounts account
       LEFT JOIN user_tweet_filter_account_settings settings
         ON settings.user_id = $1
         AND settings.author_handle = account.author_handle
       LEFT JOIN LATERAL (
         SELECT profile_image_url
         FROM x_user_profiles
         WHERE lower(username) = account.author_handle
         ORDER BY fetched_at DESC
         LIMIT 1
       ) profile ON true
       WHERE account.user_id = $1 AND account.direct_notification_confirmed
       ORDER BY lower(account.author_display_name), account.author_handle`,
      [userId],
    );
    return result.rows.map((row) => ({
      authorHandle: row.author_handle,
      authorDisplayName: row.author_display_name,
      profileImageUrl: row.profile_image_url
        ? toHighResolutionXProfileImageUrl(row.profile_image_url)
        : null,
      settings:
        row.filtering_enabled === null || row.categories === null
          ? null
          : {
              filteringEnabled: row.filtering_enabled,
              requireDate: row.require_date ?? true,
              categories: row.categories,
            },
    }));
  }

  async saveAccount(
    userId: string,
    authorHandle: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings> {
    return this.database.transaction(async (client) => {
      const result = await client.query<TweetFilterSettingsRow>(
        `INSERT INTO user_tweet_filter_account_settings (
           user_id, author_handle, filtering_enabled, categories, require_date, updated_at
         ) SELECT $1::uuid, $2::varchar, $3::boolean, $4::varchar[], $5::boolean, now()
           FROM user_tweet_source_accounts account
           WHERE account.user_id = $1 AND account.author_handle = $2
             AND account.direct_notification_confirmed
         ON CONFLICT (user_id, author_handle) DO UPDATE SET
           filtering_enabled = EXCLUDED.filtering_enabled,
           categories = EXCLUDED.categories,
           require_date = EXCLUDED.require_date,
           updated_at = now()
         RETURNING filtering_enabled, require_date, categories`,
        [
          userId,
          authorHandle,
          settings.filteringEnabled,
          settings.categories,
          settings.requireDate ?? true,
        ],
      );
      const saved = result.rows[0];
      if (!saved)
        throw new NotFoundException(
          'Account has no confirmed direct notification',
        );
      // 同じ個別設定の更新は上のUPSERTが直列化する。通信の再試行や選択順の違いは重複計上しない。
      const inserted = await client.query(
        `INSERT INTO tweet_filter_selection_history
           (user_id, author_handle, filtering_enabled, categories, require_date)
         SELECT $1::uuid, $2::varchar, $3::boolean, $4::varchar[], $5::boolean
         WHERE NOT EXISTS (
           SELECT 1 FROM (
             SELECT filtering_enabled, categories, require_date
             FROM tweet_filter_selection_history
             WHERE user_id = $1 AND author_handle = $2 ORDER BY id DESC LIMIT 1
           ) previous
           WHERE filtering_enabled = $3 AND require_date = $5
             AND categories @> $4::varchar[] AND categories <@ $4::varchar[]
         )`,
        [
          userId,
          authorHandle,
          saved.filtering_enabled,
          saved.categories,
          saved.require_date,
        ],
      );
      if (inserted.rowCount) {
        await client.query(
          `DELETE FROM tweet_filter_selection_history WHERE id IN (
             SELECT id FROM tweet_filter_selection_history
             WHERE user_id = $1 AND author_handle = $2 ORDER BY id DESC OFFSET 20
           )`,
          [userId, authorHandle],
        );
      }
      return this.mapRow(saved);
    });
  }

  async deleteAccount(userId: string, authorHandle: string): Promise<void> {
    await this.database.query(
      `DELETE FROM user_tweet_filter_account_settings
       WHERE user_id = $1 AND author_handle = $2`,
      [userId, authorHandle],
    );
  }

  private mapRow(row: TweetFilterSettingsRow): TweetFilterSettings {
    return {
      filteringEnabled: row.filtering_enabled,
      requireDate: row.require_date,
      categories: row.categories,
    };
  }
}
