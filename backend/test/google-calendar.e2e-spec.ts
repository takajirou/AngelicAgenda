import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthService } from '../src/auth/auth.service.js';
import { AppAuthGuard } from '../src/auth/app-auth.guard.js';
import { GoogleCalendarController } from '../src/calendar/google-calendar.controller.js';
import { GoogleCalendarService } from '../src/calendar/google-calendar.service.js';
import { GoogleCalendarConfigurationService } from '../src/calendar/google-calendar.configuration.js';
import { GoogleCalendarCipherService } from '../src/calendar/google-calendar-cipher.service.js';
import { GoogleCalendarApiClient } from '../src/calendar/google-calendar-api.client.js';
import { GoogleCalendarRepository } from '../src/calendar/google-calendar.repository.js';
import { SecretService } from '../src/security/secret.service.js';
import { TweetContentRepository } from '../src/tweets/tweet-content.repository.js';
import {
  serializeTweetContent,
  type TweetContent,
} from '../src/tweets/tweet-content.model.js';
import { MemoryGoogleCalendarRepository } from './google-calendar.fixtures.js';

describe('Google calendar API (e2e)', () => {
  let app: INestApplication;
  let repository: MemoryGoogleCalendarRepository;
  const user = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@example.com',
  };
  const tweet: TweetContent = {
    tweetId: '123',
    text: '公演：2026年12月25日18:00〜20:00',
    authorDisplayName: '公式',
    authorHandle: 'official',
    profileImageUrl: null,
    originalUrl: 'https://x.com/i/web/status/123',
    notificationType: 'tweet',
    sourceTag: null,
    notifiedAt: null,
    receivedAt: new Date('2026-12-09T00:00:00Z'),
  };
  const candidate = serializeTweetContent(tweet).calendarCandidates[0];
  const input = {
    candidateId: candidate.id,
    reviewed: true,
    title: candidate.title,
    startAt: candidate.startAt,
    endAt: candidate.endAt,
    allDay: candidate.allDay,
    timeZone: candidate.timeZone,
  };
  const insertEvent = vi.fn();
  const exchangeCode = vi.fn();

  beforeEach(async () => {
    vi.stubEnv(
      'GOOGLE_CALENDAR_CLIENT_ID',
      'test-client.apps.googleusercontent.com',
    );
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', 'test-google-client-secret');
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET_FILE', '');
    vi.stubEnv(
      'GOOGLE_CALENDAR_REDIRECT_URI',
      'https://example.com/integrations/google-calendar/callback',
    );
    vi.stubEnv('X_SESSION_ENCRYPTION_KEY', 'ab'.repeat(32));
    vi.stubEnv('X_SESSION_ENCRYPTION_KEY_FILE', '');
    repository = new MemoryGoogleCalendarRepository();
    exchangeCode.mockReset().mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 3_600_000,
    });
    insertEvent.mockReset().mockImplementation(async (_token, body) => ({
      id: body.id,
      htmlLink: 'https://www.google.com/calendar/event?eid=test',
    }));
    const module = await Test.createTestingModule({
      controllers: [GoogleCalendarController],
      providers: [
        GoogleCalendarService,
        GoogleCalendarConfigurationService,
        GoogleCalendarCipherService,
        SecretService,
        AppAuthGuard,
        {
          provide: AuthService,
          useValue: {
            authenticate: vi.fn(async (token) =>
              token === 'test-session' ? user : null,
            ),
          },
        },
        { provide: GoogleCalendarRepository, useValue: repository },
        {
          provide: TweetContentRepository,
          useValue: {
            findById: vi.fn(async (id, tweetId) =>
              id === user.id && tweetId === tweet.tweetId ? tweet : null,
            ),
          },
        },
        {
          provide: GoogleCalendarApiClient,
          useValue: { exchangeCode, insertEvent, revoke: vi.fn() },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });
  afterEach(async () => {
    await app.close();
    vi.unstubAllEnvs();
  });

  const connect = async () => {
    const authorization = await request(app.getHttpServer())
      .post('/integrations/google-calendar/authorize')
      .auth('test-session', { type: 'bearer' })
      .expect(200);
    const state = new URL(authorization.body.authorizationUrl).searchParams.get(
      'state',
    )!;
    const callback = await request(app.getHttpServer())
      .get('/integrations/google-calendar/callback')
      .query({ state, code: 'test-code' })
      .expect(302);
    expect(callback.headers.location).toBe(
      `angelicagenda://google-calendar?flow=${authorization.body.flowId}&result=success`,
    );
    expect(callback.headers['cache-control']).toBe('no-store');
    expect(callback.headers.location).not.toContain('test-code');
    return state;
  };

  it('requires an app session at every private endpoint', async () => {
    await request(app.getHttpServer())
      .get('/integrations/google-calendar/status')
      .expect(401);
    await request(app.getHttpServer())
      .post('/integrations/google-calendar/authorize')
      .expect(401);
    await request(app.getHttpServer())
      .post('/integrations/google-calendar/tweets/123/events')
      .send(input)
      .expect(401);
    await request(app.getHttpServer())
      .delete('/integrations/google-calendar/connection')
      .expect(401);
  });

  it('authorizes, registers and returns status without exposing credentials', async () => {
    const state = await connect();
    await request(app.getHttpServer())
      .get('/integrations/google-calendar/callback')
      .query({ state, code: 'replay' })
      .expect(400);
    const result = await request(app.getHttpServer())
      .post('/integrations/google-calendar/tweets/123/events')
      .auth('test-session', { type: 'bearer' })
      .send(input)
      .expect(200);
    expect(result.body).toMatchObject({
      tweetId: '123',
      candidateId: candidate.id,
      duplicate: false,
    });
    await request(app.getHttpServer())
      .get('/integrations/google-calendar/status')
      .auth('test-session', { type: 'bearer' })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          available: true,
          connected: true,
          events: [expect.objectContaining({ tweetId: '123' })],
        });
        expect(body).not.toHaveProperty('accessToken');
        expect(body).not.toHaveProperty('refreshToken');
      });
    await request(app.getHttpServer())
      .delete('/integrations/google-calendar/connection')
      .auth('test-session', { type: 'bearer' })
      .expect(200)
      .expect({ revoked: true });
    expect(await repository.findConnection(user.id)).toBeNull();
  });

  it.each([
    { ...input, startAt: '2026-12-25T18:00:00' },
    { ...input, endAt: '2026-02-30T20:00:00Z' },
    { ...input, allDay: 'false' },
    { ...input, reviewed: undefined },
    { ...input, title: ' ' },
    { ...input, timeZone: 'Invalid/Zone' },
    { ...input, candidateId: 'arbitrary' },
    { ...input, details: 'a'.repeat(2001) },
    { ...input, details: 123 },
  ])('rejects invalid registration input %j', async (invalid) => {
    await request(app.getHttpServer())
      .post('/integrations/google-calendar/tweets/123/events')
      .auth('test-session', { type: 'bearer' })
      .send(invalid)
      .expect(400);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it('never creates events for a post the user does not own', async () => {
    await connect();
    await request(app.getHttpServer())
      .post('/integrations/google-calendar/tweets/456/events')
      .auth('test-session', { type: 'bearer' })
      .send(input)
      .expect(404);
    expect(insertEvent).not.toHaveBeenCalled();
  });

  it('fails closed for missing or forged OAuth state', async () => {
    await request(app.getHttpServer())
      .get('/integrations/google-calendar/callback')
      .query({ code: 'test' })
      .expect(400);
    await request(app.getHttpServer())
      .get('/integrations/google-calendar/callback')
      .query({
        state: 'a'.repeat(64),
        code: 'test',
        redirect_uri: 'https://example.net',
      })
      .expect(400);
    expect(exchangeCode).not.toHaveBeenCalled();
  });

  it('reports an unconfigured integration without disabling the rest of the app', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', '');
    await request(app.getHttpServer())
      .get('/integrations/google-calendar/status')
      .auth('test-session', { type: 'bearer' })
      .expect(200)
      .expect({ available: false, connected: false, events: [] });
    await request(app.getHttpServer())
      .post('/integrations/google-calendar/authorize')
      .auth('test-session', { type: 'bearer' })
      .expect(503);
  });
});
