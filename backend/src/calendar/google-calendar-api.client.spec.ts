import { SecretService } from '../security/secret.service.js';
import {
  GoogleCalendarConfigurationService,
  googleCalendarScope,
} from './google-calendar.configuration.js';
import {
  GoogleCalendarApiClient,
  isGoogleCalendarUrl,
} from './google-calendar-api.client.js';

describe('GoogleCalendarApiClient', () => {
  const fetchSpy = vi.fn();
  let client: GoogleCalendarApiClient;
  beforeEach(() => {
    vi.stubEnv(
      'GOOGLE_CALENDAR_CLIENT_ID',
      'client.apps.googleusercontent.com',
    );
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', 'test-client-secret');
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET_FILE', '');
    vi.stubEnv(
      'GOOGLE_CALENDAR_REDIRECT_URI',
      'https://example.com/integrations/google-calendar/callback',
    );
    fetchSpy.mockReset();
    vi.stubGlobal('fetch', fetchSpy);
    client = new GoogleCalendarApiClient(
      new GoogleCalendarConfigurationService(new SecretService()),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('exchanges a code with PKCE and only the configured redirect URI', async () => {
    fetchSpy.mockResolvedValueOnce(
      Response.json({
        access_token: 'access',
        refresh_token: 'refresh',
        expires_in: 3600,
        scope: googleCalendarScope,
      }),
    );
    const credentials = await client.exchangeCode('code', 'verifier');
    const [url, request] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://oauth2.googleapis.com/token');
    expect(Object.fromEntries(request.body)).toMatchObject({
      grant_type: 'authorization_code',
      code: 'code',
      code_verifier: 'verifier',
      redirect_uri: 'https://example.com/integrations/google-calendar/callback',
    });
    expect(request.redirect).toBe('error');
    expect(credentials).toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
    });
  });

  it('retains the refresh token when Google does not rotate it', async () => {
    fetchSpy.mockResolvedValueOnce(
      Response.json({ access_token: 'fresh', expires_in: 3600 }),
    );
    expect(
      await client.refresh({
        accessToken: 'old',
        refreshToken: 'refresh',
        expiresAt: 0,
      }),
    ).toMatchObject({ accessToken: 'fresh', refreshToken: 'refresh' });
  });

  it('retries only idempotent event operations with the same ID', async () => {
    fetchSpy.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    fetchSpy.mockResolvedValueOnce(
      Response.json({
        id: 'aa123',
        htmlLink: 'https://www.google.com/calendar/event?eid=test',
      }),
    );
    await client.insertEvent('access', { id: 'aa123', summary: '予定' });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[0][1].body).toBe(fetchSpy.mock.calls[1][1].body);
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValue(Response.json({}, { status: 503 }));
    await expect(client.exchangeCode('code', 'verifier')).rejects.toMatchObject(
      { status: 503 },
    );
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('bounds network retries and does not expose external error contents', async () => {
    fetchSpy.mockImplementation(async () => {
      throw new Error('private-token-in-network-error');
    });
    await expect(client.getEvent('access', 'aa123')).rejects.toMatchObject({
      status: 504,
      message: 'Google Calendar request failed',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('rejects missing refresh tokens, wrong scopes and non-calendar event links', async () => {
    fetchSpy.mockResolvedValueOnce(
      Response.json({ access_token: 'access', expires_in: 3600 }),
    );
    await expect(client.exchangeCode('code', 'verifier')).rejects.toMatchObject(
      { reason: 'invalid_credentials' },
    );
    fetchSpy.mockResolvedValueOnce(
      Response.json({
        access_token: 'access',
        refresh_token: 'refresh',
        expires_in: 3600,
        scope: 'unrelated',
      }),
    );
    await expect(client.exchangeCode('code', 'verifier')).rejects.toMatchObject(
      { reason: 'invalid_credentials' },
    );
    fetchSpy.mockResolvedValueOnce(
      Response.json({ id: 'aa123', htmlLink: 'https://example.com/private' }),
    );
    await expect(client.getEvent('access', 'aa123')).rejects.toMatchObject({
      reason: 'invalid_event',
    });
    for (const url of [
      'http://calendar.google.com/calendar',
      'https://calendar.google.com.evil.test/calendar',
      'https://user:secret@www.google.com/calendar',
    ])
      expect(isGoogleCalendarUrl(url)).toBe(false);
  });
});
