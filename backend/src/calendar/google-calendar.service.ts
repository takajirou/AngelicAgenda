import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { TweetContentRepository } from '../tweets/tweet-content.repository.js';
import { buildCalendarEventCandidates } from './calendar-event-candidates.js';
import {
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
  type GoogleEventResult,
} from './google-calendar-api.client.js';
import { GoogleCalendarCipherService } from './google-calendar-cipher.service.js';
import {
  GoogleCalendarConfigurationService,
  googleCalendarAppCallback,
  googleCalendarScope,
} from './google-calendar.configuration.js';
import { GoogleCalendarRepository } from './google-calendar.repository.js';
import type {
  CalendarEventInput,
  GoogleCalendarConnection,
  GoogleCredentials,
} from './google-calendar.model.js';

const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);
  constructor(
    private readonly repository: GoogleCalendarRepository,
    private readonly tweets: TweetContentRepository,
    private readonly cipher: GoogleCalendarCipherService,
    private readonly configuration: GoogleCalendarConfigurationService,
    private readonly api: GoogleCalendarApiClient,
  ) {}

  async status(userId: string) {
    if (!this.configuration.optional())
      return { available: false, connected: false, events: [] };
    const connection = await this.repository.findConnection(userId);
    return {
      available: true,
      connected: Boolean(connection),
      events: connection
        ? await this.repository.listRegistrations(
            userId,
            connection.connectionId,
          )
        : [],
    };
  }

  async startAuthorization(userId: string) {
    const config = this.configuration.required();
    const id = randomUUID();
    const state = randomBytes(32).toString('hex');
    const verifier = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    await this.repository.saveFlow({
      id,
      userId,
      stateHash: hash(state),
      encryptedVerifier: this.cipher.encrypt(userId, verifier),
      expiresAt,
    });
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: googleCalendarScope,
      state,
      access_type: 'offline',
      prompt: 'consent',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    }).toString();
    return {
      flowId: id,
      authorizationUrl: url.toString(),
      expiresAt: expiresAt.toISOString(),
    };
  }

  async finishAuthorization(
    state: string,
    code: string | undefined,
    providerError: string | undefined,
  ): Promise<string> {
    this.configuration.required();
    const flow = await this.repository.consumeFlow(hash(state), new Date());
    if (!flow)
      throw new BadRequestException(
        '認証の有効期限が切れたか、すでに処理されています。アプリからやり直してください。',
      );
    let result = 'failed';
    if (providerError === 'access_denied') result = 'cancelled';
    else if (code && !providerError) {
      try {
        const credentials = await this.api.exchangeCode(
          code,
          this.cipher.decrypt(flow.userId, flow.encryptedVerifier),
        );
        const saved = await this.repository.saveConnection(
          {
            userId: flow.userId,
            connectionId: randomUUID(),
            encryptedCredentials: this.cipher.encrypt(
              flow.userId,
              JSON.stringify(credentials),
            ),
          },
          flow.id,
        );
        result = saved ? 'success' : 'cancelled';
      } catch {
        // 認証コードやトークンは診断ログにも含めない。以前の連携は成功時だけ置き換える。
        this.logger.warn('Google calendar authorization failed');
      }
    }
    const callback = new URL(googleCalendarAppCallback);
    callback.search = new URLSearchParams({ flow: flow.id, result }).toString();
    return callback.toString();
  }

  async register(userId: string, tweetId: string, input: CalendarEventInput) {
    this.configuration.required();
    validateEventInput(input);
    const tweet = await this.tweets.findById(userId, tweetId);
    if (!tweet) throw new NotFoundException('告知が見つかりません。');
    const candidates = buildCalendarEventCandidates(tweet);
    const candidate = candidates.find((item) => item.id === input.candidateId);
    if (!candidate)
      throw new BadRequestException(
        '告知の日程が更新されています。一覧を再読み込みしてください。',
      );
    if (candidate.requiresReview && input.reviewed !== true)
      throw new BadRequestException(
        '補完した出演者・イベント内容や日時を確認してから登録してください。',
      );
    const connection = await this.repository.findConnection(userId);
    if (!connection) throw reconnectRequired();
    const key = hash(
      `v1:${userId}:${connection.connectionId}:${tweetId}:${input.candidateId}`,
    );
    const eventId = `aa${key}`;
    const allDayDate = (value: string) => {
      const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en', {
          timeZone: input.timeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        })
          .formatToParts(new Date(value))
          .map((part) => [part.type, part.value]),
      );
      return `${parts.year}-${parts.month}-${parts.day}`;
    };
    const start = input.allDay
      ? { date: allDayDate(input.startAt) }
      : { dateTime: input.startAt, timeZone: input.timeZone };
    const end = input.allDay
      ? { date: allDayDate(input.endAt) }
      : { dateTime: input.endAt, timeZone: input.timeZone };
    if (input.allDay && start.date! >= end.date!)
      throw new BadRequestException(
        '終日の終了日は開始日の翌日以降にしてください。',
      );
    const escape = (value: string) =>
      value
        .replace(/&/gu, '&amp;')
        .replace(/</gu, '&lt;')
        .replace(/>/gu, '&gt;');
    const event = {
      id: eventId,
      summary: input.title.trim(),
      start,
      end,
      location: input.location?.trim() ?? '',
      description: escape(
        `AngelicAgendaから登録\nジャンル：${candidate.details.genreLabel}\n\n${input.details ?? candidate.details.summary}\n\n発信元：${tweet.authorDisplayName}\n元投稿：${tweet.originalUrl}\n\n元投稿の本文：\n${Array.from(tweet.text).slice(0, 5000).join('')}`,
      ),
      source: { title: '元のポスト', url: tweet.originalUrl },
      extendedProperties: { private: { agendaRegistrationKey: key } },
    };
    try {
      let duplicate = false;
      const saved = await this.withCredentials(
        connection,
        async (credentials) => {
          try {
            return await this.api.insertEvent(credentials.accessToken, event);
          } catch (error) {
            if (
              !(error instanceof GoogleCalendarApiError) ||
              error.status !== 409
            )
              throw error;
            const existing = await this.api.getEvent(
              credentials.accessToken,
              eventId,
            );
            if (
              existing.extendedProperties?.private?.agendaRegistrationKey !==
              key
            )
              throw new GoogleCalendarApiError(409, 'event_conflict');
            duplicate = true;
            return existing;
          }
        },
      );
      if (saved.id !== eventId)
        throw new GoogleCalendarApiError(502, 'invalid_event_id');
      const registration = {
        tweetId,
        candidateId: input.candidateId,
        eventId,
        htmlUrl: saved.htmlLink,
      };
      await this.repository.saveRegistration(
        userId,
        connection.connectionId,
        registration,
      );
      return { ...registration, duplicate };
    } catch (error) {
      if (error instanceof GoogleCalendarApiError) {
        if (error.status === 401 || error.reason === 'invalid_grant') {
          await this.repository.invalidateConnection(
            userId,
            connection.connectionId,
          );
          throw reconnectRequired();
        }
        throw new BadGatewayException(
          'Googleカレンダーに登録できませんでした。時間をおいて再試行してください。',
        );
      }
      throw error;
    }
  }

  async disconnect(userId: string) {
    const connection = await this.repository.findConnection(userId);
    await this.repository.disconnect(userId);
    if (!connection) return { revoked: true };
    try {
      const credentials = this.readCredentials(connection);
      await this.api.revoke(credentials.refreshToken);
      return { revoked: true };
    } catch {
      this.logger.warn(
        'Google calendar local connection removed; token revocation failed',
      );
      return { revoked: false };
    }
  }

  private readCredentials(
    connection: GoogleCalendarConnection,
  ): GoogleCredentials {
    try {
      const value: unknown = JSON.parse(
        this.cipher.decrypt(connection.userId, connection.encryptedCredentials),
      );
      if (
        !value ||
        typeof value !== 'object' ||
        !('accessToken' in value) ||
        typeof value.accessToken !== 'string' ||
        !('refreshToken' in value) ||
        typeof value.refreshToken !== 'string' ||
        !('expiresAt' in value) ||
        typeof value.expiresAt !== 'number'
      )
        throw new Error('Stored Google credentials are invalid');
      return {
        accessToken: value.accessToken,
        refreshToken: value.refreshToken,
        expiresAt: value.expiresAt,
      };
    } catch {
      throw reconnectRequired();
    }
  }

  private async withCredentials(
    connection: GoogleCalendarConnection,
    work: (credentials: GoogleCredentials) => Promise<GoogleEventResult>,
  ): Promise<GoogleEventResult> {
    let credentials: GoogleCredentials;
    try {
      credentials = this.readCredentials(connection);
    } catch (error) {
      await this.repository.invalidateConnection(
        connection.userId,
        connection.connectionId,
      );
      throw error;
    }
    if (credentials.expiresAt <= Date.now() + 60_000)
      credentials = await this.refresh(connection, credentials);
    try {
      return await work(credentials);
    } catch (error) {
      if (!(error instanceof GoogleCalendarApiError) || error.status !== 401)
        throw error;
      return work(await this.refresh(connection, credentials));
    }
  }

  private async refresh(
    connection: GoogleCalendarConnection,
    credentials: GoogleCredentials,
  ): Promise<GoogleCredentials> {
    const fresh = await this.api.refresh(credentials);
    const saved = await this.repository.updateCredentials(
      connection.userId,
      connection.connectionId,
      this.cipher.encrypt(connection.userId, JSON.stringify(fresh)),
    );
    if (!saved) throw reconnectRequired();
    return fresh;
  }
}

function reconnectRequired(): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    code: 'GOOGLE_RECONNECT_REQUIRED',
    message: 'Googleカレンダーとの連携をやり直してください。',
  });
}

export function validateEventInput(input: CalendarEventInput): void {
  const start = Date.parse(input.startAt);
  const end = Date.parse(input.endAt);
  if (
    !input.title.trim() ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start ||
    end - start > 366 * 24 * 60 * 60_000
  )
    throw new BadRequestException(
      '予定のタイトルと開始・終了日時を確認してください。',
    );
  try {
    new Intl.DateTimeFormat('ja-JP', { timeZone: input.timeZone }).format(
      new Date(start),
    );
  } catch {
    throw new BadRequestException('タイムゾーンが不正です。');
  }
}
