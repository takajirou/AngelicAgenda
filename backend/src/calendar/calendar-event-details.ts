import { tweetFilterCatalog } from '../tweet-filters/tweet-filter-categories.generated.js';
import type { AnnouncementDate } from '../tweet-filters/announcement-dates.js';

export interface CalendarEventDetails {
  eventName: string | null;
  eventType:
    'media_appearance' | 'live_performance' | 'event' | 'release' | 'other';
  genreLabel: string;
  performers: string[];
  performersSource: 'body' | 'account' | 'unknown';
  summary: string;
  requiresReview: boolean;
}

interface ContentLine {
  text: string;
  offset: number;
  index: number;
}
interface Subject {
  name: string;
  line: ContentLine;
  type: CalendarEventDetails['eventType'];
  explicit: boolean;
  quoted: boolean;
}
const limit = (value: string, length: number) =>
  Array.from(value).slice(0, length).join('');
const roleLabels = {
  deadline: '締切',
  start: '開始',
  period: '期間',
  date: '日程',
  manual: '日程',
};
const typeLabels = {
  media_appearance: '番組への出演・放送',
  live_performance: 'ライブ・公演',
  event: 'イベント',
  release: '発売・配信',
  other: '告知',
};

const categoryTitles = new Map<string, string>(
  tweetFilterCatalog.map((category) => [category.id, category.title]),
);

/** 原文に根拠のある名前を優先し、アカウント名による補完を本文の記載と区別する。 */
export function extractCalendarEventDetails(
  text: string,
  authorDisplayName: string,
  source: Pick<AnnouncementDate, 'text'> & {
    kind: AnnouncementDate['kind'] | 'manual';
  },
) {
  let offset = 0;
  const lines: ContentLine[] = text.split(/\n/u).map((value, index) => {
    const line = {
      text: value.replace(/https?:\/\/[^\s<>「」]+/giu, '').trim(),
      offset,
      index,
    };
    offset += value.length + 1;
    return line;
  });
  const sourceOffset = source.text ? text.indexOf(source.text) : 0;
  const dateLine =
    lines.findLast((line) => line.offset <= sourceOffset) ?? lines[0];
  const distance = (line: ContentLine) => Math.abs(line.index - dateLine.index);
  const nearest = <T extends { line: ContentLine }>(items: T[]) =>
    [...items].sort(
      (a, b) =>
        distance(a.line) - distance(b.line) ||
        (a.line.index > dateLine.index ? 1 : 0) -
          (b.line.index > dateLine.index ? 1 : 0),
    );
  const subjects: Subject[] = [];
  for (const line of lines) {
    if (
      !line.text ||
      /^(?:出演者?|出演アーティスト|ゲスト|会場|開催場所|場所)\s*[:：]/u.test(
        line.text,
      )
    )
      continue;
    const context = `${lines[line.index - 2]?.text ?? ''}\n${lines[line.index - 1]?.text ?? ''}\n${line.text}\n${lines[line.index + 1]?.text ?? ''}`;
    const labeled = line.text.match(
      /^(番組名?|イベント名|公演名|ツアー名|作品名)\s*[:：]\s*(.+)$/u,
    );
    if (labeled) {
      const quoted = quotedNames(labeled[2]);
      const names = quoted.length
        ? quoted.map((item) => item.name)
        : [cleanName(labeled[2])];
      for (const name of names) {
        if (!name) continue;
        subjects.push({
          name,
          line,
          type: labeled[1].startsWith('番組')
            ? 'media_appearance'
            : labeled[1] === '作品名'
              ? 'release'
              : labeled[1] === 'イベント名'
                ? 'event'
                : 'live_performance',
          explicit: true,
          quoted: quoted.length > 0,
        });
      }
      continue;
    }
    for (const match of quotedNames(line.text)) {
      const before = line.text.slice(0, match.index);
      const after = line.text.slice(match.end);
      const type = detectType(context);
      if (
        (/(?:新曲|楽曲|歌唱曲)\s*$/u.test(before) && type !== 'release') ||
        /^(?:を|の)(?:披露|歌唱|演奏)/u.test(after)
      )
        continue;
      if (
        !match.japanese &&
        type === 'other' &&
        !/(?:チケット|先行|申込|申し込|予約)/u.test(context)
      )
        continue;
      subjects.push({
        name: match.name,
        line,
        type,
        explicit: false,
        quoted: true,
      });
    }
    if (
      !/[「『“"]/u.test(line.text) &&
      /(?:TOUR|ツアー|ワンマン|フェスティバル|FESTIVAL)/iu.test(line.text) &&
      !isHeading(line.text)
    ) {
      const name = cleanName(line.text);
      if (name)
        subjects.push({
          name,
          line,
          type: detectType(context),
          explicit: false,
          quoted: false,
        });
    }
  }
  const sorted = nearest(subjects).sort(
    (a, b) =>
      Number(b.quoted) - Number(a.quoted) ||
      distance(a.line) - distance(b.line) ||
      Number(b.explicit) - Number(a.explicit),
  );
  const subject = sorted[0];
  const eventName = subject?.name ?? null;
  const localText = lines
    .slice(
      Math.max(0, (subject?.line.index ?? dateLine.index) - 1),
      (subject?.line.index ?? dateLine.index) + 3,
    )
    .map((line) => line.text)
    .join('\n');
  const eventType = subject?.type ?? detectType(localText);
  const performerFields: Array<{ line: ContentLine; names: string[] }> = [];
  const venues: Array<{ line: ContentLine; value: string }> = [];
  for (const line of lines) {
    const venue = line.text.match(
      /(?:会場|開催場所|場所)\s*[:：]\s*([^。]{1,500})/u,
    );
    if (venue) venues.push({ line, value: venue[1].trim() });
    const labeled = line.text.match(
      /^(?:出演者?|出演アーティスト|ゲスト|アーティスト)\s*[:：]\s*(.+)$/u,
    );
    const sentence = line.text.match(
      /(?:^|[」』]に|[、\s])([^「『」』。！？\n]{1,100}?)が(?:生)?出演(?:します|決定|[！!。]|$)/u,
    );
    const value = labeled?.[1] ?? sentence?.[1];
    if (value) performerFields.push({ line, names: splitPerformers(value) });
  }
  const accountName = cleanAccountName(authorDisplayName);
  let performers = nearest(performerFields)[0]?.names ?? [];
  let performersSource: CalendarEventDetails['performersSource'] =
    performers.length ? 'body' : 'unknown';
  if (
    !performers.length &&
    accountName &&
    (eventType === 'media_appearance' || eventType === 'live_performance') &&
    /(?:出演|ライブ|公演|ツアー|ワンマン|TOUR)/iu.test(localText)
  ) {
    performers = [accountName];
    performersSource = 'account';
  }
  const location = nearest(venues)[0]?.value ?? '';
  const multipleNames = new Set(subjects.map((item) => item.name)).size > 1;
  const unclassifiedQuote = Boolean(subject?.quoted && eventType === 'other');
  const requiresReview =
    !eventName ||
    performersSource === 'account' ||
    multipleNames ||
    unclassifiedQuote;
  const role = roleLabels[source.kind];
  const genreLabel =
    eventType === 'release'
      ? '発売・配信'
      : (categoryTitles.get(eventType) ?? '未分類');
  const fallback =
    lines.find(
      (line) =>
        line.text &&
        !isHeading(line.text) &&
        !/^(?:会場|場所|日時|日程|開催日)\s*[:：]/u.test(line.text) &&
        !/^[\d０-９]/u.test(line.text),
    )?.text ?? `${authorDisplayName}の告知`;
  const title = limit(eventName ?? fallback, 200);
  const summary = [
    eventName
      ? `${eventType === 'media_appearance' ? '番組名' : 'イベント・作品名'}：${eventName}`
      : 'イベント名：本文から特定できませんでした',
    `内容：${typeLabels[eventType]}${source.kind === 'date' || source.kind === 'manual' ? '' : `の${role}`}`,
    performers.length
      ? `出演者：${performers.join('、')}${performersSource === 'account' ? '（アカウント名から推定）' : ''}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  const notes = [
    ...(!eventName
      ? ['番組名・イベント名を特定できませんでした。内容を確認してください']
      : []),
    ...(performersSource === 'account'
      ? ['出演者はアカウント名から推定しています']
      : []),
    ...(multipleNames
      ? ['複数の番組・イベント名があるため、日程との対応を確認してください']
      : []),
    ...(unclassifiedQuote
      ? ['引用部分をイベント名として抽出しています。内容を確認してください']
      : []),
  ];
  return {
    title,
    location,
    notes,
    details: {
      eventName,
      eventType,
      genreLabel,
      performers,
      performersSource,
      summary: limit(summary, 2000),
      requiresReview,
    } satisfies CalendarEventDetails,
  };
}

function quotedNames(text: string) {
  // 開き括弧と閉じ括弧の種類を揃え、引用内に別の括弧がある名前も保持する。
  const pattern =
    /「([^「」\n]{1,120})」|『([^『』\n]{1,120})』|“([^“”\n]{1,120})”|"([^"\n]{1,120})"/gu;
  return [...text.matchAll(pattern)].flatMap((match) => {
    const name = (match[1] ?? match[2] ?? match[3] ?? match[4]).trim();
    return name
      ? [
          {
            name,
            index: match.index,
            end: match.index + match[0].length,
            japanese: Boolean(match[1] ?? match[2]),
          },
        ]
      : [];
  });
}

function cleanName(value: string): string {
  return limit(
    value
      .replace(/^[\s「『“"【]+|[\s」』”"】]+$/gu, '')
      .replace(
        /(?:に出演(?:します|決定)?|開催決定|開催のお知らせ)[！!。]*$/u,
        '',
      )
      .trim(),
    120,
  );
}
function cleanAccountName(value: string): string {
  const name = value
    .replace(
      /【[^】]*(?:公式|STAFF)[^】]*】|\([^)]*(?:公式|OFFICIAL|STAFF)[^)]*\)/giu,
      '',
    )
    .replace(/\s+(?:OFFICIAL|STAFF)(?:\s.*)?$/iu, '')
    .replace(/(?:公式(?:アカウント)?|スタッフ|STAFF)\s*$/iu, '')
    .trim();
  if (
    !name ||
    /^(?:公式|OFFICIAL|STAFF)$/iu.test(name) ||
    /(?:番組|テレビ|ラジオ|放送|イベント|フェス|FESTIVAL|ホール|劇場|実行委員|主催)/iu.test(
      name,
    )
  )
    return '';
  return limit(name, 100);
}
function splitPerformers(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/、|，|,|／|\s+\/\s+/u)
        .map((name) =>
          limit(name.replace(/(?:ほか|他)[！!。]*$/u, '').trim(), 100),
        )
        .filter(Boolean),
    ),
  ].slice(0, 8);
}
function isHeading(value: string): boolean {
  return /^(?:[【[◆◇📺🎤🎸\s]*)(?:お知らせ|告知|最新情報|(?:TV|テレビ|ラジオ|番組|メディア|ライブ|公演|イベント|チケット|出演)(?:出演)?(?:情報|のお知らせ|決定)?)[】\]！!\s]*$/iu.test(
    value,
  );
}
function detectType(value: string): CalendarEventDetails['eventType'] {
  if (/(?:番組|テレビ|ラジオ|TV|放送|オンエア)/iu.test(value))
    return 'media_appearance';
  if (/(?:ライブ|公演|ツアー|ワンマン|TOUR|フェス|FESTIVAL)/iu.test(value))
    return 'live_performance';
  if (/出演/u.test(value)) return 'media_appearance';
  if (/(?:イベント|展示|展覧|トークショー|握手会|サイン会|開催)/u.test(value))
    return 'event';
  if (/(?:発売|配信|販売|予約|グッズ|シングル|アルバム)/u.test(value))
    return 'release';
  return 'other';
}
