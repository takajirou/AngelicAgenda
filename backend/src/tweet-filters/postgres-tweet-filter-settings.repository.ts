import { Injectable } from '@nestjs/common';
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
  categories: TweetFilterCategory[] | null;
}

@Injectable()
export class PostgresTweetFilterSettingsRepository extends TweetFilterSettingsRepository {
  constructor(private readonly database: DatabaseService) {
    super();
  }

  async find(userId: string): Promise<TweetFilterSettings | null> {
    const result = await this.database.query<TweetFilterSettingsRow>(
      `SELECT filtering_enabled, categories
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
         user_id, filtering_enabled, categories, updated_at
       ) VALUES ($1, $2, $3, now())
       ON CONFLICT (user_id) DO UPDATE SET
         filtering_enabled = EXCLUDED.filtering_enabled,
         categories = EXCLUDED.categories,
         updated_at = now()
       RETURNING filtering_enabled, categories`,
      [userId, settings.filteringEnabled, settings.categories],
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
      `SELECT filtering_enabled, categories
       FROM user_tweet_filter_account_settings
       WHERE user_id = $1 AND author_handle = $2`,
      [userId, authorHandle],
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  async findAccountOverrides(
    userId: string,
  ): Promise<ReadonlyMap<string, TweetFilterSettings>> {
    const result = await this.database.query<TweetFilterAccountRow>(
      `SELECT author_handle, filtering_enabled, categories
       FROM user_tweet_filter_account_settings
       WHERE user_id = $1`,
      [userId],
    );
    return new Map(
      result.rows.map((row) => [row.author_handle, this.mapRow(row)]),
    );
  }

  async listAccounts(userId: string): Promise<TweetFilterAccountSource[]> {
    const result = await this.database.query<TweetFilterAccountSourceRow>(
      `SELECT account.author_handle,
         account.author_display_name,
         profile.profile_image_url,
         settings.filtering_enabled,
         settings.categories
       FROM (
         SELECT DISTINCT ON (author_handle)
           author_handle,
           author_display_name
         FROM (
           SELECT author_handle, author_display_name, last_seen_at
           FROM user_tweet_source_accounts
           WHERE user_id = $1
           UNION ALL
           SELECT lower(author_handle), author_display_name, received_at
           FROM user_tweet_contents
           WHERE user_id = $1 AND author_handle IS NOT NULL
         ) discovered_accounts
         ORDER BY author_handle, last_seen_at DESC
       ) account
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
              categories: row.categories,
            },
    }));
  }

  async saveAccount(
    userId: string,
    authorHandle: string,
    settings: TweetFilterSettings,
  ): Promise<TweetFilterSettings> {
    const result = await this.database.query<TweetFilterSettingsRow>(
      `INSERT INTO user_tweet_filter_account_settings (
         user_id, author_handle, filtering_enabled, categories, updated_at
       ) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (user_id, author_handle) DO UPDATE SET
         filtering_enabled = EXCLUDED.filtering_enabled,
         categories = EXCLUDED.categories,
         updated_at = now()
       RETURNING filtering_enabled, categories`,
      [userId, authorHandle, settings.filteringEnabled, settings.categories],
    );
    const saved = result.rows[0];
    if (!saved) throw new Error('Account tweet filter settings were not saved');
    return this.mapRow(saved);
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
      categories: row.categories,
    };
  }
}
