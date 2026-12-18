export type LoadState = 'loading' | 'ready' | 'error';

export interface LoadEntry<V> {
  state: LoadState;
  value?: V;
  error?: unknown;
}

interface Entry<V> extends LoadEntry<V> {
  abort?: AbortController;
}

export type KeyedLoad<V> = (key: string, signal: AbortSignal) => Promise<V> | V;

/**
 * Loads one value per key — a month of availability — with what a list needs from its
 * pages: a cache, the state of each key, cancelling what is no longer wanted, and a retry
 * after a failure. A failure stays until `retry()`, so it can be shown with a button.
 */
export class KeyedLoader<V> {
  private load: KeyedLoad<V>;
  private onChange: () => void;
  private limit: number;
  private entries = new Map<string, Entry<V>>();

  constructor(load: KeyedLoad<V>, onChange: () => void, limit = 24) {
    this.load = load;
    this.onChange = onChange;
    this.limit = limit;
  }

  get(key: string): LoadEntry<V> | undefined {
    return this.entries.get(key);
  }

  /** Starts loading `key` unless it is cached, loading or failed. */
  request(key: string) {
    if (this.entries.has(key)) return;
    const abort = new AbortController();
    const entry: Entry<V> = { state: 'loading', abort };
    this.entries.set(key, entry);
    this.trim();
    const settle = (patch: Partial<Entry<V>>) => {
      // a cancelled or cleared load never overwrites what came after it
      if (this.entries.get(key) !== entry) return;
      Object.assign(entry, patch, { abort: undefined });
      this.onChange();
    };
    let result: Promise<V>;
    try {
      result = Promise.resolve(this.load(key, abort.signal));
    } catch (error) {
      result = Promise.reject(error);
    }
    result.then(
      (value) => settle({ state: 'ready', value }),
      (error) => settle({ state: 'error', error })
    );
  }

  retry(key: string) {
    if (this.entries.get(key)?.state !== 'error') return;
    this.entries.delete(key);
    this.request(key);
    this.onChange();
  }

  /** Cancels every load in flight whose key is not in `keys`: the user moved on before it came back. */
  keep(keys: string[]) {
    for (const [key, entry] of this.entries) {
      if (entry.abort && !keys.includes(key)) {
        entry.abort.abort();
        this.entries.delete(key);
      }
    }
  }

  /** Forgets everything, as when the source changes; loads in flight are cancelled. */
  clear() {
    this.keep([]);
    this.entries.clear();
  }

  /** Drops the oldest settled keys past the limit; loads in flight stay. */
  private trim() {
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= this.limit) return;
      if (!entry.abort) this.entries.delete(key);
    }
  }
}
