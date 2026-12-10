import { buildCalendarEventCandidates } from './calendar-event-candidates.js';

const reference = new Date('2026-12-09T09:00:00Z');
const candidates = (text: string, receivedAt = reference) =>
  buildCalendarEventCandidates({
    text,
    authorDisplayName: '公式',
    notifiedAt: null,
    receivedAt,
  });

describe('buildCalendarEventCandidates', () => {
  it('extracts a complete timed event, including a time-only end', () => {
    const [event] = candidates(
      'ライブ開催決定\n2026年12月25日 18:00〜20:00\n会場：東京ホール',
    );
    expect(event).toMatchObject({
      title: '日程：ライブ開催決定',
      startAt: '2026-12-25T09:00:00.000Z',
      endAt: '2026-12-25T11:00:00.000Z',
      timeZone: 'Asia/Tokyo',
      location: '東京ホール',
      allDay: false,
      requiresReview: false,
    });
    expect(event.sourceText).toContain('20:00');
  });
  it('keeps the event and application deadline as different candidates', () => {
    const events = candidates(
      '公演は2026年12月25日18:00。申込締切：2026年12月20日23:59まで。',
    );
    expect(events).toHaveLength(2);
    expect(events.map((event) => event.kind)).toEqual(['date', 'deadline']);
    expect(events[0].requiresReview).toBe(true);
    expect(events[0].endAt).toBeNull();
    expect(events[1]).toMatchObject({
      startAt: '2026-12-20T14:59:00.000Z',
      endAt: '2026-12-20T15:00:00.000Z',
      requiresReview: false,
    });
    expect(events[0].id).not.toBe(events[1].id);
  });
  it('uses an exclusive next day for an all-day date or inclusive range', () => {
    expect(candidates('開催日：2026年12月25日')[0]).toMatchObject({
      startAt: '2026-12-24T15:00:00.000Z',
      endAt: '2026-12-25T15:00:00.000Z',
      allDay: true,
      requiresReview: false,
    });
    expect(
      candidates('販売期間：2026年12月25日〜2026年12月27日')[0],
    ).toMatchObject({
      startAt: '2026-12-24T15:00:00.000Z',
      endAt: '2026-12-27T15:00:00.000Z',
      allDay: true,
    });
  });
  it('requires review when completing the year across a year boundary', () => {
    expect(
      candidates('公演は1月3日18:00', new Date('2026-12-30T09:00:00Z'))[0],
    ).toMatchObject({
      startAt: '2027-01-03T09:00:00.000Z',
      endAt: null,
      requiresReview: true,
    });
    expect(candidates('販売は2026年12月31日〜1月2日')[0]).toMatchObject({
      endAt: '2027-01-02T15:00:00.000Z',
      requiresReview: true,
    });
  });
  it.each([
    ['本日23:59まで', '2026-12-09T14:59:00.000Z'],
    ['明日午後8時から受付', '2026-12-10T11:00:00.000Z'],
    ['明後日午前12時から受付', '2026-12-10T15:00:00.000Z'],
  ])('marks relative dates as inferred: %s', (text, expected) => {
    expect(candidates(text)[0]).toMatchObject({
      startAt: expected,
      requiresReview: true,
    });
  });
  it('handles an abbreviated range and full-width notation', () => {
    expect(candidates('受注期間：２０２６年１２月１日〜７日')[0]).toMatchObject(
      {
        startAt: '2026-11-30T15:00:00.000Z',
        endAt: '2026-12-07T15:00:00.000Z',
        allDay: true,
      },
    );
  });
  it('never assumes that an invalid or reverse range is ready to register', () => {
    expect(candidates('2026年12月25日 20:00〜18:00')[0]).toMatchObject({
      endAt: null,
      requiresReview: true,
    });
    expect(candidates('2026年12月25日〜2026年12月24日')[0]).toMatchObject({
      endAt: null,
      requiresReview: true,
    });
    expect(candidates('2026年12月25日 20:00〜25:00')[0]).toMatchObject({
      endAt: null,
      requiresReview: true,
    });
  });
  it.each([
    '日程は後日発表します',
    '詳細 https://example.com/2026/12/25',
    '開催日：2026年2月30日',
  ])('keeps an unconfirmed manual candidate: %s', (text) => {
    expect(candidates(text)[0]).toMatchObject({
      id: 'manual',
      startAt: null,
      endAt: null,
      requiresReview: true,
    });
  });
  it('keeps stable IDs and uses notification time for relative expressions', () => {
    const text = '締切は明日23:59まで';
    const tweet = {
      text,
      authorDisplayName: '公式',
      notifiedAt: new Date('2026-12-01T10:00:00Z'),
      receivedAt: reference,
    };
    expect(buildCalendarEventCandidates(tweet)[0].startAt).toBe(
      '2026-12-02T14:59:00.000Z',
    );
    expect(candidates(text)[0].id).toBe(candidates(text)[0].id);
  });
});
