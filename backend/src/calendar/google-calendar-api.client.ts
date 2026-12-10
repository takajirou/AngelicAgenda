import { Injectable } from '@nestjs/common';
import {
  GoogleCalendarConfigurationService,
  googleCalendarScope,
} from './google-calendar.configuration.js';
import type { GoogleCredentials } from './google-calendar.model.js';

export class GoogleCalendarApiError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super('Google Calendar request failed');
  }
}
export interface GoogleEventResult {
  id: string;
  htmlLink: string;
  extendedProperties?: { private?: Record<string, string> };
}

@Injectable()
export class GoogleCalendarApiClient {
  constructor(
    private readonly configuration: GoogleCalendarConfigurationService,
  ) {}

  async exchangeCode(
    code: string,
    verifier: string,
  ): Promise<GoogleCredentials> {
    const config = this.configuration.required();
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    });
    return this.credentials(
      await this.request('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body,
      }),
      undefined,
    );
  }

  async refresh(credentials: GoogleCredentials): Promise<GoogleCredentials> {
    const config = this.configuration.required();
    const body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'refresh_token',
      refresh_token: credentials.refreshToken,
    });
    return this.credentials(
      await this.request('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body,
      }),
      credentials.refreshToken,
    );
  }

  async insertEvent(
    accessToken: string,
    event: Record<string, unknown>,
  ): Promise<GoogleEventResult> {
    return this.event(
      await this.request(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(event),
        },
        true,
      ),
    );
  }

  async getEvent(
    accessToken: string,
    eventId: string,
  ): Promise<GoogleEventResult> {
    return this.event(
      await this.request(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
        true,
      ),
    );
  }

  async revoke(refreshToken: string): Promise<void> {
    try {
      await this.request('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        body: new URLSearchParams({ token: refreshToken }),
      });
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.status === 400)
        return;
      throw error;
    }
  }

  private async request(
    url: string,
    init: RequestInit,
    retrySafe = false,
  ): Promise<Record<string, unknown>> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const response = await fetch(url, {
          ...init,
          redirect: 'error',
          signal: AbortSignal.timeout(5_000),
        });
        const text = await response.text();
        let data: unknown;
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          throw new GoogleCalendarApiError(502, 'invalid_response');
        }
        const object =
          data && typeof data === 'object' && !Array.isArray(data)
            ? (data as Record<string, unknown>)
            : {};
        if (!response.ok)
          throw new GoogleCalendarApiError(
            response.status,
            typeof object.error === 'string' ? object.error : 'api_error',
          );
        return object;
      } catch (error) {
        const failure =
          error instanceof GoogleCalendarApiError
            ? error
            : new GoogleCalendarApiError(504, 'network_error');
        if (
          !retrySafe ||
          attempt >= 2 ||
          (failure.status !== 429 && failure.status < 500)
        )
          throw failure;
        // IDを固定した予定作成と参照だけを再試行し、認証コード交換は再送しない。
        await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
      }
    }
  }

  private credentials(
    value: Record<string, unknown>,
    oldRefreshToken: string | undefined,
  ): GoogleCredentials {
    const refresh = value.refresh_token ?? oldRefreshToken;
    if (
      typeof value.access_token !== 'string' ||
      !value.access_token ||
      value.access_token.length > 16_384 ||
      typeof refresh !== 'string' ||
      !refresh ||
      refresh.length > 16_384 ||
      typeof value.expires_in !== 'number' ||
      !Number.isInteger(value.expires_in) ||
      value.expires_in <= 0 ||
      value.expires_in > 86_400 ||
      (value.scope !== undefined &&
        (typeof value.scope !== 'string' ||
          !value.scope.split(' ').includes(googleCalendarScope)))
    )
      throw new GoogleCalendarApiError(502, 'invalid_credentials');
    return {
      accessToken: value.access_token,
      refreshToken: refresh,
      expiresAt: Date.now() + value.expires_in * 1000,
    };
  }

  private event(value: Record<string, unknown>): GoogleEventResult {
    if (
      typeof value.id !== 'string' ||
      typeof value.htmlLink !== 'string' ||
      !isGoogleCalendarUrl(value.htmlLink)
    )
      throw new GoogleCalendarApiError(502, 'invalid_event');
    const extended = value.extendedProperties;
    let privateProperties: Record<string, string> | undefined;
    if (
      extended &&
      typeof extended === 'object' &&
      'private' in extended &&
      extended.private &&
      typeof extended.private === 'object'
    ) {
      privateProperties = Object.fromEntries(
        Object.entries(extended.private).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      );
    }
    return {
      id: value.id,
      htmlLink: value.htmlLink,
      extendedProperties: { private: privateProperties },
    };
  }
}

export function isGoogleCalendarUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      value.length <= 2048 &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === '443') &&
      ['calendar.google.com', 'www.google.com'].includes(url.hostname) &&
      url.pathname.startsWith('/calendar')
    );
  } catch {
    return false;
  }
}
