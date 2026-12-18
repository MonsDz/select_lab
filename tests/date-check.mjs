// <select-lab-date> in a real browser: axe in every state, the accessible name and description,
// the APG keyboard, ranges, min and max, languages, time zones and server availability.
//   node tests/date-check.mjs
import puppeteer from 'puppeteer-core';
import { createRequire } from 'node:module';
import { serveFields } from './fixtures/fields-server.mjs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
// Wednesday 18 March 2026 at noon in Mexico City, the device's zone in this check.
const NOW = Date.UTC(2026, 2, 18, 18, 0);

let pass = 0;
const ok = (c, m) => { if (!c) throw new Error('FAILED: ' + m); console.log('  ✓ ' + m); pass++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await serveFields();
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--lang=de-DE'] });
const page = await browser.newPage();
await page.setViewport({ width: 1000, height: 1600 });
const errors = [];
page.on('pageerror', (e) => errors.push('' + e));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/i.test(m.text())) errors.push(m.text()); });

// The browser speaks German: no field may take its language from it.
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setLocaleOverride', { locale: 'de-DE' });
await page.emulateTimezone('America/Mexico_City');
await page.evaluateOnNewDocument((now) => {
  window.setNow = (next) => { now = next; };
  Date.now = () => now;
}, NOW);

const shadow = (id, fn, ...args) =>
  page.evaluate(
    (id, source, args) => new Function('root', 'el', 'args', `return (${source})(root, el, ...args)`)(document.getElementById(id).shadowRoot, document.getElementById(id), args),
    id,
    fn.toString(),
    args
  );
const prop = (id, name) => page.evaluate((id, name) => document.getElementById(id)[name], id, name);
const text = (id) => shadow(id, (root) => root.querySelector('.input').value);
const isOpen = (id) => shadow(id, (root) => !!root.querySelector('.calendar'));
const events = () => page.evaluate(() => window.log.splice(0));
const focused = () =>
  page.evaluate(() => {
    const host = document.activeElement;
    const inner = host?.shadowRoot?.activeElement;
    return { host: host?.id || host?.tagName, inner: inner ? inner.getAttribute('data-date') || inner.classList[0] || inner.tagName : null, label: inner?.getAttribute('aria-label') ?? null };
  });
const key = async (name, modifiers = []) => {
  for (const m of modifiers) await page.keyboard.down(m);
  await page.keyboard.press(name);
  for (const m of [...modifiers].reverse()) await page.keyboard.up(m);
  await wait(50);
};
const clearAndType = async (id, digits) => {
  await shadow(id, (root) => root.querySelector('.input').focus());
  await key('a', ['Control']);
  await key('Backspace');
  await page.keyboard.type(digits, { delay: 5 });
  await wait(60);
};
const clickButton = async (id) => {
  await shadow(id, (root) => root.querySelector('.affix').click());
  await wait(80);
};
const clickDay = async (id, date) => {
  await shadow(id, (root, el, date) => root.querySelector(`td[data-date="${date}"]`).click(), date);
  await wait(60);
};
const enabledDays = (id) => shadow(id, (root) => Array.from(root.querySelectorAll('td[data-date]:not([aria-disabled])'), (td) => td.dataset.date));
const status = (id) => shadow(id, (root) => root.querySelector('[role=status]').textContent.replace(/\s+/g, ' ').trim());
const axNode = async (id, selector) =>
  page.accessibility.snapshot({ interestingOnly: false, root: await page.evaluateHandle((id, s) => document.getElementById(id).shadowRoot.querySelector(s), id, selector) });
const axe = async (label) => {
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      resultTypes: ['violations'],
    });
    return result.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target}`);
  });
  ok(violations.length === 0, `axe: ${label}${violations.length ? ' → ' + violations.join('; ') : ''}`);
};

try {
  await page.goto(`${server.origin}/date.html`, { waitUntil: 'load', timeout: 15000 });
  await page.addScriptTag({ path: AXE });
  await page.waitForFunction(() => !!document.getElementById('due')?.shadowRoot?.querySelector('.input'), { timeout: 5000 });
  await page.evaluate(() => {
    window.log = [];
    for (const el of document.querySelectorAll('select-lab-date')) {
      for (const type of ['input', 'change', 'open', 'close']) el.addEventListener(type, (e) => window.log.push({ id: el.id, type, value: e.detail?.value }));
    }
    for (const id of ['mx', 'es']) document.getElementById(id).texts = window.selectLabEs.date;
  });
  await wait(80);
  await axe('every date field closed');

  // --- the accessible name and description, as the browser computes them. The hint below the
  // field is parsed after it, so the description is complete once the box has focus.
  await shadow('due', (root) => root.querySelector('.input').focus());
  let node = await axNode('due', '.input');
  ok(node?.name === 'Due date', `the box takes its name from <label for> (${node?.name})`);
  ok(node?.description === 'mm/dd/yyyy When the task is due', `its description is the format and described-by (${node?.description})`);
  ok((await axNode('named', '.input'))?.name === 'Named explicitly', 'or from the label attribute');
  ok((await axNode('due', '.affix'))?.name === 'Choose date', 'the calendar button has a name');
  const flags = await shadow('limited', (root) => ['aria-required', 'aria-invalid'].map((a) => root.querySelector('.input').getAttribute(a)));
  ok(flags.join() === 'true,true', 'required and invalid are exposed on the box');

  // --- typing, in the order of the language (English: mm/dd/yyyy)
  ok((await shadow('due', (root) => root.querySelector('.input').placeholder)) === 'mm/dd/yyyy', 'the placeholder shows the format');
  await clearAndType('due', '03152026');
  ok((await text('due')) === '03/15/2026', 'typing digits fills in the format');
  ok((await prop('due', 'value')) === '2026-03-15', 'the value is an ISO date');
  let log = await events();
  ok(log.filter((e) => e.type === 'input').length >= 8 && log.at(-1).value === '2026-03-15' && !log.some((e) => e.type === 'change'), 'input reports each keystroke, change waits');
  await key('Enter');
  log = await events();
  ok(log.length === 1 && log[0].type === 'change' && log[0].value === '2026-03-15', 'Enter reports the change once');
  await key('Tab');
  ok(!(await events()).some((e) => e.type === 'change'), 'leaving the box does not report the same change again');
  await clearAndType('due', '02312026');
  let validity = await page.evaluate(() => { const el = document.getElementById('due'); return { value: el.value, bad: el.validity.badInput, message: el.validationMessage }; });
  ok((await text('due')) === '02/31/2026' && validity.value === '', 'February 31 stays as typed and gives no value');
  ok(validity.bad && validity.message === 'Enter a valid date.', 'the field says it is not a valid date');
  await clearAndType('due', '0315');
  ok(await page.evaluate(() => document.getElementById('due').validity.badInput), 'a date half typed is not valid either');
  await clearAndType('due', '03162026');
  await key('Tab');
  log = await events();
  ok(log.filter((e) => e.type === 'change').map((e) => e.value).join() === '2026-03-16', 'leaving the box reports what changed');
  await clearAndType('due', '03152026');
  await key('Enter');
  await events();

  // --- the calendar, with the keyboard of the APG date picker dialog
  await shadow('due', (root) => root.querySelector('.input').focus());
  await key('ArrowDown', ['Alt']);
  ok(await isOpen('due'), 'Alt+ArrowDown opens the calendar');
  let f = await focused();
  ok(f.host === 'due' && f.inner === '2026-03-15', `focus lands on the chosen day (${f.inner})`);
  const dialog = await shadow('due', (root) => {
    const calendar = root.querySelector('.calendar');
    const grid = root.querySelector('[role=grid]');
    return { role: calendar.getAttribute('role'), modal: calendar.getAttribute('aria-modal'), name: calendar.getAttribute('aria-label'), title: root.getElementById(grid.getAttribute('aria-labelledby')).textContent.trim(), expanded: root.querySelector('.affix').getAttribute('aria-expanded') };
  });
  ok(dialog.role === 'dialog' && dialog.modal === 'true' && dialog.name === 'Due date', 'the calendar is a modal dialog named like the field');
  ok(dialog.title === 'March 2026' && dialog.expanded === 'true', 'the grid is named by its month, and the button says it is open');
  const cell = await shadow('due', (root) => { const td = root.querySelector('td[data-date="2026-03-15"]'); return { label: td.getAttribute('aria-label'), selected: td.getAttribute('aria-selected') }; });
  ok(cell.label === 'Sunday, March 15, 2026' && cell.selected === 'true', 'each day is named in full, and the chosen one is selected');
  ok((await shadow('due', (root) => root.querySelector('th').getAttribute('abbr'))) === 'Sunday', 'week days have their full name for screen readers');
  await axe('calendar open');
  for (const [name, modifiers, expected] of [
    ['ArrowRight', [], '2026-03-16'],
    ['ArrowRight', [], '2026-03-17'],
    ['ArrowRight', [], '2026-03-18'],
    ['Home', [], '2026-03-15'],
    ['End', [], '2026-03-21'],
    ['ArrowLeft', [], '2026-03-20'],
    ['ArrowDown', [], '2026-03-27'],
    ['ArrowUp', [], '2026-03-20'],
    ['PageDown', [], '2026-04-20'],
    ['PageUp', [], '2026-03-20'],
    ['PageDown', ['Shift'], '2027-03-20'],
    ['PageUp', ['Shift'], '2026-03-20'],
  ]) {
    await key(name, modifiers);
    f = await focused();
    ok(f.inner === expected, `${[...modifiers, name].join('+')} moves to ${expected}`);
  }
  await key('PageDown');
  ok((await shadow('due', (root) => root.querySelector('.title').textContent.trim())) === 'April 2026', 'paging shows the next month in the title, which is announced');
  await key('PageUp');
  await key('Enter');
  ok(!(await isOpen('due')) && (await prop('due', 'value')) === '2026-03-20', 'Enter chooses the day and closes the calendar');
  ok((await text('due')) === '03/20/2026', 'the box shows the day chosen');
  f = await focused();
  ok(f.host === 'due' && f.inner === 'affix', 'focus goes back to the calendar button');
  log = await events();
  ok(log.map((e) => e.type).join() === 'open,input,change,close' && log[2].value === '2026-03-20', `open, input, change and close fire in order (${log.map((e) => e.type)})`);
  await key('Enter');
  ok(await isOpen('due'), 'Enter on the button opens it again');
  await key('ArrowRight');
  await key('Escape');
  ok(!(await isOpen('due')) && (await prop('due', 'value')) === '2026-03-20', 'Escape closes without choosing');
  f = await focused();
  ok(f.host === 'due' && f.inner === 'affix', 'Escape returns focus to the button');
  await key(' ');
  ok(await isOpen('due'), 'Space on the button opens it');
  await key('Tab');
  f = await focused();
  ok(f.inner === 'nav' && f.label === 'Previous year', `Tab from the last stop goes back to the first one (${f.label})`);
  await key('Tab', ['Shift']);
  f = await focused();
  ok(f.inner === '2026-03-20', 'Shift+Tab from the first stop goes to the last one: focus stays in the dialog');
  await page.click('#after');
  await wait(80);
  ok(!(await isOpen('due')), 'a click outside closes it');
  await clickButton('due');
  const box = await shadow('due', (root) => { const r = root.querySelector('.input').getBoundingClientRect(); return { x: r.x + 10, y: r.y + r.height / 2 }; });
  await page.mouse.click(box.x, box.y);
  await wait(80);
  f = await focused();
  ok(!(await isOpen('due')) && f.host === 'due' && f.inner === 'input', 'clicking the box closes the calendar and keeps focus in the box');
  await page.evaluate(() => { document.getElementById('due').value = '2026-01-31'; });
  await clickButton('due');
  await key('PageDown');
  ok((await focused()).inner === '2026-02-28', 'from January 31, the next month lands on February 28');
  await key('Escape');
  await page.evaluate(() => { document.getElementById('due').value = '2024-02-29'; });
  await clickButton('due');
  await key('PageDown', ['Shift']);
  ok((await focused()).inner === '2025-02-28', 'from February 29, the next year lands on February 28');
  await key('Escape');
  await events();

  // --- Escape inside a dialog closes only the calendar
  await page.evaluate(() => {
    window.bodyEscapes = 0;
    document.body.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.bodyEscapes += 1; });
    document.getElementById('dialog').showModal();
  });
  await clickButton('in-dialog');
  ok(await isOpen('in-dialog'), 'the calendar opens inside a modal <dialog>');
  await key('Escape');
  ok(!(await isOpen('in-dialog')), 'Escape closes the calendar');
  ok((await page.evaluate(() => window.bodyEscapes)) === 0 && (await page.evaluate(() => document.getElementById('dialog').open)), 'the dialog around it stays open, and the key never reaches the page');
  f = await focused();
  ok(f.host === 'in-dialog' && f.inner === 'affix', 'focus returns to the button inside the dialog');
  await key('Escape');
  ok(!(await page.evaluate(() => document.getElementById('dialog').open)), 'a second Escape closes the dialog as usual');

  // --- a range
  await clickButton('period');
  await axe('range calendar open, with its shortcuts');
  await clickDay('period', '2026-03-10');
  ok((await status('period')) === 'Now choose the end date.', 'after the first day it asks for the second');
  await axe('range half chosen');
  await shadow('period', (root) => root.querySelector('td[data-date="2026-03-14"]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true })));
  await wait(40);
  ok((await shadow('period', (root) => Array.from(root.querySelectorAll('.in-range'), (td) => td.dataset.date).join())) === '2026-03-11,2026-03-12,2026-03-13', 'the range follows the pointer before the second click');
  await clickDay('period', '2026-03-05');
  ok((await prop('period', 'value')) === '2026-03-05/2026-03-10' && !(await isOpen('period')), 'a second day before the first gives the range in order, as an ISO interval');
  ok((await text('period')) === '03/05/2026\u00a0\u2013\u00a003/10/2026', 'the box shows both dates');
  for (const [label, expected] of [
    ['Today', '2026-03-18/2026-03-18'],
    ['This week', '2026-03-15/2026-03-21'],
    ['This month', '2026-03-01/2026-03-31'],
    ['Last 30 days', '2026-02-17/2026-03-18'],
  ]) {
    await clickButton('period');
    await shadow('period', (root, el, label) => Array.from(root.querySelectorAll('.shortcut')).find((b) => b.textContent.trim() === label).click(), label);
    await wait(60);
    ok((await prop('period', 'value')) === expected, `the shortcut «${label}» chooses ${expected}`);
  }
  await clickButton('period');
  ok((await focused()).inner === '2026-02-17', 'reopening focuses the start of the range');
  await key('Enter');
  await key('ArrowRight');
  await key('ArrowRight');
  ok((await shadow('period', (root) => Array.from(root.querySelectorAll('.in-range'), (td) => td.dataset.date).join())) === '2026-02-18', 'the range follows the keyboard too');
  await key('Enter');
  ok((await prop('period', 'value')) === '2026-02-17/2026-02-19', 'Enter on the second day chooses the range');
  await clearAndType('period', '0401202604152026');
  ok((await text('period')) === '04/01/2026\u00a0\u2013\u00a004/15/2026' && (await prop('period', 'value')) === '2026-04-01/2026-04-15', 'a range can be typed');
  await page.evaluate(() => { document.getElementById('period').min = '2026-03-10'; });
  await clickButton('period');
  await shadow('period', (root) => Array.from(root.querySelectorAll('.shortcut')).at(-1).click());
  await wait(60);
  ok((await prop('period', 'value')) === '2026-03-10/2026-03-18', 'a shortcut is cut to min');
  await page.evaluate(() => { document.getElementById('period').min = '2026-04-01'; });
  await clickButton('period');
  const today = await shadow('period', (root) => { const b = root.querySelector('.shortcut'); b.click(); return b.getAttribute('aria-disabled'); });
  await wait(60);
  ok(today === 'true' && (await prop('period', 'value')) === '2026-03-10/2026-03-18', 'a shortcut entirely before min is disabled');
  await key('Escape');
  await page.evaluate(() => { document.getElementById('period').min = undefined; });

  // --- min, max and days that cannot be chosen
  await clickButton('limited');
  ok((await focused()).inner === '2026-03-10', 'the limited field opens on its value');
  const before = await shadow('limited', (root) => ['2026-03-01', '2026-03-04', '2026-03-05'].map((d) => root.querySelector(`td[data-date="${d}"]`).getAttribute('aria-disabled')));
  ok(before.join() === 'true,true,', 'days before min cannot be chosen');
  ok((await shadow('limited', (root) => Array.from(root.querySelectorAll('.nav'), (b) => b.getAttribute('aria-disabled')).join())) === 'true,true,,', 'the buttons that would only lead before min are disabled');
  await key('PageUp');
  ok((await focused()).inner === '2026-03-05', 'paging back stops at min');
  await clickDay('limited', '2026-03-03');
  ok((await prop('limited', 'value')) === '2026-03-10' && (await isOpen('limited')), 'a day that cannot be chosen does nothing');
  await key('Escape');
  await clearAndType('limited', '03012026');
  validity = await page.evaluate(() => { const el = document.getElementById('limited'); return { flag: el.validity.rangeUnderflow, message: el.validationMessage }; });
  ok(validity.flag && validity.message === 'Choose a date on or after 03/05/2026.', `a typed day before min is reported (${validity.message})`);
  await clearAndType('limited', '05012026');
  validity = await page.evaluate(() => { const el = document.getElementById('limited'); return { flag: el.validity.rangeOverflow, message: el.validationMessage }; });
  ok(validity.flag && validity.message === 'Choose a date on or before 04/20/2026.', 'and one after max');
  await page.evaluate(() => { document.getElementById('limited').isDateDisabled = (d) => [0, 6].includes(new Date(`${d}T00:00Z`).getUTCDay()); });
  await clearAndType('limited', '03142026');
  validity = await page.evaluate(() => { const el = document.getElementById('limited'); return { flag: el.validity.customError, message: el.validationMessage }; });
  ok(validity.flag && validity.message === 'That day is not available.', 'a typed day that cannot be chosen is reported');
  await clickButton('limited');
  ok((await shadow('limited', (root) => ['2026-03-14', '2026-03-16'].map((d) => root.querySelector(`td[data-date="${d}"]`).getAttribute('aria-disabled')).join())) === 'true,', 'isDateDisabled turns days off in the calendar');
  await key('Escape');
  await clearAndType('limited', '');
  validity = await page.evaluate(() => { const el = document.getElementById('limited'); return { flag: el.validity.valueMissing, message: el.validationMessage }; });
  ok(validity.flag && validity.message === 'Please enter a date.', 'an empty required date is reported from the start, like a native input');

  // --- languages: the field's own, never the browser's
  ok((await page.evaluate(() => [navigator.language, Intl.DateTimeFormat().resolvedOptions().locale].join())) === 'de-DE,de-DE', 'the browser itself speaks German');
  ok((await shadow('mx', (root) => root.querySelector('.input').placeholder)) === 'dd/mm/aaaa', 'es-MX, from the closest lang: dd/mm/aaaa');
  ok((await axNode('mx', '.affix'))?.name === 'Elegir fecha', 'with the Spanish texts');
  await clearAndType('mx', '15032026');
  ok((await text('mx')) === '15/03/2026' && (await prop('mx', 'value')) === '2026-03-15', 'Spanish order when typing');
  await clickButton('mx');
  const mx = await shadow('mx', (root) => ({ first: root.querySelector('th').getAttribute('abbr'), title: root.querySelector('.title').textContent.trim(), day: root.querySelector('td[data-date="2026-03-15"]').getAttribute('aria-label'), nav: root.querySelector('.nav').getAttribute('aria-label') }));
  ok(mx.first === 'domingo' && mx.title === 'Marzo de 2026', `es-MX starts the week on Sunday (${mx.first}, ${mx.title})`);
  ok(mx.day === 'domingo, 15 de marzo de 2026' && mx.nav === 'Año anterior', `days and buttons speak Spanish (${mx.day})`);
  await key('Escape');
  await clickButton('es');
  ok((await shadow('es', (root) => root.querySelector('th').getAttribute('abbr'))) === 'lunes', 'es-ES starts it on Monday');
  await key('Home');
  ok((await focused()).inner === '2026-03-16', 'and Home goes to that Monday');
  await key('End');
  ok((await focused()).inner === '2026-03-22', 'End to the Sunday after it');
  await key('Escape');
  ok((await shadow('us', (root) => root.querySelector('.input').placeholder)) === 'mm/dd/yyyy', 'the locale attribute wins over the lang around it');
  await page.evaluate(() => { document.getElementById('wrap-mx').lang = 'es-ES'; });
  await wait(60);
  await clickButton('mx');
  ok((await shadow('mx', (root) => root.querySelector('th').getAttribute('abbr'))) === 'lunes', 'a lang that changes later is followed');
  await key('Escape');
  await page.evaluate(() => { document.getElementById('wrap-mx').lang = 'es-MX'; });
  const orphan = await page.evaluate(async () => {
    document.documentElement.removeAttribute('lang');
    const el = document.createElement('select-lab-date');
    el.value = '2026-03-15';
    document.body.append(el);
    await el.updateComplete;
    const shown = el.shadowRoot.querySelector('.input').value;
    el.remove();
    document.documentElement.lang = 'en';
    return shown;
  });
  ok(orphan === '03/15/2026', `without any lang it formats as en-US, not as the browser's German (${orphan})`);

  // --- which day is today depends on the time zone
  const todayIn = async (id) => {
    await clickButton(id);
    const day = await shadow(id, (root) => root.querySelector('[aria-current=date]')?.dataset.date);
    await key('Escape');
    return day;
  };
  await page.evaluate(() => window.setNow(Date.UTC(2026, 2, 8, 6, 30)));
  const zones = [await todayIn('z-mx'), await todayIn('z-cj'), await todayIn('z-md'), await todayIn('z-bad')];
  ok(zones.join() === '2026-03-08,2026-03-07,2026-03-08,2026-03-08', `at 06:30 UTC on 8 March it is the 8th in Mexico City and Madrid, the 7th in Ciudad Juárez (${zones})`);
  await page.evaluate(() => window.setNow(Date.UTC(2026, 10, 1, 6, 30)));
  ok((await todayIn('z-cj')) === '2026-11-01', 'on the night daylight time ends, Ciudad Juárez is still on daylight time');
  await page.evaluate((now) => window.setNow(now), NOW);
  await events();

  // --- days available from the server, a month at a time
  await page.evaluate(() => {
    window.calls = [];
    window.aborted = [];
    window.pending = {};
    document.getElementById('slots').availability = ({ month, from, to, signal }) => {
      window.calls.push({ month, from, to });
      signal.addEventListener('abort', () => window.aborted.push(month));
      return new Promise((resolve, reject) => { window.pending[month] = { resolve, reject }; });
    };
  });
  const settle = (month, days) => page.evaluate((month, days) => (days ? window.pending[month].resolve(days) : window.pending[month].reject(new Error('500'))), month, days).then(() => wait(60));
  const months = () => page.evaluate(() => window.calls.map((c) => c.month).join());
  await clickButton('slots');
  ok((await months()) === '2026-03,2026-04', 'opening asks for the month on screen and the next one ahead of time');
  ok(JSON.stringify(await page.evaluate(() => window.calls[0])) === '{"month":"2026-03","from":"2026-03-01","to":"2026-03-31"}', 'each request says which days it covers');
  let grid = await shadow('slots', (root) => ({ busy: root.querySelector('[role=grid]').getAttribute('aria-busy'), off: root.querySelectorAll('td[data-date][aria-disabled=true]').length }));
  ok(grid.busy === 'true' && grid.off === 31 && (await status('slots')) === 'Loading the available days…', 'while it loads, the grid says so and no day can be chosen');
  await axe('available days loading');
  await settle('2026-03', ['2026-03-20', '2026-03-25']);
  ok((await enabledDays('slots')).join() === '2026-03-20,2026-03-25', 'only the days that came back can be chosen');
  ok((await shadow('slots', (root) => root.querySelector('[role=grid]').getAttribute('aria-busy'))) === null && (await status('slots')) === '', 'and the grid is no longer busy');
  ok((await shadow('slots', (root) => root.querySelectorAll('.day.available').length)) === 2, 'the available days carry their mark');
  await key('PageDown');
  await key('PageDown');
  await key('PageDown');
  ok((await months()) === '2026-03,2026-04,2026-05,2026-06,2026-07', 'paging fast asks for each month it lands on');
  ok((await page.evaluate(() => window.aborted.join())) === '2026-04,2026-05', 'and cancels the months the user already left');
  await settle('2026-06', ['2026-06-10']);
  ok((await enabledDays('slots')).join() === '2026-06-10', 'the month on screen shows its days');
  for (let i = 0; i < 3; i++) await key('PageUp');
  ok((await page.evaluate(() => window.calls.filter((c) => c.month === '2026-03').length)) === 1, 'a month already loaded is not asked again');
  ok((await enabledDays('slots')).join() === '2026-03-20,2026-03-25', 'it comes from the cache at once');
  await key('PageDown');
  await settle('2026-04', null);
  ok((await status('slots')).startsWith('Could not load the available days') && (await shadow('slots', (root) => !!root.querySelector('.retry'))), 'a failure shows the message and a retry button');
  ok((await enabledDays('slots')).length === 0, 'and no day of that month can be chosen');
  await axe('available days failed');
  await shadow('slots', (root) => root.querySelector('.retry').click());
  await wait(60);
  ok((await page.evaluate(() => window.calls.at(-1).month)) === '2026-04', 'the button asks again');
  await settle('2026-04', ['2026-04-02']);
  ok((await enabledDays('slots')).join() === '2026-04-02', 'and the days appear');
  await key('PageUp');
  await page.evaluate(() => document.getElementById('slots').refreshAvailability());
  await wait(60);
  ok((await page.evaluate(() => window.calls.filter((c) => c.month === '2026-03').length)) === 2, 'refreshAvailability() forgets the cache and asks again');
  await settle('2026-03', null);
  await key('Escape');
  await clickButton('slots');
  ok((await page.evaluate(() => window.calls.filter((c) => c.month === '2026-03').length)) === 3, 'reopening after a failure retries, like the select');
  await settle('2026-03', ['2026-03-20', '2026-03-25']);
  await clickDay('slots', '2026-03-21');
  ok((await prop('slots', 'value')) === '' && (await isOpen('slots')), 'clicking a day that is not available does nothing');
  await clickDay('slots', '2026-03-25');
  ok((await prop('slots', 'value')) === '2026-03-25', 'an available day can be chosen');
  await page.evaluate(() => { document.getElementById('slots').value = '2026-03-21'; });
  await wait(60);
  validity = await page.evaluate(() => { const el = document.getElementById('slots'); return { flag: el.validity.customError, message: el.validationMessage }; });
  ok(validity.flag && validity.message === 'That day is not available.', 'a value on a day that is not available is invalid');
  await page.evaluate(() => { window.aborted = []; document.getElementById('slots').refreshAvailability(); });
  await wait(60);
  const asked = await page.evaluate(() => window.calls.length);
  await page.evaluate(() => {
    window.slots = document.getElementById('slots');
    window.slotsPlace = [window.slots.parentNode, window.slots.nextSibling];
    window.slots.remove();
  });
  ok((await page.evaluate(() => window.aborted.join())) === '2026-03', 'a field taken off the page cancels the request in flight');
  await page.evaluate(() => window.slotsPlace[0].insertBefore(window.slots, window.slotsPlace[1]));
  await wait(60);
  ok((await page.evaluate((from) => window.calls.slice(from).map((c) => c.month).join(), asked)) === '2026-03', 'and asks again when it comes back');
  await settle('2026-03', ['2026-03-20', '2026-03-25']);
  ok((await page.evaluate(() => document.getElementById('slots').validationMessage)) === 'That day is not available.', 'with the same answer as before');

  // --- the calendar in the page, for the booking page (decision 268)
  await page.evaluate(() => {
    document.getElementById('booking').availability = ({ month }) => (month === '2026-03' ? ['2026-03-19', '2026-03-26'] : []);
  });
  await wait(80);
  const inline = await shadow('booking', (root) => ({ box: !!root.querySelector('.input'), role: root.querySelector('.calendar').getAttribute('role'), name: root.querySelector('.calendar').getAttribute('aria-label') }));
  ok(!inline.box && inline.role === 'group' && inline.name === 'Booking day', 'inline shows a named calendar in the page, without the box');
  await axe('inline calendar');
  await page.click('label[for="booking"]');
  await wait(60);
  f = await focused();
  ok(f.host === 'booking' && f.inner === '2026-03-18', 'its <label> focuses the day');
  await key('ArrowRight');
  await key('Enter');
  ok((await prop('booking', 'value')) === '2026-03-19' && (await shadow('booking', (root) => !!root.querySelector('.calendar'))), 'Enter chooses the day and the calendar stays');
  ok((await events()).some((e) => e.id === 'booking' && e.type === 'change' && e.value === '2026-03-19'), 'and reports the change');
  await key('Tab');
  ok((await focused()).host === 'after', 'Tab leaves an inline calendar: it is not a dialog');

  // --- disabled and read-only
  await clickButton('locked');
  ok(!(await isOpen('locked')) && (await shadow('locked', (root) => root.querySelector('.input').disabled && root.querySelector('.affix').disabled)), 'a disabled field does not open, and its box and button are disabled');
  ok((await page.evaluate(() => document.getElementById('locked').willValidate)) === false, 'and it is left out of validation');
  await clickButton('fixed');
  ok(!(await isOpen('fixed')) && (await shadow('fixed', (root) => root.querySelector('.input').readOnly)) && (await text('fixed')) === '03/03/2026', 'a read-only field shows its value and does not open');

  // --- dark
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.evaluate(() => { document.body.style.background = '#18181b'; document.body.style.color = '#f4f4f5'; });
  await wait(60);
  await axe('every date field closed, dark');
  await clickButton('period');
  await clickDay('period', '2026-03-12');
  await axe('range half chosen, dark');
  ok((await shadow('period', (root) => getComputedStyle(root.querySelector('.calendar')).backgroundColor)) === 'rgb(24, 24, 27)', 'the calendar follows the dark theme');
  await key('Escape');
  await clickButton('slots');
  await axe('available days, dark');
  await key('Escape');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);

  ok(errors.length === 0, 'no runtime errors');
  console.log(`\nDate field OK — ${pass} checks passed.`);
} catch (e) {
  console.error('\n✗ ' + e.message);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
