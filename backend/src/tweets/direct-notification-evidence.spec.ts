import { isDirectTweetNotification } from './direct-notification-evidence.js';
import { notificationSourceFixtures } from '../../test/notification-source.fixtures.js';

describe('isDirectTweetNotification', () => {
  it.each(notificationSourceFixtures)('$name', (fixture) => {
    expect(isDirectTweetNotification(fixture.payload, '123')).toBe(
      fixture.direct,
    );
  });
});
