import { buildCalendarEventCandidates } from './calendar-event-candidates.js';
const candidates = (text: string, authorDisplayName = 'Novelbright OFFICIAL') =>
  buildCalendarEventCandidates({
    text,
    authorDisplayName,
    notifiedAt: null,
    receivedAt: new Date('2026-12-10T00:00:00Z'),
  });

describe('concrete calendar event details', () => {
  it('shows a program name and explicitly listed performers instead of a generic heading', () => {
    const [event] = candidates(
      '【TV出演情報】\n番組名：音楽の時間\n2026年12月25日19:00〜21:00\n出演：Novelbright、なとり\n会場：東京スタジオ',
    );
    expect(event.title).toBe('音楽の時間');
    expect(event.details).toMatchObject({
      eventName: '音楽の時間',
      eventType: 'media_appearance',
      genreLabel: '番組出演情報',
      performers: ['Novelbright', 'なとり'],
      performersSource: 'body',
      requiresReview: false,
    });
    expect(event.location).toBe('東京スタジオ');
    expect(event.details.summary).toContain('番組名：音楽の時間');
    expect(event.details.summary).toContain('出演者：Novelbright、なとり');
    expect(event.requiresReview).toBe(false);
  });

  it.each(['「星の旅」', '『星の旅』'])(
    'uses the quoted event name without requiring event keywords: %s',
    (name) => {
      const [event] = candidates(`${name}\n2026年12月25日18:00〜20:00`);
      expect(event.title).toBe('星の旅');
      expect(event.details.eventName).toBe('星の旅');
      expect(event.requiresReview).toBe(true);
    },
  );

  it('prefers a quoted name over an unquoted heading or label', () => {
    const [event] = candidates(
      'イベント名：冬の公演\n『星の旅』\n2026年12月25日18:00〜20:00',
    );
    expect(event.title).toBe('星の旅');
    expect(event.details.eventName).toBe('星の旅');
  });

  it('uses only the name inside a labeled quotation', () => {
    const [event] = candidates(
      'イベント名：『星の旅』開催決定！\n2026年12月25日18:00〜20:00',
    );
    expect(event.title).toBe('星の旅');
    expect(event.details.eventName).toBe('星の旅');
  });

  it('requests review when an explicit field lists multiple quoted events', () => {
    const [event] = candidates(
      'イベント名：『星の旅』『月の旅』\n2026年12月25日',
    );
    expect(event.details.eventName).toBe('星の旅');
    expect(event.details.requiresReview).toBe(true);
    expect(event.notes).toContain(
      '複数の番組・イベント名があるため、日程との対応を確認してください',
    );
  });

  it('preserves nested quotation marks and accepts one-character names', () => {
    expect(
      candidates('「TOUR『星の旅』」\n2026年12月25日')[0].details.eventName,
    ).toBe('TOUR『星の旅』');
    expect(candidates('『宴』\n2026年12月25日')[0].details.eventName).toBe(
      '宴',
    );
  });

  it('does not combine mismatched quotation marks into a name', () => {
    expect(
      candidates('「星の旅』\n2026年12月25日')[0].details.eventName,
    ).toBeNull();
  });

  it.each([
    ['ライブ「星の旅」', 'ライブ・公演情報'],
    ['イベント名：星の旅', 'イベント情報'],
    ['新作アルバム『星の旅』発売', '発売・配信'],
    ['『星の旅』', '未分類'],
  ])('exposes the classified genre for %s', (text, genre) => {
    expect(candidates(`${text}\n2026年12月25日`)[0].details.genreLabel).toBe(
      genre,
    );
  });

  it('marks a performer completed from an account name as inferred', () => {
    const [event] = candidates(
      '【TV出演情報】\n2026年12月25日19:00〜21:00\n「音楽の時間」に出演します！',
      'なとりSTAFF',
    );
    expect(event.title).toBe('音楽の時間');
    expect(event.details).toMatchObject({
      performers: ['なとり'],
      performersSource: 'account',
      eventName: '音楽の時間',
    });
    expect(event.requiresReview).toBe(true);
    expect(event.details.summary).toContain('アカウント名から推定');
  });

  it('uses performers in the body before the program account name', () => {
    const [event] = candidates(
      '番組名：音楽の時間\n2026年12月25日19:00〜21:00\nNovelbrightが出演します！',
      '音楽の時間【公式】',
    );
    expect(event.details.performers).toEqual(['Novelbright']);
    expect(event.details.performersSource).toBe('body');
    expect(event.title).toBe('音楽の時間');
  });

  it('does not invent a performer from the name of a broadcaster', () => {
    const [event] = candidates(
      '番組名：音楽の時間\n2026年12月25日19:00〜21:00 放送',
      '音楽テレビ【公式】',
    );
    expect(event.details.performers).toEqual([]);
    expect(event.details.performersSource).toBe('unknown');
  });

  it('keeps the actual concert and application deadline distinguishable', () => {
    const events = candidates(
      '【ライブ情報】\nNovelbright ARENA TOUR「星の旅」\n公演：2027年1月10日18:00〜20:00\n会場：東京ホール\n先行申込締切：2026年12月25日23:59まで',
    );
    expect(events).toHaveLength(2);
    expect(events[0].title).toBe('星の旅');
    expect(events[1].title).toBe('星の旅');
    expect(events[1].details.summary).toContain('ライブ・公演の締切');
    expect(events.every((event) => event.location === '東京ホール')).toBe(true);
  });

  it('associates separate program names with their nearby dates and requests review', () => {
    const events = candidates(
      '番組名：朝の音楽\n2026年12月25日9:00〜10:00\n出演：Novelbright\n\n番組名：夜の音楽\n2026年12月26日21:00〜22:00\n出演：なとり',
    );
    expect(events.map((event) => event.details.eventName)).toEqual([
      '朝の音楽',
      '夜の音楽',
    ]);
    expect(events.map((event) => event.details.performers)).toEqual([
      ['Novelbright'],
      ['なとり'],
    ]);
    expect(events.every((event) => event.requiresReview)).toBe(true);
  });

  it('does not mistake the song to be performed for the program title', () => {
    const [event] = candidates(
      'テレビ番組「音楽の時間」に出演し、新曲「星の歌」を披露します\n2026年12月25日19:00〜21:00\n出演：Novelbright',
    );
    expect(event.details.eventName).toBe('音楽の時間');
    expect(event.details.requiresReview).toBe(false);
  });

  it('leaves unclear details for manual review without making up an event', () => {
    const [event] = candidates(
      '【お知らせ】\n2026年12月25日 詳細は後日\nhttps://example.com/event-name',
      'イベント運営事務局',
    );
    expect(event.details.eventName).toBeNull();
    expect(event.details.performers).toEqual([]);
    expect(event.requiresReview).toBe(true);
    expect(event.title).not.toBe('日程：【お知らせ】');
  });

  it('keeps candidate IDs stable when improving the interpretation of content', () => {
    const first = candidates(
      '番組名：音楽の時間\n2026年12月25日19:00〜21:00',
    )[0];
    const corrected = candidates(
      '番組名：音楽の時間スペシャル\n2026年12月25日19:00〜21:00',
    )[0];
    expect(first.id).toBe(corrected.id);
  });
});
