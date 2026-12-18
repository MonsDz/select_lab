/**
 * Calendar arithmetic on ISO dates (`YYYY-MM-DD`), with no time of day and no time zone,
 * so daylight saving can never shift a day. Plus the two questions that do need a zone:
 * what day it is there, and how far it is from UTC. No Temporal: Safari on the iPhone
 * still lacks it and its polyfill outweighs a whole field.
 */

/** A calendar date, `YYYY-MM-DD`, from 0001 to 9999. */
export type IsoDate = string;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Date.UTC maps years 0–99 to 1900–1999; setUTCFullYear does not. */
function utc(y: number, m: number, d: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return date;
}

const fromDate = (date: Date): IsoDate =>
  `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

const split = (date: IsoDate) => date.split('-').map(Number) as [number, number, number];

export const daysInMonth = (year: number, month: number) => utc(year, month + 1, 0).getUTCDate();

/** The date, or null when it does not exist (31 February, month 13). */
export function toIsoDate(year: number, month: number, day: number): IsoDate | null {
  return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
    ? `${pad(year, 4)}-${pad(month)}-${pad(day)}`
    : null;
}

export function parseIsoDate(value: unknown): IsoDate | null {
  const m = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  return m ? toIsoDate(+m[1], +m[2], +m[3]) : null;
}

/** An ISO 8601 interval of two dates, `start/end`, with start ≤ end. */
export function parseIsoInterval(value: unknown): [IsoDate, IsoDate] | null {
  const [a, b, extra] = typeof value === 'string' ? value.split('/') : [];
  const start = parseIsoDate(a);
  const end = parseIsoDate(b);
  return start && end && extra === undefined && start <= end ? [start, end] : null;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = split(date);
  return fromDate(utc(y, m, d + days));
}

/** Same day of another month, or that month's last day: 31 January + 1 month is 28 or 29 February. */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = split(date);
  const first = utc(y, m + months, 1);
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth() + 1;
  return fromDate(utc(year, month, Math.min(d, daysInMonth(year, month))));
}

/** 0 is Sunday, as in Date.getDay(). */
export function weekday(date: IsoDate): number {
  const [y, m, d] = split(date);
  return utc(y, m, d).getUTCDay();
}

export const startOfWeek = (date: IsoDate, firstDay: number) => addDays(date, -((weekday(date) - firstDay + 7) % 7));
export const startOfMonth = (date: IsoDate) => `${date.slice(0, 8)}01`;
export const endOfMonth = (date: IsoDate) => {
  const [y, m] = split(date);
  return `${date.slice(0, 8)}${pad(daysInMonth(y, m))}`;
};

/** ISO dates compare as strings. */
export const clampDate = (date: IsoDate, min?: IsoDate | null, max?: IsoDate | null): IsoDate =>
  min && date < min ? min : max && date > max ? max : date;

/** The weeks of the month `date` falls in, each one 7 dates long, with `null` before the 1st and after the last day. */
export function monthGrid(date: IsoDate, firstDay: number): (IsoDate | null)[][] {
  const first = startOfMonth(date);
  const [y, m] = split(first);
  const cells: (IsoDate | null)[] = Array((weekday(first) - firstDay + 7) % 7).fill(null);
  for (let d = 1; d <= daysInMonth(y, m); d++) cells.push(`${first.slice(0, 8)}${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (IsoDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

/** The wall clock of `instant` in `timeZone` (the device's when omitted): [y, m, d, h, min, s]. */
function wallClock(instant: number, timeZone?: string): number[] {
  const key = timeZone ?? '';
  let format = zoneFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    zoneFormats.set(key, format);
  }
  const parts: Record<string, number> = {};
  for (const part of format.formatToParts(instant)) parts[part.type] = Number(part.value);
  return [parts.year, parts.month, parts.day, parts.hour % 24, parts.minute, parts.second];
}

/** Today in `timeZone` (the device's when omitted). An invalid zone throws a RangeError. */
export function todayIn(timeZone?: string, now: number = Date.now()): IsoDate {
  const [y, m, d] = wallClock(now, timeZone);
  return toIsoDate(y, m, d)!;
}

/** Minutes `timeZone` is ahead of UTC at `instant`: −360 in Mexico City, 60 or 120 in Madrid. */
export function zoneOffset(timeZone: string, instant: number = Date.now()): number {
  const [y, m, d, h, min, s] = wallClock(instant, timeZone);
  const wall = utc(y, m, d);
  wall.setUTCHours(h, min, s);
  return Math.round((wall.getTime() - Math.floor(instant / 1000) * 1000) / 60000);
}
