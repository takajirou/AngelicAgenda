import { createHash } from 'node:crypto';
import {
  extractAnnouncementDates,
  type AnnouncementDate,
} from '../tweet-filters/announcement-dates.js';
import type { TweetContent } from '../tweets/tweet-content.model.js';

export interface CalendarEventCandidate {
  id: string;
  kind: AnnouncementDate['kind'] | 'manual';
  title: string;
  sourceText: string;
  startAt: string | null;
  endAt: string | null;
  allDay: boolean;
  timeZone: string;
  location: string;
  requiresReview: boolean;
  notes: string[];
}

const japanOffset = 9 * 60 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;
const clock = /(?:(午前|午後))?(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分|半)?)/u;
const labels = {
  deadline: '締切',
  start: '開始',
  period: '期間',
  date: '日程',
  manual: '日程',
};

interface ParsedPoint {
  instant: number;
  year: number;
  month: number;
  hasTime: boolean;
  inferredYear: boolean;
}

/** 元の告知と日付表記を残し、補完を要する予定をワンタップ登録の対象から分ける。 */
export function buildCalendarEventCandidates(
  tweet: Pick<
    TweetContent,
    'text' | 'authorDisplayName' | 'notifiedAt' | 'receivedAt'
  >,
): CalendarEventCandidate[] {
  const reference = tweet.notifiedAt ?? tweet.receivedAt;
  const dates = extractAnnouncementDates(tweet.text);
  const title = Array.from(
    tweet.text
      .replace(/https?:\/\/[^\s<>「」]+/giu, '')
      .split(/\n/u)
      .map((line) => line.trim())
      .find(Boolean) ?? `${tweet.authorDisplayName}の告知`,
  )
    .slice(0, 100)
    .join('');
  const location =
    tweet.text
      .match(/(?:会場|開催場所|場所)\s*[:：]\s*([^\n。]{1,500})/u)?.[1]
      ?.trim() ?? '';
  const sourceDates: Array<{
    text: string;
    kind: AnnouncementDate['kind'] | 'manual';
  }> = dates.length ? dates : [{ text: '', kind: 'manual' }];
  return sourceDates.map((source) => {
    let sourceText = source.text;
    const normalized = sourceText.normalize('NFKC');
    const firstEnd = tweet.text.indexOf(sourceText) + sourceText.length;
    const trailingTime =
      sourceText &&
      tweet.text
        .slice(firstEnd)
        .normalize('NFKC')
        .match(
          /^\s*(?:[〜～~–—−-]|から)\s*((?:(?:午前|午後))?\d{1,2}(?::\d{2}|時(?:\d{1,2}分|半)?))/u,
        );
    if (trailingTime && clock.test(normalized)) sourceText += trailingTime[0];
    const parts = sourceText
      .normalize('NFKC')
      .split(/\s*(?:[〜～~–—−]|から|(?<=\d)-(?=\d{1,2}(?:月|\/)))\s*/u);
    const notes: string[] = [];
    const start = parsePoint(parts[0] ?? '', reference);
    const end =
      parts.length === 2 && start
        ? parsePoint(parts[1], reference, start)
        : undefined;
    let startAt: string | null = start
      ? new Date(start.instant).toISOString()
      : null;
    let endAt: string | null = null;
    const allDay = Boolean(start && !start.hasTime && (!end || !end.hasTime));
    let requiresReview = !start || source.kind === 'manual';
    if (start?.inferredYear || end?.inferredYear) {
      notes.push('年・日付は通知日時を基準に補完しています');
      requiresReview = true;
    }
    if (start) {
      if (end) {
        const finalEnd = end.instant + (allDay ? day : 0);
        if (finalEnd > start.instant) endAt = new Date(finalEnd).toISOString();
        else {
          notes.push('終了日時を確認してください');
          requiresReview = true;
        }
        if (start.hasTime !== end.hasTime) {
          notes.push('開始または終了の時刻が未記載です');
          requiresReview = true;
        }
      } else if (allDay) {
        endAt = new Date(start.instant + day).toISOString();
        notes.push('時刻が未記載のため終日の予定にします');
      } else if (source.kind === 'deadline') {
        endAt = new Date(start.instant + 60_000).toISOString();
        notes.push('締切時刻に1分の予定として登録します');
      } else {
        notes.push('終了時刻を入力してください');
        requiresReview = true;
      }
    } else {
      startAt = null;
      notes.push('投稿から日時を確定できませんでした');
    }
    if (parts.length > 1 && !end) {
      endAt = null;
      requiresReview = true;
      notes.push('終了日時を読み取れませんでした');
    }
    return {
      id:
        source.kind === 'manual'
          ? 'manual'
          : createHash('sha256')
              .update(`${source.kind}\n${sourceText}`)
              .digest('hex'),
      kind: source.kind,
      title: `${labels[source.kind]}：${title}`,
      sourceText,
      startAt,
      endAt,
      allDay,
      timeZone: 'Asia/Tokyo',
      location,
      requiresReview,
      notes: [...notes, '日本時間として登録します'],
    };
  });
}

function parsePoint(
  text: string,
  reference: Date,
  start?: ParsedPoint,
): ParsedPoint | undefined {
  const relative = text.match(/^(本日|今日|明日|明後日)/u);
  const japanese = text.match(/^(?:(\d{4})年\s*)?(\d{1,2})月\s*(\d{1,2})日/u);
  const numeric = text.match(/^(?:(\d{4})[/.-])?(\d{1,2})[/.-](\d{1,2})/u);
  const abbreviated = text.match(/^(\d{1,2})日/u);
  const time = text.match(clock);
  const referenceDay = new Date(reference.getTime() + japanOffset);
  let year: number;
  let month: number;
  let date: number;
  let inferredYear = false;
  if (relative) {
    const offset =
      relative[1] === '明後日' ? 2 : relative[1] === '明日' ? 1 : 0;
    const local = new Date(
      Date.UTC(
        referenceDay.getUTCFullYear(),
        referenceDay.getUTCMonth(),
        referenceDay.getUTCDate() + offset,
      ),
    );
    year = local.getUTCFullYear();
    month = local.getUTCMonth() + 1;
    date = local.getUTCDate();
    inferredYear = true;
  } else if (japanese || numeric) {
    const match = (japanese ?? numeric)!;
    month = Number(match[2]);
    date = Number(match[3]);
    if (match[1]) year = Number(match[1]);
    else if (start) {
      year = start.year + (month < start.month ? 1 : 0);
      inferredYear = true;
    } else {
      const referenceYear = referenceDay.getUTCFullYear();
      year = [referenceYear - 1, referenceYear, referenceYear + 1].sort(
        (a, b) =>
          Math.abs(Date.UTC(a, month - 1, date) - referenceDay.getTime()) -
          Math.abs(Date.UTC(b, month - 1, date) - referenceDay.getTime()),
      )[0];
      inferredYear = true;
    }
  } else if (start && (abbreviated || time)) {
    year = start.year;
    month = start.month;
    date = abbreviated
      ? Number(abbreviated[1])
      : new Date(start.instant + japanOffset).getUTCDate();
    inferredYear = start.inferredYear;
  } else return undefined;
  let hour = time ? Number(time[2]) : 0;
  const minute = time
    ? Number(time[3] ?? time[4] ?? (time[0].endsWith('半') ? 30 : 0))
    : 0;
  if (time?.[1]) {
    if (hour < 1 || hour > 12) return undefined;
    hour = (hour % 12) + (time[1] === '午後' ? 12 : 0);
  }
  if (
    month < 1 ||
    month > 12 ||
    date < 1 ||
    date > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
    hour > 24 ||
    minute > 59 ||
    (hour === 24 && minute !== 0)
  )
    return undefined;
  const instant = Date.UTC(year, month - 1, date, hour, minute) - japanOffset;
  return { instant, year, month, hasTime: Boolean(time), inferredYear };
}
