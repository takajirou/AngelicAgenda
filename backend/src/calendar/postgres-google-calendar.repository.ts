import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { GoogleCalendarRepository } from './google-calendar.repository.js';
import type {
  GoogleCalendarConnection,
  GoogleCalendarFlow,
  GoogleCalendarRegistration,
} from './google-calendar.model.js';

@Injectable()
export class PostgresGoogleCalendarRepository extends GoogleCalendarRepository {
  constructor(private readonly database: DatabaseService) {
    super();
  }

  async saveFlow(flow: GoogleCalendarFlow): Promise<void> {
    await this.database.query(
      'DELETE FROM google_calendar_oauth_flows WHERE expires_at < now()',
    );
    await this.database.query(
      `INSERT INTO google_calendar_oauth_flows (id, user_id, state_hash, encrypted_verifier, expires_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id) DO UPDATE SET id = EXCLUDED.id, state_hash = EXCLUDED.state_hash, encrypted_verifier = EXCLUDED.encrypted_verifier, expires_at = EXCLUDED.expires_at, consumed_at = NULL`,
      [
        flow.id,
        flow.userId,
        flow.stateHash,
        flow.encryptedVerifier,
        flow.expiresAt,
      ],
    );
  }

  async consumeFlow(
    stateHash: string,
    now: Date,
  ): Promise<GoogleCalendarFlow | null> {
    const result = await this.database.query<{
      id: string;
      user_id: string;
      state_hash: string;
      encrypted_verifier: string;
      expires_at: Date;
    }>(
      `UPDATE google_calendar_oauth_flows SET consumed_at = $2 WHERE state_hash = $1 AND expires_at > $2 AND consumed_at IS NULL RETURNING *`,
      [stateHash, now],
    );
    const row = result.rows[0];
    return row
      ? {
          id: row.id,
          userId: row.user_id,
          stateHash: row.state_hash,
          encryptedVerifier: row.encrypted_verifier,
          expiresAt: row.expires_at,
        }
      : null;
  }

  async findConnection(
    userId: string,
  ): Promise<GoogleCalendarConnection | null> {
    const result = await this.database.query<{
      user_id: string;
      connection_id: string;
      encrypted_credentials: string;
    }>(
      'SELECT user_id, connection_id, encrypted_credentials FROM google_calendar_connections WHERE user_id = $1',
      [userId],
    );
    const row = result.rows[0];
    return row
      ? {
          userId: row.user_id,
          connectionId: row.connection_id,
          encryptedCredentials: row.encrypted_credentials,
        }
      : null;
  }

  async saveConnection(
    connection: GoogleCalendarConnection,
    flowId: string,
  ): Promise<boolean> {
    return this.database.transaction(async (client) => {
      const flow = await client.query(
        'DELETE FROM google_calendar_oauth_flows WHERE id = $1 AND user_id = $2 AND consumed_at IS NOT NULL AND expires_at > now() RETURNING id',
        [flowId, connection.userId],
      );
      if (flow.rowCount !== 1) return false;
      // 再連携で別のGoogleアカウントを選んだ場合、以前の登録状態を引き継がない。
      await client.query(
        'DELETE FROM google_calendar_connections WHERE user_id = $1',
        [connection.userId],
      );
      await client.query(
        'INSERT INTO google_calendar_connections (user_id, connection_id, encrypted_credentials) VALUES ($1, $2, $3)',
        [
          connection.userId,
          connection.connectionId,
          connection.encryptedCredentials,
        ],
      );
      return true;
    });
  }

  async updateCredentials(
    userId: string,
    connectionId: string,
    encryptedCredentials: string,
  ): Promise<boolean> {
    const result = await this.database.query(
      `UPDATE google_calendar_connections SET encrypted_credentials = $3, updated_at = now() WHERE user_id = $1 AND connection_id = $2`,
      [userId, connectionId, encryptedCredentials],
    );
    return result.rowCount === 1;
  }

  async invalidateConnection(
    userId: string,
    connectionId: string,
  ): Promise<void> {
    await this.database.query(
      'DELETE FROM google_calendar_connections WHERE user_id = $1 AND connection_id = $2',
      [userId, connectionId],
    );
  }

  async disconnect(userId: string): Promise<void> {
    await this.database.transaction(async (client) => {
      await client.query(
        'DELETE FROM google_calendar_oauth_flows WHERE user_id = $1',
        [userId],
      );
      await client.query(
        'DELETE FROM google_calendar_connections WHERE user_id = $1',
        [userId],
      );
    });
  }

  async listRegistrations(
    userId: string,
    connectionId: string,
  ): Promise<GoogleCalendarRegistration[]> {
    const result = await this.database.query<{
      tweet_id: string;
      candidate_id: string;
      event_id: string;
      html_url: string;
    }>(
      `SELECT tweet_id, candidate_id, event_id, html_url FROM google_calendar_events WHERE user_id = $1 AND connection_id = $2 ORDER BY created_at DESC LIMIT 500`,
      [userId, connectionId],
    );
    return result.rows.map((row) => ({
      tweetId: row.tweet_id,
      candidateId: row.candidate_id,
      eventId: row.event_id,
      htmlUrl: row.html_url,
    }));
  }

  async saveRegistration(
    userId: string,
    connectionId: string,
    registration: GoogleCalendarRegistration,
  ): Promise<void> {
    await this.database.query(
      `INSERT INTO google_calendar_events (user_id, connection_id, tweet_id, candidate_id, event_id, html_url)
      SELECT $1::uuid, $2::uuid, $3::varchar, $4::varchar, $5::varchar, $6::varchar
      FROM google_calendar_connections WHERE user_id = $1 AND connection_id = $2
      ON CONFLICT (user_id, connection_id, tweet_id, candidate_id) DO NOTHING`,
      [
        userId,
        connectionId,
        registration.tweetId,
        registration.candidateId,
        registration.eventId,
        registration.htmlUrl,
      ],
    );
  }
}
