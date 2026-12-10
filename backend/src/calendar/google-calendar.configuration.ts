import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { SecretService } from '../security/secret.service.js';

export const googleCalendarScope =
  'https://www.googleapis.com/auth/calendar.events.owned';
export const googleCalendarAppCallback = 'angelicagenda://google-calendar';

export interface GoogleCalendarConfiguration {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

@Injectable()
export class GoogleCalendarConfigurationService {
  constructor(private readonly secrets: SecretService) {}

  optional(): GoogleCalendarConfiguration | undefined {
    const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim();
    const redirectUri = process.env.GOOGLE_CALENDAR_REDIRECT_URI?.trim();
    if (
      !clientId ||
      !redirectUri ||
      !(
        process.env.GOOGLE_CALENDAR_CLIENT_SECRET ||
        process.env.GOOGLE_CALENDAR_CLIENT_SECRET_FILE
      )
    )
      return undefined;
    let uri: URL;
    try {
      uri = new URL(redirectUri);
    } catch {
      throw new Error('GOOGLE_CALENDAR_REDIRECT_URI is invalid');
    }
    if (
      uri.protocol !== 'https:' ||
      uri.username ||
      uri.password ||
      uri.hash ||
      uri.search ||
      uri.pathname !== '/integrations/google-calendar/callback'
    )
      throw new Error(
        'GOOGLE_CALENDAR_REDIRECT_URI must be an HTTPS callback URL',
      );
    if (!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/u.test(clientId))
      throw new Error('GOOGLE_CALENDAR_CLIENT_ID is invalid');
    return {
      clientId,
      redirectUri,
      clientSecret: this.secrets.googleCalendarClientSecret(),
    };
  }

  required(): GoogleCalendarConfiguration {
    const configuration = this.optional();
    if (!configuration)
      throw new ServiceUnavailableException(
        'Googleカレンダー連携は現在利用できません。',
      );
    return configuration;
  }
}
