import type {
  GoogleCalendarConnection,
  GoogleCalendarFlow,
  GoogleCalendarRegistration,
} from './google-calendar.model.js';

export abstract class GoogleCalendarRepository {
  abstract saveFlow(flow: GoogleCalendarFlow): Promise<void>;
  abstract consumeFlow(
    stateHash: string,
    now: Date,
  ): Promise<GoogleCalendarFlow | null>;
  abstract findConnection(
    userId: string,
  ): Promise<GoogleCalendarConnection | null>;
  abstract saveConnection(
    connection: GoogleCalendarConnection,
    flowId: string,
  ): Promise<boolean>;
  abstract updateCredentials(
    userId: string,
    connectionId: string,
    encryptedCredentials: string,
  ): Promise<boolean>;
  abstract invalidateConnection(
    userId: string,
    connectionId: string,
  ): Promise<void>;
  abstract disconnect(userId: string): Promise<void>;
  abstract listRegistrations(
    userId: string,
    connectionId: string,
  ): Promise<GoogleCalendarRegistration[]>;
  abstract saveRegistration(
    userId: string,
    connectionId: string,
    registration: GoogleCalendarRegistration,
  ): Promise<void>;
}
