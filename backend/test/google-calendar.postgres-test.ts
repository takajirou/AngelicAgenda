import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseService } from '../src/database/database.service.js';
import { PostgresGoogleCalendarRepository } from '../src/calendar/postgres-google-calendar.repository.js';
import type {
  GoogleCalendarFlow,
  GoogleCalendarConnection,
} from '../src/calendar/google-calendar.model.js';

describe('Google calendar persistence (PostgreSQL)', () => {
  const database = new DatabaseService();
  const repository = new PostgresGoogleCalendarRepository(database);
  const previousUrl = process.env.DATABASE_URL;
  let userId: string;
  let otherUserId: string;
  const flow = (id = userId): GoogleCalendarFlow => ({
    id: randomUUID(),
    userId: id,
    stateHash: randomBytes(32).toString('hex'),
    encryptedVerifier: 'ciphertext',
    expiresAt: new Date(Date.now() + 600_000),
  });
  const connection = (): GoogleCalendarConnection => ({
    userId,
    connectionId: randomUUID(),
    encryptedCredentials: 'encrypted-google-tokens',
  });
  const authorize = async () => {
    const pending = flow();
    await repository.saveFlow(pending);
    await repository.consumeFlow(pending.stateHash, new Date());
    const result = connection();
    expect(await repository.saveConnection(result, pending.id)).toBe(true);
    return result;
  };

  beforeAll(async () => {
    if (!process.env.TEST_DATABASE_URL)
      throw new Error(
        'TEST_DATABASE_URL must point to an isolated test database',
      );
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    await database.onModuleInit();
  });
  beforeEach(async () => {
    userId = randomUUID();
    otherUserId = randomUUID();
    for (const id of [userId, otherUserId])
      await database.query(
        'INSERT INTO app_users (id, email, password_salt, password_hash) VALUES ($1, $2, $3, $4)',
        [id, `${id}@example.com`, Buffer.from('test'), Buffer.from('test')],
      );
  });
  afterEach(async () => {
    await database.query('DELETE FROM app_users WHERE id = ANY($1::uuid[])', [
      [userId, otherUserId],
    ]);
  });
  afterAll(async () => {
    await database.onModuleDestroy();
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  it('consumes state once under concurrent callbacks and rejects expired state', async () => {
    const pending = flow();
    await repository.saveFlow(pending);
    const results = await Promise.all([
      repository.consumeFlow(pending.stateHash, new Date()),
      repository.consumeFlow(pending.stateHash, new Date()),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const expired = { ...flow(), expiresAt: new Date(0) };
    await repository.saveFlow(expired);
    expect(
      await repository.consumeFlow(expired.stateHash, new Date()),
    ).toBeNull();
    expect(await repository.saveConnection(connection(), expired.id)).toBe(
      false,
    );
  });

  it('cancels earlier authorization on a new flow or disconnect', async () => {
    const first = flow();
    await repository.saveFlow(first);
    await repository.consumeFlow(first.stateHash, new Date());
    const second = flow();
    await repository.saveFlow(second);
    expect(await repository.saveConnection(connection(), first.id)).toBe(false);
    await repository.consumeFlow(second.stateHash, new Date());
    await repository.disconnect(userId);
    expect(await repository.saveConnection(connection(), second.id)).toBe(
      false,
    );
    expect(await repository.findConnection(userId)).toBeNull();
  });

  it('isolates credentials, deduplicates events and clears old statuses on reconnect', async () => {
    const current = await authorize();
    const record = {
      tweetId: '123',
      candidateId: 'a'.repeat(64),
      eventId: 'aa123',
      htmlUrl: 'https://www.google.com/calendar/event?eid=test',
    };
    await Promise.all([
      repository.saveRegistration(userId, current.connectionId, record),
      repository.saveRegistration(userId, current.connectionId, record),
    ]);
    expect(
      await repository.listRegistrations(userId, current.connectionId),
    ).toEqual([record]);
    expect(await repository.findConnection(otherUserId)).toBeNull();
    expect(
      await repository.listRegistrations(otherUserId, current.connectionId),
    ).toEqual([]);
    expect(
      await repository.updateCredentials(
        otherUserId,
        current.connectionId,
        'invalid',
      ),
    ).toBe(false);
    const next = await authorize();
    expect(
      await repository.updateCredentials(userId, current.connectionId, 'stale'),
    ).toBe(false);
    await repository.invalidateConnection(userId, current.connectionId);
    expect(await repository.findConnection(userId)).toEqual(next);
    expect(
      await repository.listRegistrations(userId, current.connectionId),
    ).toEqual([]);
    await repository.saveRegistration(userId, current.connectionId, record);
    expect(
      await repository.listRegistrations(userId, next.connectionId),
    ).toEqual([]);
    await repository.saveRegistration(userId, next.connectionId, record);
    await database.query('DELETE FROM app_users WHERE id = $1', [userId]);
    expect(await repository.findConnection(userId)).toBeNull();
    expect(
      await repository.listRegistrations(userId, next.connectionId),
    ).toEqual([]);
  });
});
