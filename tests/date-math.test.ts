import assert from 'node:assert';
import {
  addDays,
  addMonths,
  clampDate,
  daysInMonth,
  endOfMonth,
  monthGrid,
  parseIsoDate,
  parseIsoInterval,
  startOfMonth,
  startOfWeek,
  toIsoDate,
  todayIn,
  weekday,
  zoneOffset,
} from '../src/core/date-math.ts';

let passed = 0;
const ok = (cond: boolean, msg: string) => {
  assert.ok(cond, msg);
  console.log('  ✓ ' + msg);
  passed++;
};
const eq = (actual: unknown, expected: unknown, msg: string) => {
  assert.deepStrictEqual(actual, expected, msg);
  console.log('  ✓ ' + msg);
  passed++;
};

// Dates that exist, and dates that do not
eq(toIsoDate(2026, 2, 28), '2026-02-28', '28 February 2026 exists');
eq(toIsoDate(2026, 2, 29), null, '29 February 2026 does not');
eq(toIsoDate(2024, 2, 29), '2024-02-29', '2024 is a leap year');
eq(toIsoDate(1900, 2, 29), null, '1900 is not: divisible by 100');
eq(toIsoDate(2000, 2, 29), '2000-02-29', '2000 is: divisible by 400');
eq(toIsoDate(2026, 2, 31), null, '31 February does not exist');
eq([toIsoDate(2026, 13, 1), toIsoDate(2026, 0, 1), toIsoDate(2026, 4, 0)], [null, null, null], 'month 13, month 0 and day 0 do not exist');
eq([toIsoDate(1, 1, 1), toIsoDate(9999, 12, 31), toIsoDate(0, 1, 1), toIsoDate(10000, 1, 1)], ['0001-01-01', '9999-12-31', null, null], 'years 1 to 9999, padded to four digits');
eq(toIsoDate(99, 1, 31), '0099-01-31', 'years below 100 are not taken as 19xx');
eq([daysInMonth(2026, 4), daysInMonth(2024, 2), daysInMonth(2026, 12)], [30, 29, 31], 'days in a month');

// Parsing ISO values
eq(parseIsoDate('2026-03-15'), '2026-03-15', 'an ISO date parses');
eq(
  ['2026-3-15', '2026-02-30', ' 2026-03-15', '2026-03-15T00:00', '15/03/2026', 20260315, undefined, null].map(parseIsoDate),
  [null, null, null, null, null, null, null, null],
  'anything else is not a date'
);
eq(parseIsoInterval('2026-03-01/2026-03-31'), ['2026-03-01', '2026-03-31'], 'an ISO interval of two dates parses');
eq(parseIsoInterval('2026-03-01/2026-03-01'), ['2026-03-01', '2026-03-01'], 'a range of one day is a range');
eq(
  ['2026-03-31/2026-03-01', '2026-03-01', '2026-03-01/', '2026-03-01/2026-03-31/2026-04-01', '2026-02-30/2026-03-01', 7].map(parseIsoInterval),
  [null, null, null, null, null, null],
  'a reversed, incomplete, longer or impossible interval is not one'
);

// Arithmetic, with no time of day: daylight saving never moves a day
eq(addDays('2026-12-31', 1), '2027-01-01', 'a day after the end of a year');
eq(addDays('2026-03-01', -1), '2026-02-28', 'a day before 1 March');
eq(addDays('2024-03-01', -1), '2024-02-29', 'a day before 1 March in a leap year');
eq(addDays('2026-03-08', 1), '2026-03-09', 'the day daylight time starts in the US is a normal day');
eq(addDays('2026-03-18', -29), '2026-02-17', 'the last 30 days start 29 days back');
eq(addMonths('2026-01-31', 1), '2026-02-28', '31 January plus a month is 28 February');
eq(addMonths('2024-01-31', 1), '2024-02-29', 'or 29 February in a leap year');
eq(addMonths('2026-03-31', -1), '2026-02-28', '31 March minus a month is 28 February');
eq(addMonths('2026-05-31', 1), '2026-06-30', '31 May plus a month is 30 June');
eq([addMonths('2026-12-15', 1), addMonths('2026-01-15', -1)], ['2027-01-15', '2025-12-15'], 'months cross years both ways');
eq([addMonths('2024-02-29', 12), addMonths('2024-02-29', 48)], ['2025-02-28', '2028-02-29'], '29 February plus a year is 28 February, plus four years is the 29th');
eq(addMonths('0099-12-31', 1), '0100-01-31', 'years below 100 do not jump to 19xx');
eq([weekday('2026-03-01'), weekday('2026-03-18'), weekday('2000-01-01')], [0, 3, 6], 'week days count from Sunday, as Date.getDay()');
eq([startOfWeek('2026-03-18', 0), startOfWeek('2026-03-18', 1), startOfWeek('2026-03-15', 1), startOfWeek('2026-03-16', 1), startOfWeek('2026-03-18', 6)], ['2026-03-15', '2026-03-16', '2026-03-09', '2026-03-16', '2026-03-14'], 'a week starts on Sunday, Monday or Saturday');
eq([startOfMonth('2026-03-18'), endOfMonth('2026-02-10'), endOfMonth('2024-02-10'), endOfMonth('2026-04-10')], ['2026-03-01', '2026-02-28', '2024-02-29', '2026-04-30'], 'first and last day of a month');
eq([clampDate('2026-03-01', '2026-03-05', '2026-04-20'), clampDate('2026-05-01', '2026-03-05', '2026-04-20'), clampDate('2026-03-10', '2026-03-05', '2026-04-20'), clampDate('2026-03-10', null, null)], ['2026-03-05', '2026-04-20', '2026-03-10', '2026-03-10'], 'clamping to min and max');

// The month grid
let grid = monthGrid('2026-02-10', 0);
ok(grid.length === 4 && grid[0][0] === '2026-02-01' && grid[3][6] === '2026-02-28', 'February 2026 from Sunday fills exactly four weeks');
grid = monthGrid('2026-02-10', 1);
ok(grid.length === 5 && grid[0].slice(0, 6).every((d) => d === null) && grid[0][6] === '2026-02-01', 'from Monday it starts with six empty days');
ok(grid[4].join() === '2026-02-23,2026-02-24,2026-02-25,2026-02-26,2026-02-27,2026-02-28,', 'and ends with one');
grid = monthGrid('2026-08-15', 0);
ok(grid.length === 6 && grid.every((week) => week.length === 7), 'August 2026 from Sunday needs six weeks of seven days');
ok(grid.flat().filter(Boolean).length === 31 && grid.flat().filter(Boolean).every((d, i) => d === `2026-08-${String(i + 1).padStart(2, '0')}`), 'with every day once, in order');

// Today in a time zone, near midnight and around daylight saving
const at = Date.UTC(2026, 2, 8, 6, 30); // 8 March 2026, 06:30 UTC
eq([todayIn('America/Mexico_City', at), todayIn('America/Ciudad_Juarez', at), todayIn('Europe/Madrid', at)], ['2026-03-08', '2026-03-07', '2026-03-08'], 'at 06:30 UTC it is already the 8th in Mexico City and Madrid, still the 7th in Ciudad Juárez');
eq(todayIn('America/Ciudad_Juarez', Date.UTC(2026, 10, 1, 6, 30)), '2026-11-01', 'the night daylight time ends, Ciudad Juárez is still on it');
eq([todayIn('America/Tijuana', Date.UTC(2026, 0, 1, 7, 59)), todayIn('America/Tijuana', Date.UTC(2026, 0, 1, 8, 0))], ['2025-12-31', '2026-01-01'], 'the year changes in Tijuana at 08:00 UTC');
eq(todayIn('Europe/Madrid', Date.UTC(2026, 11, 31, 23, 0)), '2027-01-01', 'and in Madrid an hour before UTC');
eq(todayIn(undefined, at), todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone, at), 'without a zone it is the device’s');
assert.throws(() => todayIn('Not/A_Zone', at), RangeError);
ok(true, 'an unknown zone throws a RangeError, which the field catches');

// Offsets from UTC, in minutes
eq([zoneOffset('America/Mexico_City', Date.UTC(2026, 0, 15)), zoneOffset('America/Mexico_City', Date.UTC(2026, 6, 15))], [-360, -360], 'central Mexico has no daylight time since 2022');
eq(
  [Date.UTC(2026, 2, 8, 8, 59, 59), Date.UTC(2026, 2, 8, 9), Date.UTC(2026, 10, 1, 7, 59, 59), Date.UTC(2026, 10, 1, 8)].map((t) => zoneOffset('America/Ciudad_Juarez', t)),
  [-420, -360, -360, -420],
  'Ciudad Juárez changes with the US: −7 h, −6 h from 8 March at 09:00 UTC, −7 h again from 1 November at 08:00 UTC'
);
eq(
  [Date.UTC(2026, 2, 29, 0, 59, 59), Date.UTC(2026, 2, 29, 1), Date.UTC(2026, 9, 25, 0, 59, 59), Date.UTC(2026, 9, 25, 1)].map((t) => zoneOffset('Europe/Madrid', t)),
  [60, 120, 120, 60],
  'Madrid changes on the last Sundays of March and October at 01:00 UTC'
);
eq([zoneOffset('Asia/Kolkata', at), zoneOffset('Asia/Kathmandu', at), zoneOffset('UTC', at)], [330, 345, 0], 'half and quarter hours, and UTC');
eq(zoneOffset('Europe/Madrid', Date.UTC(2026, 2, 29, 1, 0, 0, 500)), 120, 'milliseconds do not shift the offset');

console.log(`\nAll ${passed} date assertions passed.`);
