export interface GoogleCredentials {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}
export interface GoogleCalendarConnection {
  userId: string;
  connectionId: string;
  encryptedCredentials: string;
}
export interface GoogleCalendarFlow {
  id: string;
  userId: string;
  stateHash: string;
  encryptedVerifier: string;
  expiresAt: Date;
}
export interface GoogleCalendarRegistration {
  tweetId: string;
  candidateId: string;
  eventId: string;
  htmlUrl: string;
}
export interface CalendarEventInput {
  candidateId: string;
  reviewed?: boolean;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  timeZone: string;
  location?: string;
  details?: string;
}
