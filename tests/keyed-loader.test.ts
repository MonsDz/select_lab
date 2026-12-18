import assert from 'node:assert';
import { KeyedLoader } from '../src/core/keyed-loader.ts';

let passed = 0;
const ok = (cond: boolean, msg: string) => {
  assert.ok(cond, msg);
  console.log('  ✓ ' + msg);
  passed++;
};
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A source whose answers the test releases by hand, recording each call and each cancel. */
function manual() {
  const calls: string[] = [];
  const aborted: string[] = [];
  const pending = new Map<string, { resolve: (v: string) => void; reject: (e: unknown) => void }>();
  const load = (key: string, signal: AbortSignal) => {
    calls.push(key);
    signal.addEventListener('abort', () => aborted.push(key));
    return new Promise<string>((resolve, reject) => pending.set(key, { resolve, reject }));
  };
  return { calls, aborted, pending, load };
}

// Loading and the cache
{
  const src = manual();
  let changes = 0;
  const loader = new KeyedLoader(src.load, () => changes++);
  loader.request('2026-03');
  ok(loader.get('2026-03')?.state === 'loading' && changes === 0, 'a request starts loading');
  loader.request('2026-03');
  ok(src.calls.length === 1, 'asking again while it loads does not load twice');
  src.pending.get('2026-03')!.resolve('march');
  await tick();
  ok(loader.get('2026-03')?.state === 'ready' && loader.get('2026-03')?.value === 'march' && changes === 1, 'the answer is kept and reported once');
  loader.request('2026-03');
  ok(src.calls.length === 1, 'a key already loaded comes from the cache');
}

// Cancelling what the user left behind
{
  const src = manual();
  let changes = 0;
  const loader = new KeyedLoader(src.load, () => changes++);
  loader.request('2026-03');
  loader.request('2026-04');
  src.pending.get('2026-03')!.resolve('march');
  await tick();
  loader.keep(['2026-05']);
  ok(src.aborted.join() === '2026-04', 'keep() cancels the loads in flight that are no longer wanted');
  ok(loader.get('2026-04') === undefined && loader.get('2026-03')?.state === 'ready', 'and forgets them, but keeps what already loaded');
  const before = changes;
  src.pending.get('2026-04')!.resolve('late');
  await tick();
  ok(loader.get('2026-04') === undefined && changes === before, 'an answer that arrives after the cancel is ignored');
  loader.request('2026-04');
  ok(src.calls.filter((k) => k === '2026-04').length === 2, 'coming back to a cancelled key loads it again');
}

// Failures stay until retry()
{
  const src = manual();
  const loader = new KeyedLoader(src.load, () => {});
  loader.request('2026-03');
  src.pending.get('2026-03')!.reject(new Error('500'));
  await tick();
  ok(loader.get('2026-03')?.state === 'error' && (loader.get('2026-03')?.error as Error).message === '500', 'a failure is kept with its error');
  loader.request('2026-03');
  ok(src.calls.length === 1, 'and is not retried on its own');
  loader.retry('2026-03');
  ok(src.calls.length === 2 && loader.get('2026-03')?.state === 'loading', 'retry() loads it again');
  src.pending.get('2026-03')!.resolve('march');
  await tick();
  ok(loader.get('2026-03')?.state === 'ready', 'and the retry can succeed');
  loader.retry('2026-03');
  ok(src.calls.length === 2, 'retry() does nothing to a key that loaded');
}

// A source that throws at once, a cache with a limit, and clear()
{
  const loader = new KeyedLoader<string>(() => { throw new Error('sync'); }, () => {});
  loader.request('x');
  await tick();
  ok(loader.get('x')?.state === 'error', 'a source that throws right away is a failure, not a crash');
}
{
  const src = manual();
  const loader = new KeyedLoader(src.load, () => {}, 2);
  for (const key of ['a', 'b']) {
    loader.request(key);
    src.pending.get(key)!.resolve(key);
  }
  await tick();
  loader.request('c');
  ok(loader.get('a') === undefined && loader.get('b')?.state === 'ready' && loader.get('c')?.state === 'loading', 'past its limit the oldest settled key is dropped');
  loader.request('d');
  ok(loader.get('c')?.state === 'loading' && loader.get('d')?.state === 'loading', 'loads in flight are never dropped');
  loader.clear();
  ok(src.aborted.join() === 'c,d' && ['b', 'c', 'd'].every((k) => loader.get(k) === undefined), 'clear() cancels what is in flight and forgets everything');
}

console.log(`\nAll ${passed} loader assertions passed.`);
