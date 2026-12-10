import type { MockInstance } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { MemoryGoogleCalendarRepository } from '../../test/google-calendar.fixtures.js';
import { SecretService } from '../security/secret.service.js';
import { TweetContentRepository } from '../tweets/tweet-content.repository.js';
import type { TweetContent } from '../tweets/tweet-content.model.js';
import { buildCalendarEventCandidates } from './calendar-event-candidates.js';
import {
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client.js';
import { GoogleCalendarCipherService } from './google-calendar-cipher.service.js';
import { GoogleCalendarConfigurationService } from './google-calendar.configuration.js';
import {
  GoogleCalendarService,
  validateEventInput,
} from './google-calendar.service.js';
import type {
  CalendarEventInput,
  GoogleCredentials,
} from './google-calendar.model.js';

class CalendarTweets extends TweetContentRepository {
  stored = new Map<string, TweetContent>();
  async findById(userId: string, tweetId: string) {
    return this.stored.get(`${userId}:${tweetId}`) ?? null;
  }
  async findLatest() {
    return [];
  }
  async saveSourceAccount() {}
  async save(_userId: string, tweet: TweetContent) {
    return { duplicate: false, tweet };
  }
}

describe('GoogleCalendarService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  let repository: MemoryGoogleCalendarRepository;
  let tweets: CalendarTweets;
  let cipher: GoogleCalendarCipherService;
  let api: GoogleCalendarApiClient;
  let service: GoogleCalendarService;
  let exchangeCodeSpy: MockInstance<GoogleCalendarApiClient['exchangeCode']>;
  let refreshSpy: MockInstance<GoogleCalendarApiClient['refresh']>;
  let revokeSpy: MockInstance<GoogleCalendarApiClient['revoke']>;
  let insertEventSpy: MockInstance<GoogleCalendarApiClient['insertEvent']>;
  let credentials: GoogleCredentials;
  let tweet: TweetContent;
  let input: CalendarEventInput;
  const events = new Map<string, Record<string, unknown>>();

  beforeEach(() => {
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
    tweets = new CalendarTweets();
    const secrets = new SecretService();
    const config = new GoogleCalendarConfigurationService(secrets);
    cipher = new GoogleCalendarCipherService(secrets);
    api = new GoogleCalendarApiClient(config);
    service = new GoogleCalendarService(
      repository,
      tweets,
      cipher,
      config,
      api,
    );
    credentials = {
      accessToken: 'access-secret',
      refreshToken: 'refresh-secret',
      expiresAt: Date.now() + 3_600_000,
    };
    repository.connections.set(userId, {
      userId,
      connectionId: randomUUID(),
      encryptedCredentials: cipher.encrypt(userId, JSON.stringify(credentials)),
    });
    tweet = {
      tweetId: '123',
      text: 'ライブ開催\n2026年12月25日18:00〜20:00\n会場：東京',
      authorDisplayName: '公式',
      authorHandle: 'official',
      profileImageUrl: null,
      originalUrl: 'https://x.com/i/web/status/123',
      notificationType: 'tweet',
      sourceTag: null,
      notifiedAt: null,
      receivedAt: new Date('2026-12-09T00:00:00Z'),
    };
    tweets.stored.set(`${userId}:123`, tweet);
    const candidate = buildCalendarEventCandidates(tweet)[0];
    input = {
      candidateId: candidate.id,
      title: candidate.title,
      startAt: candidate.startAt!,
      endAt: candidate.endAt!,
      allDay: false,
      timeZone: 'Asia/Tokyo',
      reviewed: true,
      location: candidate.location,
    };
    events.clear();
    exchangeCodeSpy = vi
      .spyOn(api, 'exchangeCode')
      .mockResolvedValue(credentials);
    refreshSpy = vi.spyOn(api, 'refresh').mockResolvedValue(credentials);
    revokeSpy = vi.spyOn(api, 'revoke').mockResolvedValue(undefined);
    insertEventSpy = vi
      .spyOn(api, 'insertEvent')
      .mockImplementation(async (_token, body) => {
        const id = String(body.id);
        if (events.has(id)) throw new GoogleCalendarApiError(409, 'conflict');
        events.set(id, body);
        return {
          id,
          htmlLink: 'https://www.google.com/calendar/event?eid=test',
        };
      });
    vi.spyOn(api, 'getEvent').mockImplementation(async (_token, id) => {
      const event = events.get(id);
      return {
        id,
        htmlLink: 'https://www.google.com/calendar/event?eid=test',
        extendedProperties: event?.extendedProperties as {
          private: Record<string, string>;
        },
      };
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('uses state and PKCE, stores only ciphertext, and rejects callback replay', async () => {
    const authorization = await service.startAuthorization(userId);
    const url = new URL(authorization.authorizationUrl);
    const state = url.searchParams.get('state')!;
    expect(state).toMatch(/^[a-f0-9]{64}$/);
    const flow = repository.flows.get(
      createHash('sha256').update(state).digest('hex'),
    )!;
    const verifier = cipher.decrypt(userId, flow.encryptedVerifier);
    expect(url.searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(verifier).digest('base64url'),
    );
    expect(url.searchParams.get('scope')).toBe(
      'https://www.googleapis.com/auth/calendar.events.owned',
    );
    const callback = new URL(
      await service.finishAuthorization(state, 'auth-code', undefined),
    );
    expect(callback.searchParams.get('flow')).toBe(authorization.flowId);
    expect(callback.searchParams.get('result')).toBe('success');
    const encrypted = repository.connections.get(userId)!.encryptedCredentials;
    expect(encrypted).not.toContain(credentials.refreshToken);
    expect(cipher.decrypt(userId, encrypted)).toContain(
      credentials.refreshToken,
    );
    await expect(
      service.finishAuthorization(state, 'auth-code', undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(exchangeCodeSpy).toHaveBeenCalledOnce();
  });

  it('rejects expired state and preserves an existing connection on denial', async () => {
    const original = repository.connections.get(userId);
    const authorization = await service.startAuthorization(userId);
    const state = new URL(authorization.authorizationUrl).searchParams.get(
      'state',
    )!;
    const callback = new URL(
      await service.finishAuthorization(state, undefined, 'access_denied'),
    );
    expect(callback.searchParams.get('result')).toBe('cancelled');
    expect(repository.connections.get(userId)).toBe(original);
    expect(exchangeCodeSpy).not.toHaveBeenCalled();
    const expired = await service.startAuthorization(userId);
    const expiredState = new URL(expired.authorizationUrl).searchParams.get(
      'state',
    )!;
    for (const flow of repository.flows.values()) flow.expiresAt = new Date(0);
    await expect(
      service.finishAuthorization(expiredState, 'code', undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cannot restore a connection after authorization was cancelled by disconnect', async () => {
    const authorization = await service.startAuthorization(userId);
    const state = new URL(authorization.authorizationUrl).searchParams.get(
      'state',
    )!;
    exchangeCodeSpy.mockImplementationOnce(async () => {
      await repository.disconnect(userId);
      return credentials;
    });
    const callback = new URL(
      await service.finishAuthorization(state, 'code', undefined),
    );
    expect(callback.searchParams.get('result')).toBe('cancelled');
    expect(await repository.findConnection(userId)).toBeNull();
  });

  it('registers a source-bound event once across retries and contains the original post', async () => {
    const first = await service.register(userId, '123', input);
    const second = await service.register(userId, '123', input);
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.eventId).toBe(first.eventId);
    expect(events.size).toBe(1);
    const body = events.get(first.eventId)!;
    expect(body).toMatchObject({
      summary: input.title,
      start: { dateTime: input.startAt, timeZone: 'Asia/Tokyo' },
      end: { dateTime: input.endAt, timeZone: 'Asia/Tokyo' },
      source: { url: tweet.originalUrl },
    });
    expect(body.description).toContain(tweet.originalUrl);
    expect(body).not.toHaveProperty('attendees');
  });

  it('registers extracted program and performer details, and allows reviewed edits', async () => {
    tweet.text =
      '番組名：音楽の時間\n2026年12月25日19:00〜21:00\n出演：Novelbright、なとり\n会場：東京スタジオ';
    const candidate = buildCalendarEventCandidates(tweet)[0];
    const result = await service.register(userId, '123', {
      ...input,
      candidateId: candidate.id,
      title: candidate.title,
      startAt: candidate.startAt!,
      endAt: candidate.endAt!,
      location: candidate.location,
    });
    expect(events.get(result.eventId)).toMatchObject({
      summary: '音楽の時間',
      location: '東京スタジオ',
    });
    expect(events.get(result.eventId)!.description).toContain(
      'ジャンル：番組出演情報',
    );
    expect(events.get(result.eventId)!.description).toContain(
      '番組名：音楽の時間',
    );
    expect(events.get(result.eventId)!.description).toContain(
      '出演者：Novelbright、なとり',
    );
    expect(events.get(result.eventId)!.description).toContain(
      tweet.originalUrl,
    );
    events.clear();
    const edited = await service.register(userId, '123', {
      ...input,
      candidateId: candidate.id,
      details: '確認済みの内容 <追加メモ>',
      location: '大阪スタジオ',
    });
    expect(events.get(edited.eventId)!.location).toBe('大阪スタジオ');
    expect(events.get(edited.eventId)!.description).toContain(
      'ジャンル：番組出演情報',
    );
    expect(events.get(edited.eventId)!.description).toContain(
      '確認済みの内容 &lt;追加メモ&gt;',
    );
  });

  it('rejects an inferred performer until the user has reviewed the content', async () => {
    tweet.text =
      'テレビ番組「音楽の時間」に出演します！\n2026年12月25日19:00〜21:00';
    tweet.authorDisplayName = 'Novelbright OFFICIAL';
    const candidate = buildCalendarEventCandidates(tweet)[0];
    await expect(
      service.register(userId, '123', {
        ...input,
        candidateId: candidate.id,
        reviewed: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(insertEventSpy).not.toHaveBeenCalled();
    await expect(
      service.register(userId, '123', {
        ...input,
        candidateId: candidate.id,
        reviewed: true,
      }),
    ).resolves.toMatchObject({ duplicate: false });
  });

  it('rejects posts belonging to another user and unrecognized candidates', async () => {
    await expect(
      service.register('other-user', '123', input),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.register(userId, '123', {
        ...input,
        candidateId: 'a'.repeat(64),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(insertEventSpy).not.toHaveBeenCalled();
  });

  it('requires explicit review of completed years and manual dates', async () => {
    tweet.text = '公演：12月25日18:00';
    const candidate = buildCalendarEventCandidates(tweet)[0];
    const edited = { ...input, candidateId: candidate.id, reviewed: false };
    await expect(
      service.register(userId, '123', edited),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.register(userId, '123', { ...edited, reviewed: true }),
    ).resolves.toMatchObject({ duplicate: false });
  });

  it('uses local calendar dates and an exclusive end for all-day events', async () => {
    tweet.text = '開催日：2026年12月25日';
    const candidate = buildCalendarEventCandidates(tweet)[0];
    const result = await service.register(userId, '123', {
      ...input,
      candidateId: candidate.id,
      allDay: true,
      startAt: candidate.startAt!,
      endAt: candidate.endAt!,
    });
    expect(events.get(result.eventId)).toMatchObject({
      start: { date: '2026-12-25' },
      end: { date: '2026-12-26' },
    });
  });

  it('refreshes expired tokens without another interactive sign-in', async () => {
    const connection = repository.connections.get(userId)!;
    connection.encryptedCredentials = cipher.encrypt(
      userId,
      JSON.stringify({ ...credentials, expiresAt: 0 }),
    );
    await service.register(userId, '123', input);
    expect(refreshSpy).toHaveBeenCalledOnce();
    expect(exchangeCodeSpy).not.toHaveBeenCalled();
  });

  it('requests reconnection without invalidating the app session when Google revokes a token', async () => {
    const connection = repository.connections.get(userId)!;
    connection.encryptedCredentials = cipher.encrypt(
      userId,
      JSON.stringify({ ...credentials, expiresAt: 0 }),
    );
    refreshSpy.mockRejectedValueOnce(
      new GoogleCalendarApiError(400, 'invalid_grant'),
    );
    await expect(service.register(userId, '123', input)).rejects.toMatchObject({
      response: { code: 'GOOGLE_RECONNECT_REQUIRED' },
      status: 409,
    });
    expect(insertEventSpy).not.toHaveBeenCalled();
    expect((await service.status(userId)).connected).toBe(false);
  });

  it('refreshes once after an unauthorized event request', async () => {
    insertEventSpy.mockRejectedValueOnce(
      new GoogleCalendarApiError(401, 'unauthorized'),
    );
    await expect(service.register(userId, '123', input)).resolves.toMatchObject(
      { duplicate: false },
    );
    expect(refreshSpy).toHaveBeenCalledOnce();
    expect(insertEventSpy).toHaveBeenCalledTimes(2);
  });

  it('clears a corrupted connection without exposing stored credentials', async () => {
    const connection = repository.connections.get(userId)!;
    connection.encryptedCredentials = 'invalid ciphertext';
    await expect(service.register(userId, '123', input)).rejects.toMatchObject({
      status: 409,
      response: { code: 'GOOGLE_RECONNECT_REQUIRED' },
    });
    expect((await service.status(userId)).connected).toBe(false);
    expect(insertEventSpy).not.toHaveBeenCalled();
  });

  it('deletes local credentials even if Google revocation fails', async () => {
    revokeSpy.mockRejectedValueOnce(
      new GoogleCalendarApiError(504, 'network_error'),
    );
    await expect(service.disconnect(userId)).resolves.toEqual({
      revoked: false,
    });
    expect(await repository.findConnection(userId)).toBeNull();
  });

  it('rejects invalid times, missing titles and invalid time zones', () => {
    for (const invalid of [
      { ...input, endAt: input.startAt },
      { ...input, title: '  ' },
      { ...input, timeZone: 'Invalid/Zone' },
    ]) {
      expect(() => validateEventInput(invalid)).toThrow(BadRequestException);
    }
  });

  it('binds ciphertext to the user and rejects tampering', () => {
    const encrypted = cipher.encrypt(userId, 'secret');
    expect(() => cipher.decrypt('another-user', encrypted)).toThrow();
    const envelope = JSON.parse(encrypted);
    envelope.ciphertext =
      (envelope.ciphertext.startsWith('A') ? 'B' : 'A') +
      envelope.ciphertext.slice(1);
    expect(() => cipher.decrypt(userId, JSON.stringify(envelope))).toThrow();
  });
});
