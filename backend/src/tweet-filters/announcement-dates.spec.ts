import { extractAnnouncementDates } from './announcement-dates.js';

describe('extractAnnouncementDates', () => {
  it.each([
    ['先行抽選は11月1日までです。', [{ text: '11月1日', kind: 'deadline' }]],
    [
      'グッズ予約締切：２０２６年１２月７日（日）２３：５９',
      [{ text: '２０２６年１２月７日（日）２３：５９', kind: 'deadline' }],
    ],
    [
      '受付開始：2026/12/1(火) 10:00',
      [{ text: '2026/12/1(火) 10:00', kind: 'start' }],
    ],
    ['グッズは2026-12-01より販売', [{ text: '2026-12-01', kind: 'start' }]],
    [
      '公演日：12.25(金) 18時30分',
      [{ text: '12.25(金) 18時30分', kind: 'date' }],
    ],
    ['予約は本日23:59まで', [{ text: '本日23:59', kind: 'deadline' }]],
    ['明日 午後8時から一般発売', [{ text: '明日 午後8時', kind: 'start' }]],
    [
      '受付期間：12月1日(火) 10:00〜12月7日(月) 23:59まで',
      [{ text: '12月1日(火) 10:00〜12月7日(月) 23:59', kind: 'period' }],
    ],
    ['受注期間：12/1から12/7まで', [{ text: '12/1から12/7', kind: 'period' }]],
    ['受注期間：12月1日〜7日まで', [{ text: '12月1日〜7日', kind: 'period' }]],
    ['受注期間：12/1-12/7', [{ text: '12/1-12/7', kind: 'period' }]],
    ['予約終了：2/29', [{ text: '2/29', kind: 'deadline' }]],
    ['予約は12/7 24:00まで', [{ text: '12/7 24:00', kind: 'deadline' }]],
  ])('extracts source date expressions: %s', (text, expected) => {
    expect(extractAnnouncementDates(text)).toEqual(expected);
  });

  it('keeps event dates separate from application deadlines', () => {
    expect(
      extractAnnouncementDates('公演は12/25。チケット申込締切：12/7 23:59。'),
    ).toEqual([
      { text: '12/25', kind: 'date' },
      { text: '12/7 23:59', kind: 'deadline' },
    ]);
  });

  it('supports labels on a separate line and multiple start/end dates', () => {
    expect(
      extractAnnouncementDates(
        '受付開始\n12月1日 10時\n受付終了\n12月7日 23時59分',
      ),
    ).toEqual([
      { text: '12月1日 10時', kind: 'start' },
      { text: '12月7日 23時59分', kind: 'deadline' },
    ]);
  });

  it('deduplicates repeated date expressions', () => {
    expect(extractAnnouncementDates('12/7まで！予約締切：12/7')).toEqual([
      { text: '12/7', kind: 'deadline' },
    ]);
  });

  it('does not treat a duration as an abbreviated end date', () => {
    expect(extractAnnouncementDates('グッズは12/1から7日間販売します')).toEqual(
      [{ text: '12/1', kind: 'start' }],
    );
  });

  it.each([
    'グッズの予約受付中',
    'グッズ3点セットを3日間販売します',
    '購入先 https://example.com/2026/12/01',
    '予約受付はこちら https://example.com/?date=12/1',
    'グッズver1.2を販売します',
    '先行受付 13月1日まで',
    '先行受付 2月30日まで',
    '先行受付 2026/2/29まで',
    '先行受付 2026-13-01まで',
    '先行受付 12/32まで',
    '先行受付 12/7 25:00まで',
    '先行受付 12/7 24:30まで',
    '先行受付 12/7 23:60まで',
  ])('rejects non-dates or invalid dates: %s', (text) => {
    expect(extractAnnouncementDates(text)).toEqual([]);
  });
});
