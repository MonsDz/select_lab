import assert from 'node:assert';
import { datePattern, firstDayForRegion, firstDayOfWeek, hourCycle, numberSymbols, resolveLocale } from '../src/core/locale-controller.ts';

let passed = 0;
const eq = (actual: unknown, expected: unknown, msg: string) => {
  assert.deepStrictEqual(actual, expected, msg);
  console.log('  ✓ ' + msg);
  passed++;
};

// Which locale a field formats with: its own, never the runtime's default
eq([resolveLocale('es-mx'), resolveLocale('EN-us'), resolveLocale('es')], ['es-MX', 'en-US', 'es'], 'a tag is canonicalized');
eq([resolveLocale(''), resolveLocale(null), resolveLocale(undefined)], ['en-US', 'en-US', 'en-US'], 'no tag means English, like the default texts');
eq([resolveLocale('not a tag'), resolveLocale('zz')], ['en-US', 'en-US'], 'an invalid or unknown tag too: Intl would fall back to the runtime language');

// The first day of the week
eq(['es-MX', 'en-US', 'es-ES', 'pt-BR', 'en-GB', 'ar-EG'].map(firstDayOfWeek), [0, 0, 1, 0, 1, 6], 'Sunday in Mexico, the US and Brazil, Monday in Spain and the UK, Saturday in Egypt');
eq(firstDayOfWeek('es'), 1, 'a language without a region takes its likely one: es is Spain');
eq([firstDayForRegion('MX'), firstDayForRegion('US'), firstDayForRegion('ES'), firstDayForRegion('EG'), firstDayForRegion('MV'), firstDayForRegion(undefined)], [0, 0, 1, 6, 5, 1], 'the table for engines without week info (Firefox)');
// The table must agree with the CLDR data of an engine that has it, in every region it knows,
// reached the way the field reaches it (the maximized region of the locale).
const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const regions: string[] = [];
for (let a = 65; a <= 90; a++) {
  for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    if (code !== 'ZZ' && names.of(code)) regions.push(code); // ZZ is the unknown region
  }
}
const differ = regions.filter((region) => {
  const locale: any = new Intl.Locale(`und-${region}`);
  return firstDayForRegion(locale.maximize().region) !== locale.getWeekInfo().firstDay % 7;
});
eq(differ, [], `the fallback table agrees with this engine's CLDR in all ${regions.length} regions`);

// Hours, dates and numbers as each language writes them
eq(['es-MX', 'en-US', 'es-ES', 'de-DE'].map(hourCycle), ['h12', 'h12', 'h23', 'h23'], '12 hours in es-MX («8:30 a.m.») and en-US, 24 in es-ES and de-DE');
eq(
  ['es-MX', 'en-US', 'es-ES', 'de-DE', 'nl-NL', 'ja-JP', 'ko-KR', 'en-CA'].map((l) => Object.values(datePattern(l)).join(' ')),
  ['dmy /', 'mdy /', 'dmy /', 'dmy .', 'dmy -', 'ymd /', 'ymd .', 'ymd -'],
  'the order and separator of a numeric date'
);
eq(
  ['es-MX', 'en-US', 'es-ES', 'de-CH', 'fr-FR'].map((l) => Object.values(numberSymbols(l)).join(' ')),
  ['. , -', '. , -', ', . -', ". \u2019 -", ', \u202f -'],
  'decimal point, thousands separator and minus sign'
);

console.log(`\nAll ${passed} locale assertions passed.`);
