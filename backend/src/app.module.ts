import { Module } from '@nestjs/common';
import { GoogleCalendarController } from './calendar/google-calendar.controller.js';
import { GoogleCalendarService } from './calendar/google-calendar.service.js';
import { GoogleCalendarApiClient } from './calendar/google-calendar-api.client.js';
import { GoogleCalendarCipherService } from './calendar/google-calendar-cipher.service.js';
import { GoogleCalendarConfigurationService } from './calendar/google-calendar.configuration.js';
import { GoogleCalendarRepository } from './calendar/google-calendar.repository.js';
import { PostgresGoogleCalendarRepository } from './calendar/postgres-google-calendar.repository.js';
import { AuthController } from './auth/auth.controller.js';
import { AppAuthGuard } from './auth/app-auth.guard.js';
import { AuthRepository } from './auth/auth.repository.js';
import { AuthRateLimitGuard } from './auth/auth-rate-limit.guard.js';
import { AuthService } from './auth/auth.service.js';
import { PostgresAuthRepository } from './auth/postgres-auth.repository.js';
import { DatabaseService } from './database/database.service.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AngelicAngelController } from './integrations/angelic-angel/angelic-angel.controller.js';
import { AngelicAngelService } from './integrations/angelic-angel/angelic-angel.service.js';
import { XSessionCipherService } from './integrations/angelic-angel/x-session-cipher.service.js';
import { SecretService } from './security/secret.service.js';
import { PostgresTweetContentRepository } from './tweets/postgres-tweet-content.repository.js';
import { TweetContentController } from './tweets/tweet-content.controller.js';
import { TweetContentRepository } from './tweets/tweet-content.repository.js';
import { TweetContentService } from './tweets/tweet-content.service.js';
import { WebhookLoopbackGuard } from './tweets/webhook-loopback.guard.js';
import { XWebhookController } from './tweets/x-webhook.controller.js';
import { XApiClientService } from './integrations/x-api/x-api-client.service.js';
import { XProfileService } from './x-profiles/x-profile.service.js';
import { XProfileRepository } from './x-profiles/x-profile.repository.js';
import { PostgresXProfileRepository } from './x-profiles/postgres-x-profile.repository.js';
import { PostgresTweetFilterSettingsRepository } from './tweet-filters/postgres-tweet-filter-settings.repository.js';
import { TweetClassifierService } from './tweet-filters/tweet-classifier.service.js';
import { TweetFilterSettingsController } from './tweet-filters/tweet-filter-settings.controller.js';
import { TweetFilterSettingsRepository } from './tweet-filters/tweet-filter-settings.repository.js';
import { TweetFilterSettingsService } from './tweet-filters/tweet-filter-settings.service.js';

@Module({
  imports: [],
  controllers: [
    GoogleCalendarController,
    AppController,
    AuthController,
    AngelicAngelController,
    XWebhookController,
    TweetContentController,
    TweetFilterSettingsController,
  ],
  providers: [
    GoogleCalendarService,
    GoogleCalendarApiClient,
    GoogleCalendarCipherService,
    GoogleCalendarConfigurationService,
    {
      provide: GoogleCalendarRepository,
      useClass: PostgresGoogleCalendarRepository,
    },
    AppService,
    DatabaseService,
    SecretService,
    AuthService,
    AppAuthGuard,
    AuthRateLimitGuard,
    XSessionCipherService,
    AngelicAngelService,
    WebhookLoopbackGuard,
    TweetContentService,
    TweetClassifierService,
    TweetFilterSettingsService,
    XApiClientService,
    XProfileService,
    {
      provide: AuthRepository,
      useClass: PostgresAuthRepository,
    },
    {
      provide: TweetContentRepository,
      useClass: PostgresTweetContentRepository,
    },
    {
      provide: XProfileRepository,
      useClass: PostgresXProfileRepository,
    },
    {
      provide: TweetFilterSettingsRepository,
      useClass: PostgresTweetFilterSettingsRepository,
    },
  ],
})
export class AppModule {}
