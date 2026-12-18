# Changelog

What changes in each version of `select-lab`. Versions follow [semver](https://semver.org).

## 1.1.0 — not published yet

### Added

- **`<select-lab-date>`** (`select-lab/date`): a date, or a range of dates with `mode="range"`, typed in one guided box in the order of the field's language (`dd/mm/yyyy` in es-MX, `mm/dd/yyyy` in en-US) or chosen in a calendar. The value is `YYYY-MM-DD`; a range is an ISO 8601 interval, `start/end`.
  - The keyboard of the [APG date picker dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/): arrows move by day and week, Home and End go to the start and end of the week, PageUp and PageDown change the month, Shift+PageUp and Shift+PageDown the year, Enter and Space choose, Escape closes and sends focus back to the button, and Tab stays inside the calendar.
  - `min`, `max`, `isDateDisabled(date)`, range shortcuts (today, this week, this month, last 30 days), `inline` for a calendar in the page without the box, `readonly`, `placeholder` and `close-on-scroll`.
  - `availability({ month, from, to, signal })`: the days that can be chosen come from the server, a month at a time. The next month is asked ahead of time, a month the user already left is cancelled through `signal`, answers are cached, and a failure shows a retry button, like the select's pages. `refreshAvailability()` forgets the cache, for example after a booking failed because the day filled up.
  - The first day of the week comes from the locale (`Intl.Locale` week info, with a small table for Firefox): Sunday in es-MX and en-US, Monday in es-ES.
  - `locale` takes a BCP 47 tag; without it, the field uses the closest `lang`, never the browser's language. `time-zone` takes an IANA zone and decides which day is today.
  - Validity like a native input: `valueMissing` when empty and `required` (from the start), `badInput` for a half-typed or impossible date such as 31/02, `rangeUnderflow` and `rangeOverflow`, and a `customError` for a day that cannot be chosen.
  - Events: `input` while typing, `change` with `detail.value`, `open` and `close`.
  - Theme tokens `--sl-day-*` and `--sl-affix-text`, and the parts `control`, `input`, `affix`, `calendar`, `calendar-header`, `calendar-title`, `nav-button`, `shortcut`, `weekday`, `day`, `day-selected`, `day-in-range`, `day-disabled`, `day-today`, `status` and `retry`.
  - Maskito guides the typing. `@maskito/core` and `@maskito/kit` (^5.6.1) are **optional peer dependencies**: install them only if you use `select-lab/date`. `select-lab`, `/single` and `/multi` never load them.
- **`select-lab/locales/es`**: Spanish texts for the selects (`select`) and for the date field (`date`), as in `field.texts = date`.

### Changed in the selects

The selects now share their form, focus and popup code with the date field. `select-lab/core` still exports `SelectLabBase` as before. What a page can notice:

- **`form.reset()` resets the select** to its `value` attribute (single) or to empty (multi). Before, the select kept its value.
- **A `<fieldset disabled>` disables the select**, as it does a native one: it matches `:disabled`, closes, leaves the tab order and is left out of `FormData`. Before, the select ignored the fieldset.
- **A back navigation restores the chosen value**, as browsers do for native fields.
- **Fix: a value set by code is submitted.** Before 1.1, only a value the user picked reached `FormData`; a `value` attribute or property, although the field showed it, was left out of the form. If a page worked around this, for example with a hidden input of the same name, the value is now sent twice: remove the workaround.
- **Fix: validity follows the value.** Once the user has chosen or removed a value, setting `value` by code updates the validity too. Before, the validity of the user's last choice stayed.
- **Kept on purpose: an empty `required` select stays valid until the user chooses or removes a value**, and again after `form.reset()`, as in 1.0. A native `<select required>` is invalid from the start; changing that would add `:invalid` styles at load and block native submits on pages that work today. The new date field, which has no users yet, behaves natively.

### Other

- The comments of the styles no longer ship inside the components: they were sent as text to every page. With the new form code included, `/single` and `/multi` weigh 10.34 and 10.37 KB with gzip (10.36 and 10.38 in 1.0.2).
- The dark theme values are written once, in `src/core/theme.ts`.
- Dev dependencies updated so that `npm audit` reports no vulnerabilities: vite 6.4.6 and puppeteer-core 25.19.0, with their dependencies.
- New checks: `test:date`, `test:forms`, `test:size`, and `npm test` also covers date math, locale data and the loader behind availability.

## 1.0.2 — 2026-11-18

- A finger or a pen opens the list without focusing the search, so the phone keyboard does not cover it.
- Only the user's scrolls close the list; when the page moves on its own, the panel follows its control.

## 1.0.1 — 2026-11-06

- Icon values that come from data can no longer run code; other markup needs `allow-icon-html`.
- Keyboard and screen reader support: focus returns to the field, Escape closes only the list, and the name comes from `label`, a `<label for>` or the placeholder. New `invalid` and `described-by`.
- `.texts` translates the built-in texts.
- Cursor pagination with `cursor` and `nextCursor`.
- A retry after a failed load, and a loading indicator while a saved value resolves.

## 1.0.0 — 2026-07-04

- First release: `<select-lab>` and `<select-lab-multi>`, with server-side pagination, search, virtualization and data-driven theming.
