// Every field inside a real <form>: what reaches FormData, form.reset(), a disabled <fieldset>,
// the state the browser restores on a back navigation, and how `required` reports.
//   node tests/form-check.mjs
import puppeteer from 'puppeteer-core';
import { serveFields } from './fixtures/fields-server.mjs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

let pass = 0;
const ok = (c, m) => { if (!c) throw new Error('FAILED: ' + m); console.log('  ✓ ' + m); pass++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await serveFields();
// Without the back-forward cache, going back reloads the page and the browser restores each field.
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--disable-features=BackForwardCache'] });
const page = await browser.newPage();
await page.setViewport({ width: 900, height: 1400 });
const errors = [];
page.on('pageerror', (e) => errors.push('' + e));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/i.test(m.text())) errors.push(m.text()); });

const formData = () => page.evaluate(() => Array.from(new FormData(document.getElementById('form')), ([k, v]) => `${k}=${v}`).join('&'));
const values = (ids) => page.evaluate((ids) => ids.map((id) => JSON.stringify(document.getElementById(id).value)).join(' '), ids);
const setValues = (map) => page.evaluate((map) => { for (const [id, value] of Object.entries(map)) document.getElementById(id).value = value; }, map).then(() => wait(60));
const validity = (id) => page.evaluate((id) => { const el = document.getElementById(id); return { missing: el.validity.valueMissing, valid: el.checkValidity(), message: el.validationMessage }; }, id);
const shadow = (id, fn) => page.evaluate((id, source) => new Function('root', 'el', `return (${source})(root, el)`)(document.getElementById(id).shadowRoot, document.getElementById(id)), id, fn.toString());
const ready = () => page.waitForFunction(() => document.querySelectorAll('select-lab, select-lab-multi, select-lab-date').length === 10 && !!document.getElementById('date-in-group').shadowRoot?.querySelector('.input'), { timeout: 5000 });
const INITIAL = 'preset=b&due=2026-03-10&period=&due_required=&date_in_group=2026-05-01';

try {
  await page.goto(`${server.origin}/forms.html`, { waitUntil: 'load', timeout: 15000 });
  await ready();
  await wait(80);

  // --- what reaches the form
  ok((await formData()) === INITIAL, `values from attributes reach the form from the start (${await formData()})`);
  await setValues({ client: 'a', tags: ['a', 'c'], period: '2026-03-01/2026-03-31' });
  ok((await formData()) === 'client=a&preset=b&tags=a&tags=c&due=2026-03-10&period=2026-03-01/2026-03-31&due_required=&date_in_group=2026-05-01', 'values set by code reach the form (1.0 sent only what the user chose)');

  // --- required: the selects keep 1.0's behaviour, the date behaves like a native input
  let v = await validity('needed');
  ok(!v.missing && v.valid, 'an empty required select stays valid until the user touches it, as in 1.0');
  await shadow('needed-many', (root) => root.querySelector('.control').click());
  await wait(80);
  await shadow('needed-many', (root) => root.querySelector('.option').click());
  await wait(60);
  ok((await validity('needed-many')).valid, 'choosing a value keeps it valid');
  await shadow('needed-many', (root) => root.querySelector('.chip-x').click());
  await wait(60);
  v = await validity('needed-many');
  ok(v.missing && v.message === 'Please select a value.', 'removing the last value makes it report valueMissing');
  await page.keyboard.press('Escape');
  await setValues({ 'needed-many': ['b'] });
  ok((await validity('needed-many')).valid, 'once touched, its validity follows a value set by code (1.0 kept the old one until the next choice)');
  await setValues({ 'needed-many': [] });
  ok((await validity('needed-many')).missing, 'also when code empties it');
  v = await validity('due-required');
  ok(v.missing && v.message === 'Please enter a date.', 'an empty required date is invalid from the start, like a native input');
  ok(!(await page.evaluate(() => document.getElementById('form').checkValidity())), 'and the form says so');

  // --- form.reset()
  await setValues({ preset: 'c', due: '2026-04-04', 'in-group': 'b', 'date-in-group': '2026-06-06' });
  await page.click('#reset-button');
  await wait(80);
  ok((await values(['client', 'preset', 'tags', 'needed-many', 'due', 'period', 'in-group', 'date-in-group'])) === 'null "b" [] [] "2026-03-10" "" null "2026-05-01"', 'the reset button brings every field back to its attribute, or empty');
  ok((await formData()) === INITIAL, 'and the form sends what it sent at first');
  ok((await validity('needed-many')).valid, 'a reset select is untouched again, so its empty required value is valid');
  ok((await shadow('due', (root) => root.querySelector('.input').value)) === '03/10/2026' && (await shadow('period', (root) => root.querySelector('.input').value)) === '', 'the date boxes show the reset values');
  ok((await shadow('preset', (root) => root.querySelector('.value').textContent.trim())) === 'Beta', 'the select shows the name of its reset value');
  await setValues({ client: 'b' });
  await page.evaluate(() => document.getElementById('form').reset());
  await wait(60);
  ok((await values(['client'])) === 'null', 'form.reset() from code does the same');

  // --- a disabled <fieldset>
  await shadow('in-group', (root) => root.querySelector('.control').click());
  await wait(80);
  ok(await page.evaluate(() => document.getElementById('in-group').open), 'the select in the group opens');
  await page.evaluate(() => { document.getElementById('group').disabled = true; });
  await wait(80);
  const off = await page.evaluate(() => {
    const select = document.getElementById('in-group');
    const date = document.getElementById('date-in-group');
    const control = select.shadowRoot.querySelector('.control');
    return {
      matches: select.matches(':disabled') && date.matches(':disabled'),
      open: select.open,
      tabindex: control.getAttribute('tabindex'),
      aria: control.getAttribute('aria-disabled'),
      box: date.shadowRoot.querySelector('.input').disabled && date.shadowRoot.querySelector('.affix').disabled,
      opacity: getComputedStyle(select).opacity,
    };
  });
  ok(off.matches && !off.open, 'disabling the fieldset disables both fields and closes the open list');
  ok(off.tabindex === '-1' && off.aria === 'true' && off.box, 'neither can be focused or used');
  ok(off.opacity === '0.6', 'and they look disabled');
  await shadow('in-group', (root) => root.querySelector('.control').click());
  await wait(60);
  ok(!(await page.evaluate(() => document.getElementById('in-group').open)), 'a click does not open the disabled select');
  ok(!(await formData()).includes('date_in_group'), 'the browser leaves them out of the form');
  await page.evaluate(() => { document.getElementById('group').disabled = false; });
  await wait(80);
  await shadow('in-group', (root) => root.querySelector('.control').click());
  await wait(80);
  ok(await page.evaluate(() => document.getElementById('in-group').open), 'enabling the fieldset brings them back');
  ok((await formData()).includes('date_in_group=2026-05-01'), 'and into the form');
  await page.keyboard.press('Escape');

  // --- going back to the page restores what the user left in it
  await setValues({ client: 'c', tags: ['b'], due: '2026-07-04', period: '2026-07-01/2026-07-15', 'in-group': 'a' });
  const before = await formData();
  await page.evaluate(() => { window.sameDocument = true; });
  await page.goto(`${server.origin}/away`, { waitUntil: 'load' });
  await page.goBack({ waitUntil: 'load' });
  await ready();
  await wait(120);
  ok(!(await page.evaluate(() => window.sameDocument)), 'going back loads the page again: the values below come from the browser, not from memory');
  ok((await values(['client', 'tags', 'due', 'period', 'in-group'])) === '"c" ["b"] "2026-07-04" "2026-07-01/2026-07-15" "a"', `the browser restores each field after a back navigation (${await values(['client', 'tags', 'due', 'period', 'in-group'])})`);
  ok((await formData()) === before, 'and the form sends the same as before leaving');
  ok((await shadow('due', (root) => root.querySelector('.input').value)) === '07/04/2026' && (await shadow('client', (root) => root.querySelector('.value').textContent.trim())) === 'Gamma', 'with the date and the name shown');

  ok(errors.length === 0, 'no runtime errors');
  console.log(`\nForms OK — ${pass} checks passed.`);
} catch (e) {
  console.error('\n✗ ' + e.message);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
