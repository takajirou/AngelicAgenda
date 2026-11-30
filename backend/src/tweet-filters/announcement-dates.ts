export interface AnnouncementDate {
  text: string;
  kind: 'deadline' | 'start' | 'period' | 'date';
}

interface DateMention {
  start: number;
  end: number;
  month?: number;
  year?: number;
}

const calendarDate = String.raw`(?:(?:[12]\d{3}年\s*)?\d{1,2}月\s*\d{1,2}日|(?:[12]\d{3}[/.-])?\d{1,2}[/.-]\d{1,2})`;
const weekday = String.raw`(?:[ \t]*\((?:[月火水木金土日祝]|Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:[・/]祝)?\))?`;
const time = String.raw`(?:[ \t]*(?:午前|午後)?\d{1,2}(?::\d{2}|時(?:\d{1,2}分|半)?))?`;
const datePattern = String.raw`(?<![A-Za-z0-9_/.])(?:${calendarDate}|本日|今日|明日|明後日|\d{1,2}日)${weekday}${time}(?![\d/.:])`;
const rangeConnector = /^\s*(?:[〜～~–—−-]|から)\s*$/u;

/** 本文の表記を保持し、年・タイムゾーンが不明な日付を確定日時へ変換しない。 */
export function extractAnnouncementDates(text: string): AnnouncementDate[] {
  // 位置を変えずに全角数字などを正規化し、URL内の日付は本文の日程から除く。
  const searchable = text
    .replace(/[０-９／．：（）－]/gu, (character) =>
      character.normalize('NFKC'),
    )
    .replace(/https?:\/\/[^\s<>「」]+/giu, (url) => ' '.repeat(url.length));
  const mentions: DateMention[] = [];
  const pattern = new RegExp(datePattern, 'giu');

  for (const match of searchable.matchAll(pattern)) {
    const start = match.index;
    const value = match[0];
    const previous = mentions.at(-1);
    const connected =
      previous !== undefined &&
      rangeConnector.test(searchable.slice(previous.end, start));
    const datePart = value.match(new RegExp(`^${calendarDate}`, 'u'))?.[0];
    let month: number | undefined;
    let year: number | undefined;

    if (datePart) {
      const numbers = datePart.match(/\d+/gu)!.map(Number);
      const hasYear = numbers.length === 3;
      year = hasYear ? numbers[0] : undefined;
      month = numbers[hasYear ? 1 : 0];
      const day = numbers[hasYear ? 2 : 1];
      if (!isValidCalendarDate(year, month, day)) continue;
    } else if (/^\d/u.test(value)) {
      // 「12月1日〜7日」の省略表記だけを許可し、「3日間」などの数量を除く。
      if (!connected || previous.month === undefined) continue;
      if (
        /^(?:間|目|以内|以上|以下|後|前)/u.test(
          searchable.slice(start + value.length),
        )
      )
        continue;
      month = previous.month;
      year = previous.year;
      if (!isValidCalendarDate(year, month, Number(value.match(/^\d+/u)![0])))
        continue;
    }

    const clock = value.match(
      /(?:(午前|午後))?(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分|半)?)/u,
    );
    if (clock) {
      const hour = Number(clock[2]);
      const minute = Number(
        clock[3] ?? clock[4] ?? (clock[0].endsWith('半') ? 30 : 0),
      );
      if (
        hour > (clock[1] ? 12 : 24) ||
        minute > 59 ||
        (hour === 24 && minute !== 0)
      )
        continue;
    }

    mentions.push({ start, end: start + value.length, month, year });
  }

  const dates: AnnouncementDate[] = [];
  for (let index = 0; index < mentions.length; index += 1) {
    const mention = mentions[index];
    const next = mentions[index + 1];
    if (
      next &&
      rangeConnector.test(searchable.slice(mention.end, next.start))
    ) {
      dates.push({ text: text.slice(mention.start, next.end), kind: 'period' });
      index += 1;
      continue;
    }

    const before =
      searchable
        .slice(
          Math.max(mentions[index - 1]?.end ?? 0, mention.start - 24),
          mention.start,
        )
        .split(/[。!?！？;；]/u)
        .at(-1) ?? '';
    const after = searchable
      .slice(
        mention.end,
        Math.min(next?.start ?? searchable.length, mention.end + 24),
      )
      .split(/[。\n!?！？;；]/u)[0];
    const kind = detectKind(before, after);
    dates.push({ text: text.slice(mention.start, mention.end), kind });
  }

  return dates.filter(
    (date, index) =>
      dates.findIndex(
        (other) => other.text === date.text && other.kind === date.kind,
      ) === index,
  );
}

function isValidCalendarDate(
  year: number | undefined,
  month: number,
  day: number,
): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  // 年が省略された2/29は、閏年の可能性を残して抽出する。
  const daysInMonth = new Date(Date.UTC(year ?? 2000, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

function detectKind(before: string, after: string): AnnouncementDate['kind'] {
  const labelSuffix = String.raw`(?:日(?:時)?|は|が|[:\s【】「」()]){0,6}$`;
  const deadline = String.raw`(?:締(?:め)?切(?:り)?|〆切|申込期限|応募期限|受付終了|販売終了|予約終了|受注終了|期限)`;
  const start = String.raw`(?:受付開始|販売開始|発売開始|予約開始|受注開始|一般発売|開始)`;
  if (
    new RegExp(`${deadline}${labelSuffix}`, 'u').test(before) ||
    /^\s*(?:まで|締(?:め)?切(?:り)?|〆切|必着|消印有効|(?:に|で)?受付終了)/u.test(
      after,
    )
  ) {
    return 'deadline';
  }
  if (
    new RegExp(`${start}${labelSuffix}`, 'u').test(before) ||
    /^\s*(?:から|より|(?:に)?(?:受付|販売|予約|受注|発売)?開始|発売)/u.test(
      after,
    )
  ) {
    return 'start';
  }
  return 'date';
}
