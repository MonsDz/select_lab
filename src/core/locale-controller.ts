import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** The texts of every field default to English, so an unknown language formats as English too. */
export const DEFAULT_LOCALE = 'en-US';

const memo = new Map<string, any>();
const cached = <T>(key: string, make: () => T): T => {
  if (!memo.has(key)) memo.set(key, make());
  return memo.get(key);
};

/**
 * A BCP 47 tag the runtime formats with, or DEFAULT_LOCALE. Never the browser's language:
 * Intl would quietly fall back to it for a tag it does not know.
 */
export function resolveLocale(tag?: string | null): string {
  try {
    const [canonical] = Intl.getCanonicalLocales(tag || []);
    return canonical && Intl.DateTimeFormat.supportedLocalesOf(canonical).length ? canonical : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export const dateFormat = (locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  cached(`d${locale}${JSON.stringify(options)}`, () => new Intl.DateTimeFormat(locale, options));

export const numberFormat = (locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat =>
  cached(`n${locale}${JSON.stringify(options)}`, () => new Intl.NumberFormat(locale, options));

// CLDR's first day of the week by region, for engines without Intl.Locale#getWeekInfo (Firefox).
// Every other region starts on Monday.
const SUNDAY =
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW';
const SATURDAY = 'AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY';

/** 0 is Sunday and 1 Monday, as in Date.getDay(). */
export function firstDayForRegion(region?: string): number {
  if (!region) return 1;
  if (SUNDAY.includes(region)) return 0;
  if (SATURDAY.includes(region)) return 6;
  return region === 'MV' ? 5 : 1;
}

/** The first day of the week where `locale` is spoken: Sunday in es-MX and en-US, Monday in es-ES. */
export function firstDayOfWeek(locale: string): number {
  return cached(`w${locale}`, () => {
    const loc: any = new Intl.Locale(locale);
    const info = loc.getWeekInfo?.() ?? loc.weekInfo;
    // CLDR numbers the days from 1 (Monday) to 7 (Sunday)
    return info?.firstDay ? info.firstDay % 7 : firstDayForRegion(loc.maximize().region);
  });
}

/** 'h12' («8:30 a.m.» in es-MX) or 'h23' (es-ES). */
export function hourCycle(locale: string): 'h12' | 'h23' {
  return cached(`h${locale}`, () => {
    const cycle = dateFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
    return cycle === 'h11' || cycle === 'h12' ? 'h12' : 'h23';
  });
}

export interface DatePattern {
  /** The order of the parts: 'dmy', 'mdy' or 'ymd'. */
  order: string;
  /** Between the parts: '/', '.' or '-'. */
  separator: string;
}

/** How `locale` writes a date with digits: dd/mm/yyyy in es-MX, mm/dd/yyyy in en-US. */
export function datePattern(locale: string): DatePattern {
  return cached(`p${locale}`, () => {
    const parts = dateFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).formatToParts(
      Date.UTC(2001, 10, 22)
    );
    const order = parts
      .filter((p) => p.type === 'day' || p.type === 'month' || p.type === 'year')
      .map((p) => p.type[0])
      .join('');
    // Bidi marks and spaces around it are not part of what the user types («‏/» in Arabic, «. » in Korean)
    const separator = parts.find((p) => p.type === 'literal')?.value.replace(/[\s\u200e\u200f\u061c]/g, '')[0] ?? '/';
    return { order: ['dmy', 'mdy', 'ymd'].includes(order) ? order : 'ymd', separator: /[./-]/.test(separator) ? separator : '/' };
  });
}

export interface NumberSymbols {
  decimal: string;
  group: string;
  minus: string;
}

/** «.» and «,» in es-MX and en-US; «,» and «.» in es-ES. */
export function numberSymbols(locale: string): NumberSymbols {
  return cached(`s${locale}`, () => {
    const parts = numberFormat(locale).formatToParts(-1234567.8);
    const find = (type: string, fallback: string) => parts.find((p) => p.type === type)?.value ?? fallback;
    return { decimal: find('decimal', '.'), group: find('group', ','), minus: find('minusSign', '-') };
  });
}

/** The `lang` of the closest ancestor that has one, through shadow roots. */
function closestLang(el: Element): string | null {
  for (let node: Node | null = el; node; node = node.parentNode ?? (node as ShadowRoot).host ?? null) {
    const lang = (node as Element).getAttribute?.('lang');
    if (lang) return lang;
  }
  return null;
}

export interface LocaleHost extends ReactiveControllerHost, HTMLElement {
  /** A BCP 47 tag set by the page; wins over `lang`. */
  locale?: string;
}

const watching = new Set<LocaleController>();
let observer: MutationObserver | undefined;

/**
 * The field's locale: its `locale` attribute, else the `lang` of the closest ancestor, never the
 * browser's language. Follows a `lang` that changes later (an app switching its language).
 */
export class LocaleController implements ReactiveController {
  private host: LocaleHost;
  locale = DEFAULT_LOCALE;

  constructor(host: LocaleHost) {
    this.host = host;
    host.addController(this);
  }

  hostConnected() {
    watching.add(this);
    observer ??= new MutationObserver(() => watching.forEach((c) => c.refresh()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'], subtree: true });
    this.refresh();
  }

  hostDisconnected() {
    watching.delete(this);
  }

  /** Resolves the locale again; call it when `locale` changes. */
  refresh() {
    const next = resolveLocale(this.host.locale || closestLang(this.host));
    if (next !== this.locale) {
      this.locale = next;
      this.host.requestUpdate();
    }
  }
}
