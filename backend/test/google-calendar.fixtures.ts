import { GoogleCalendarRepository } from '../src/calendar/google-calendar.repository.js';
import type {
  GoogleCalendarConnection,
  GoogleCalendarFlow,
  GoogleCalendarRegistration,
} from '../src/calendar/google-calendar.model.js';

export class MemoryGoogleCalendarRepository extends GoogleCalendarRepository {
  flows = new Map<string, GoogleCalendarFlow & { consumed?: boolean }>();
  connections = new Map<string, GoogleCalendarConnection>();
  registrations = new Map<string, GoogleCalendarRegistration>();
  async saveFlow(flow: GoogleCalendarFlow) {
    for (const [key, value] of this.flows)
      if (value.userId === flow.userId) this.flows.delete(key);
    this.flows.set(flow.stateHash, { ...flow });
  }
  async consumeFlow(stateHash: string, now: Date) {
    const flow = this.flows.get(stateHash);
    if (!flow || flow.consumed || flow.expiresAt <= now) return null;
    flow.consumed = true;
    return flow;
  }
  async findConnection(userId: string) {
    return this.connections.get(userId) ?? null;
  }
  async saveConnection(connection: GoogleCalendarConnection, flowId: string) {
    const entry = [...this.flows.entries()].find(
      ([, flow]) =>
        flow.id === flowId &&
        flow.userId === connection.userId &&
        flow.consumed,
    );
    if (!entry) return false;
    this.flows.delete(entry[0]);
    this.connections.set(connection.userId, connection);
    return true;
  }
  async updateCredentials(
    userId: string,
    connectionId: string,
    encryptedCredentials: string,
  ) {
    const current = this.connections.get(userId);
    if (!current || current.connectionId !== connectionId) return false;
    current.encryptedCredentials = encryptedCredentials;
    return true;
  }
  async invalidateConnection(userId: string, connectionId: string) {
    if (this.connections.get(userId)?.connectionId === connectionId)
      this.connections.delete(userId);
  }
  async disconnect(userId: string) {
    this.connections.delete(userId);
    for (const [key, flow] of this.flows)
      if (flow.userId === userId) this.flows.delete(key);
  }
  async listRegistrations(userId: string, connectionId: string) {
    return [...this.registrations]
      .filter(([key]) => key.startsWith(`${userId}:${connectionId}:`))
      .map(([, value]) => value);
  }
  async saveRegistration(
    userId: string,
    connectionId: string,
    registration: GoogleCalendarRegistration,
  ) {
    this.registrations.set(
      `${userId}:${connectionId}:${registration.tweetId}:${registration.candidateId}`,
      registration,
    );
  }
}
