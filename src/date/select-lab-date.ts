import { html, nothing, type PropertyValues } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { Maskito, type MaskitoOptions } from '@maskito/core';
import { maskitoDate, maskitoDateRange } from '@maskito/kit';

import { FormElement } from '../core/form-element';
import { PopupController } from '../core/popup-controller';
import { LocaleController, dateFormat, datePattern, firstDayOfWeek } from '../core/locale-controller';
import { KeyedLoader } from '../core/keyed-loader';
import { fieldThemeStyles, themeStyles } from '../core/theme';
import {
  addDays,
  addMonths,
  clampDate,
  endOfMonth,
  monthGrid,
  parseIsoDate,
  parseIsoInterval,
  startOfMonth,
  startOfWeek,
  toIsoDate,
  todayIn,
  type IsoDate,
} from '../core/date-math';
import { dateStyles } from './date-styles';
import { DATE_TEXTS, type DateTexts } from './texts';

export { DATE_TEXTS };
export type { DateTexts, IsoDate };

export interface AvailabilityParams {
  /** The month on screen, `YYYY-MM`. */
  month: string;
  /** The days to answer for: that month, within `min` and `max`. */
  from: IsoDate;
  to: IsoDate;
  /** Aborted when the user moves on to another month before the answer arrives. */
  signal: AbortSignal;
}

/** The days between `from` and `to` that can be chosen; every other day of the month cannot. */
export type AvailabilitySource = (params: AvailabilityParams) => Promise<Iterable<IsoDate>> | Iterable<IsoDate>;

/** Between the two dates of a range in the box, as Maskito writes it. */
const RANGE_SEPARATOR = '\u00a0\u2013\u00a0';
const SHORTCUTS = ['today', 'thisWeek', 'thisMonth', 'last30Days'] as const;
const LETTER = { d: 'day', m: 'month', y: 'year' } as const;

const calendarIcon = html`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect x="3" y="4.5" width="18" height="16.5" rx="2"></rect><path d="M16 2.5v4M8 2.5v4M3 9.5h18"></path>
</svg>`;

/**
 * A date, or a range of dates, typed in one guided box in the order of the field's language,
 * or chosen in a calendar that pages like the select: the days that can be chosen may come
 * from the server, one month at a time, cancelled, cached and retried like the select's pages.
 */
export class SelectLabDate extends FormElement {
  static styles = [themeStyles, fieldThemeStyles(), dateStyles];

  /** `single`, or `range`: then the value is an ISO 8601 interval, `start/end`. */
  @property({ reflect: true }) mode: 'single' | 'range' = 'single';
  /** First and last day that can be chosen, `YYYY-MM-DD`. */
  @property() min?: string;
  @property() max?: string;
  /** BCP 47 tag. Without it, the `lang` of the closest ancestor; never the browser's language. */
  @property() locale?: string;
  /** IANA time zone that decides which day is today; the device's when absent. */
  @property({ attribute: 'time-zone' }) timeZone?: string;
  @property({ type: Boolean, reflect: true }) readonly = false;
  /** The calendar in the page, without the box. */
  @property({ type: Boolean, reflect: true }) inline = false;
  @property({ type: Boolean, reflect: true }) open = false;
  /** Close when the page or an ancestor scrolls, like the select. */
  @property({ type: Boolean, attribute: 'close-on-scroll' }) closeOnScroll = true;
  /** Defaults to the format, such as «dd/mm/aaaa». */
  @property() placeholder?: string;
  /** Translations; English by default. */
  @property({ attribute: false }) texts?: Partial<DateTexts>;
  /** Days that can never be chosen, such as weekends. */
  @property({ attribute: false }) isDateDisabled?: (date: IsoDate) => boolean;
  /** Where the days that can be chosen come from, a month at a time. */
  @property({ attribute: false }) availability?: AvailabilitySource;

  /** What the box shows; it may be half typed. */
  @state() private text = '';
  /** The day that takes focus in the calendar; its month is the one on screen. */
  @state() private focusDate = '';
  /** In range mode, the first day chosen, waiting for the second. */
  @state() private anchor = '';
  @state() private hoverDate = '';

  @query('.control') private controlEl?: HTMLElement;
  @query('.input') private inputEl?: HTMLInputElement;
  @query('.affix') private buttonEl?: HTMLButtonElement;
  @query('.calendar') private calendarEl?: HTMLElement;
  @query('.hint') private hintEl?: HTMLElement;
  @query('td[tabindex="0"]') private dayEl?: HTMLElement;

  private raw = '';
  /** The value was set from outside: the next update writes it into the box. */
  private rewrite = true;
  /** The last value reported by `change`, or set from outside. */
  private committed = '';
  private mask?: Maskito;
  private maskedInput?: HTMLInputElement;
  private maskKey = '';
  private textLocale = '';

  private loc = new LocaleController(this);
  private popup = new PopupController(this, {
    anchor: () => this.controlEl,
    panel: () => this.calendarEl,
    returnFocus: () => this.buttonEl,
    maxHeight: Infinity,
    matchWidth: false,
    onOpen: (rendered) => {
      if (rendered) this.dayEl?.focus({ preventScroll: true });
      else this.loader.retry(this.focusDate.slice(0, 7));
    },
  });
  private loader = new KeyedLoader<Set<IsoDate>>(
    async (month, signal) => {
      const from = clampDate(`${month}-01`, this.minDate);
      const to = clampDate(endOfMonth(`${month}-01`), null, this.maxDate);
      if (from > to || !this.availability) return new Set();
      return new Set(await this.availability({ month, from, to, signal }));
    },
    () => this.requestUpdate()
  );

  /** `YYYY-MM-DD`, or `start/end` in range mode. Empty when there is no date, or the box holds no real one. */
  @property()
  get value(): string {
    return (this.mode === 'range' ? parseIsoInterval(this.raw)?.join('/') : parseIsoDate(this.raw)) ?? '';
  }
  set value(next: string) {
    this.raw = next ?? '';
    this.rewrite = true;
    this.requestUpdate();
  }

  /** Loads the available days again, as after a booking failed because the day filled up. */
  refreshAvailability() {
    this.loader.clear();
    this.requestUpdate();
  }

  protected get focusTarget() {
    return this.inline ? this.dayEl : this.inputEl;
  }

  protected get fallbackName() {
    return this.t.openCalendar;
  }

  protected resetValue() {
    this.value = this.getAttribute('value') ?? '';
  }

  protected restoreValue(state: string) {
    this.value = state;
  }

  connectedCallback() {
    super.connectedCallback();
    // the mask and the loads in flight are let go on disconnect; an update starts them again
    if (this.hasUpdated) this.requestUpdate();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.mask?.destroy();
    this.mask = this.maskedInput = undefined;
    this.loader.keep([]);
  }

  private get t(): DateTexts {
    return { ...DATE_TEXTS, ...this.texts };
  }

  private get minDate() {
    return parseIsoDate(this.min);
  }

  private get maxDate() {
    return parseIsoDate(this.max);
  }

  private today(): IsoDate {
    try {
      return todayIn(this.timeZone || undefined);
    } catch {
      return todayIn();
    }
  }

  willUpdate(changed: PropertyValues) {
    if (changed.has('locale')) this.loc.refresh();
    if (this.open && (this.isDisabled || this.readonly || this.inline)) this.open = false;
    if (changed.has('availability') || changed.has('min') || changed.has('max')) this.loader.clear();
    if (this.rewrite || changed.has('mode') || this.textLocale !== this.loc.locale) {
      this.text = this.format(this.value);
      this.textLocale = this.loc.locale;
    }
    if (this.rewrite || !this.focusDate) this.focusDate = this.initialFocus();
    if (this.rewrite) this.committed = this.value;
    this.rewrite = false;
  }

  updated() {
    this.syncMask();
    this.syncValidity();
    this.syncDescribedBy();
    if (this.availability) {
      // the month on screen, the next one ahead of time, and the months of the value for its validity
      const months = this.value.split('/').map((date) => date.slice(0, 7));
      if (this.open || this.inline) {
        months.push(this.focusDate.slice(0, 7));
        const next = startOfMonth(addMonths(this.focusDate, 1));
        if (!this.maxDate || next <= this.maxDate) months.push(next.slice(0, 7));
      }
      const wanted = months.filter(Boolean);
      this.loader.keep(wanted);
      wanted.forEach((month) => this.loader.request(month));
    }
  }

  // ---- the box ----

  /** «15/03/2026» for 2026-03-15 in es-MX, «03/15/2026» in en-US. */
  private formatDate(date: IsoDate): string {
    const { order, separator } = datePattern(this.loc.locale);
    const parts = { y: date.slice(0, 4), m: date.slice(5, 7), d: date.slice(8, 10) };
    return Array.from(order, (key) => parts[key as 'y']).join(separator);
  }

  private format(value: string): string {
    return value ? value.split('/').map((date) => this.formatDate(date)).join(RANGE_SEPARATOR) : '';
  }

  /** The value the box holds, or '' while it holds no complete, real date (31/02 is not one). */
  private parse(text: string): string {
    const { order } = datePattern(this.loc.locale);
    const digits = text.match(/\d+/g) ?? [];
    if (digits.length !== (this.mode === 'range' ? 6 : 3)) return '';
    const dates: IsoDate[] = [];
    for (let i = 0; i < digits.length; i += 3) {
      const part = (key: string) => digits[i + order.indexOf(key)];
      const date = part('y').length === 4 ? toIsoDate(+part('y'), +part('m'), +part('d')) : null;
      if (!date) return '';
      dates.push(date);
    }
    return dates.sort().join('/');
  }

  private get formatHint(): string {
    const { order, separator } = datePattern(this.loc.locale);
    const t = this.t;
    const one = Array.from(order, (key) => t[LETTER[key as 'd']]).join(separator);
    return this.mode === 'range' ? `${one}${RANGE_SEPARATOR}${one}` : one;
  }

  private maskOptions(): MaskitoOptions {
    const { order, separator } = datePattern(this.loc.locale);
    const mode = Array.from(order, (key) => (key === 'y' ? 'yyyy' : key + key)).join('/') as 'dd/mm/yyyy';
    const options =
      this.mode === 'range'
        ? maskitoDateRange({ mode, dateSeparator: separator, rangeSeparator: RANGE_SEPARATOR })
        : maskitoDate({ mode, separator });
    // The kit turns 31/02 into 03/03 and pulls dates into min and max without a word. Drop the
    // step that does it, found by what it does to such a date, so the field can say it is invalid.
    const probe = this.format(this.mode === 'range' ? '2004-02-31/2004-02-31' : '2004-02-31');
    const state = { value: probe, selection: [probe.length, probe.length] as [number, number] };
    return { ...options, postprocessors: options.postprocessors.filter((step) => step(state, state).value === probe) };
  }

  private syncMask() {
    const input = this.inputEl;
    const key = `${this.loc.locale} ${this.mode}`;
    if (input === this.maskedInput && key === this.maskKey) return;
    this.mask?.destroy();
    this.mask = input ? new Maskito(input, this.maskOptions()) : undefined;
    this.maskedInput = input;
    this.maskKey = key;
  }

  private onInput = (e: Event) => {
    // the field reports its own `input`, with the value
    e.stopPropagation();
    const text = (e.target as HTMLInputElement).value;
    if (text === this.text) return; // Maskito may send a second event for the same text
    const old = this.value;
    this.text = text;
    this.raw = this.parse(text);
    this.requestUpdate('value', old);
    this.emit('input', { value: this.value });
  };

  private onInputFocus = () => {
    // the calendar is a modal dialog: going back to the box closes it
    if (this.open) this.popup.close();
    this.syncDescribedBy();
  };

  private syncDescribedBy() {
    if (this.inputEl) (this.inputEl as any).ariaDescribedByElements = [this.hintEl, ...this.describedByElements()];
  }

  private onInputKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') this.commit();
    if (e.key === 'ArrowDown' && e.altKey) {
      e.preventDefault();
      this.show();
    }
  };

  /** Reports a value the user settled on with `change`, once. */
  private commit = () => {
    if (this.value === this.committed) return;
    this.committed = this.value;
    this.emit('change', { value: this.value });
  };

  // ---- validity ----

  /** Whether a day can be chosen; `unknown` while its month's availability loads. */
  private dayState(date: IsoDate): 'ok' | 'off' | 'unknown' {
    const { minDate, maxDate } = this;
    if ((minDate && date < minDate) || (maxDate && date > maxDate) || this.isDateDisabled?.(date)) return 'off';
    if (!this.availability) return 'ok';
    const entry = this.loader.get(date.slice(0, 7));
    return entry?.state !== 'ready' ? 'unknown' : entry.value!.has(date) ? 'ok' : 'off';
  }

  private syncValidity() {
    const t = this.t;
    const value = this.value;
    const [start, end = start] = value.split('/');
    let flag = '';
    let message = '';
    if (this.isDisabled || this.readonly) {
      // barred from validation, like a disabled or read-only input
    } else if (this.text && !value) {
      [flag, message] = ['badInput', t.badInput];
    } else if (!value) {
      if (this.required) [flag, message] = ['valueMissing', t.required];
    } else if (this.minDate && start < this.minDate) {
      [flag, message] = ['rangeUnderflow', t.rangeUnderflow.replace('{date}', this.formatDate(this.minDate))];
    } else if (this.maxDate && end > this.maxDate) {
      [flag, message] = ['rangeOverflow', t.rangeOverflow.replace('{date}', this.formatDate(this.maxDate))];
    } else if (this.dayState(start) === 'off' || this.dayState(end) === 'off') {
      [flag, message] = ['customError', t.unavailable];
    }
    this.internals.setValidity(flag ? { [flag]: true } : {}, message || flag, this.inputEl ?? this.dayEl);
    // the state is what the browser hands back to formStateRestoreCallback after a back navigation
    this.internals.setFormValue(value, value);
  }

  // ---- the calendar ----

  private initialFocus(): IsoDate {
    return clampDate(this.value.slice(0, 10) || this.today(), this.minDate, this.maxDate);
  }

  private toggle = () => {
    if (this.open) this.popup.close(true);
    else this.show();
  };

  private show() {
    if (this.isDisabled || this.readonly || this.inline) return;
    this.focusDate = this.initialFocus();
    this.anchor = this.hoverDate = '';
    this.open = true;
  }

  private moveFocus(date: IsoDate, focusDay: boolean) {
    this.focusDate = clampDate(date, this.minDate, this.maxDate);
    if (this.anchor) this.hoverDate = this.focusDate;
    if (focusDay) void this.updateComplete.then(() => this.dayEl?.focus());
  }

  private pick(date: IsoDate) {
    if (this.dayState(date) !== 'ok' || this.readonly || this.isDisabled) return;
    if (this.mode === 'range' && !this.anchor) {
      this.anchor = this.hoverDate = date;
      return;
    }
    const value = this.anchor ? [this.anchor, date].sort().join('/') : date;
    this.anchor = this.hoverDate = '';
    this.choose(value);
  }

  /** A value chosen in the calendar is reported at once, and the popup closes. */
  private choose(value: string) {
    const old = this.value;
    this.anchor = this.hoverDate = '';
    this.raw = value;
    this.text = this.format(value);
    this.focusDate = value.slice(0, 10);
    this.requestUpdate('value', old);
    this.emit('input', { value });
    this.commit();
    if (!this.inline) this.popup.close(true);
  }

  private dateOf(e: Event): IsoDate | null | undefined {
    return (e.target as Element).closest?.('td[data-date]')?.getAttribute('data-date');
  }

  private onGridClick = (e: Event) => {
    const date = this.dateOf(e);
    if (!date) return;
    this.focusDate = date;
    this.pick(date);
  };

  private onGridHover = (e: Event) => {
    const date = this.dateOf(e);
    if (date && this.anchor) this.hoverDate = date;
  };

  private onGridKey = (e: KeyboardEvent) => {
    if (!this.dateOf(e)) return;
    const focus = this.focusDate;
    const forward = getComputedStyle(this).direction === 'rtl' ? -1 : 1;
    const weekStart = startOfWeek(focus, firstDayOfWeek(this.loc.locale));
    const moves: Record<string, () => IsoDate> = {
      ArrowLeft: () => addDays(focus, -forward),
      ArrowRight: () => addDays(focus, forward),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      Home: () => weekStart,
      End: () => addDays(weekStart, 6),
      PageUp: () => addMonths(focus, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(focus, e.shiftKey ? 12 : 1),
    };
    if (moves[e.key]) {
      e.preventDefault();
      this.moveFocus(moves[e.key](), true);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.pick(focus);
    }
  };

  /** The popup is a modal dialog: Tab cycles inside it. */
  private onCalendarKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || this.inline || !this.calendarEl) return;
    const stops = Array.from(this.calendarEl.querySelectorAll<HTMLElement>('button, [tabindex="0"]'));
    const active = this.shadowRoot!.activeElement;
    const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
    if (active === edge) {
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
    }
  };

  /** The range shown in the calendar: the value, or the one being chosen. */
  private shownRange(): IsoDate[] {
    if (this.anchor) return [this.anchor, this.hoverDate || this.anchor].sort();
    const [start, end = start] = this.value.split('/');
    return start ? [start, end] : [];
  }

  private shortcut(kind: (typeof SHORTCUTS)[number], today: IsoDate, firstDay: number): string {
    const week = startOfWeek(today, firstDay);
    const [start, end] = {
      today: [today, today],
      thisWeek: [week, addDays(week, 6)],
      thisMonth: [startOfMonth(today), endOfMonth(today)],
      last30Days: [addDays(today, -29), today],
    }[kind];
    const { minDate, maxDate } = this;
    if ((minDate && end < minDate) || (maxDate && start > maxDate)) return '';
    return `${clampDate(start, minDate)}/${clampDate(end, null, maxDate)}`;
  }

  // ---- rendering ----

  render() {
    if (this.inline) return this.renderCalendar();
    const t = this.t;
    return html`
      <div class="control" part="control">
        <input
          class="input"
          part="input"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          spellcheck="false"
          .value=${live(this.text)}
          placeholder=${this.placeholder ?? this.formatHint}
          aria-label=${this.accessibleName}
          aria-required=${this.required ? 'true' : nothing}
          aria-invalid=${this.invalid ? 'true' : nothing}
          ?disabled=${this.isDisabled}
          ?readonly=${this.readonly}
          @input=${this.onInput}
          @keydown=${this.onInputKey}
          @focus=${this.onInputFocus}
          @blur=${this.commit}
        />
        <button
          class="affix"
          part="affix"
          type="button"
          aria-label=${t.openCalendar}
          aria-haspopup="dialog"
          aria-expanded=${this.open ? 'true' : 'false'}
          ?disabled=${this.isDisabled || this.readonly}
          @pointerdown=${this.popup.notePointer}
          @click=${this.toggle}
        >
          ${calendarIcon}
        </button>
      </div>
      <span class="hint" hidden>${this.formatHint}</span>
      ${this.open ? this.renderCalendar() : nothing}
    `;
  }

  private renderCalendar() {
    const t = this.t;
    const locale = this.loc.locale;
    const focus = this.focusDate;
    const month = focus.slice(0, 7);
    const firstDay = firstDayOfWeek(locale);
    const today = this.today();
    const entry = this.availability ? this.loader.get(month) : undefined;
    const loading = !!this.availability && entry?.state !== 'ready' && entry?.state !== 'error';
    const [start = '', end = ''] = this.shownRange();
    const utc = (date: IsoDate) => Date.parse(date);
    const longDay = dateFormat(locale, { dateStyle: 'full', timeZone: 'UTC' });
    const title = dateFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(`${month}-01`));
    const nav = (months: number, label: string, glyph: string) => {
      const target = clampDate(addMonths(focus, months), this.minDate, this.maxDate);
      const stuck = target.slice(0, 7) === month;
      return html`<button
        class="nav"
        part="nav-button"
        type="button"
        aria-label=${label}
        aria-disabled=${stuck ? 'true' : nothing}
        @click=${() => stuck || this.moveFocus(target, false)}
      >
        ${glyph}
      </button>`;
    };
    const weekdays = Array.from({ length: 7 }, (_, i) => `2026-03-0${1 + ((firstDay + i) % 7)}`); // 2026-03-01 is a Sunday
    return html`
      <div
        class="calendar"
        part="calendar"
        role=${this.inline ? 'group' : 'dialog'}
        aria-modal=${this.inline ? nothing : 'true'}
        aria-label=${this.accessibleName}
        @keydown=${this.onCalendarKey}
      >
        <div class="header" part="calendar-header">
          ${nav(-12, t.prevYear, '«')} ${nav(-1, t.prevMonth, '‹')}
          <div class="title" part="calendar-title" id="sl-title" aria-live="polite">
            ${title.charAt(0).toLocaleUpperCase(locale) + title.slice(1)}
          </div>
          ${nav(1, t.nextMonth, '›')} ${nav(12, t.nextYear, '»')}
        </div>
        ${this.mode === 'range'
          ? html`<div class="shortcuts">
              ${SHORTCUTS.map((kind) => {
                const range = this.shortcut(kind, today, firstDay);
                return html`<button
                  class="shortcut"
                  part="shortcut"
                  type="button"
                  aria-disabled=${range ? nothing : 'true'}
                  @click=${() => range && this.choose(range)}
                >
                  ${t[kind]}
                </button>`;
              })}
            </div>`
          : nothing}
        <div class="days">
          <table
            class="grid"
            role="grid"
            aria-labelledby="sl-title"
            aria-busy=${loading ? 'true' : nothing}
            @click=${this.onGridClick}
            @pointerover=${this.onGridHover}
            @keydown=${this.onGridKey}
          >
            <thead>
              <tr>
                ${weekdays.map(
                  (date) => html`<th scope="col" part="weekday" abbr=${dateFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(utc(date))}>
                    ${dateFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(utc(date))}
                  </th>`
                )}
              </tr>
            </thead>
            <tbody>
              ${monthGrid(focus, firstDay).map(
                (week) => html`<tr>
                  ${week.map((date) => {
                    if (!date) return html`<td></td>`;
                    const state = this.dayState(date);
                    const disabled = state !== 'ok';
                    const edge = date === start || date === end;
                    const between = date > start && date < end;
                    const isToday = date === today;
                    const available = !disabled && !!this.availability;
                    return html`<td
                      class="day ${edge ? 'selected' : ''} ${between ? 'in-range' : ''} ${disabled ? 'disabled' : ''} ${isToday ? 'today' : ''} ${available ? 'available' : ''}"
                      part="day ${edge ? 'day-selected' : ''} ${between ? 'day-in-range' : ''} ${disabled ? 'day-disabled' : ''} ${isToday ? 'day-today' : ''}"
                      data-date=${date}
                      tabindex=${date === focus ? 0 : -1}
                      aria-selected=${edge || between ? 'true' : 'false'}
                      aria-disabled=${disabled ? 'true' : nothing}
                      aria-current=${isToday ? 'date' : nothing}
                      aria-label=${longDay.format(utc(date))}
                    >
                      ${Number(date.slice(8))}
                    </td>`;
                  })}
                </tr>`
              )}
            </tbody>
          </table>
        </div>
        <div class="status" part="status" role="status">
          ${entry?.state === 'error'
            ? html`${t.error}
                <button class="retry" part="retry" type="button" @click=${() => this.loader.retry(month)}>${t.retry}</button>`
            : loading
              ? t.loading
              : this.anchor
                ? t.chooseEnd
                : nothing}
        </div>
      </div>
    `;
  }
}

if (!customElements.get('select-lab-date')) {
  customElements.define('select-lab-date', SelectLabDate);
}

declare global {
  interface HTMLElementTagNameMap {
    'select-lab-date': SelectLabDate;
  }
}
