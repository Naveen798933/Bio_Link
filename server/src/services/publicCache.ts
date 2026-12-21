interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;
  private generation = 0;
  private hits = 0;
  private misses = 0;
  private coalescedHits = 0;

  constructor(maxEntries = 250) {
    this.maxEntries = maxEntries;
  }

  async getOrSet<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>
  ): Promise<T> {
    const now = Date.now();
    const existing = this.store.get(key);
    if (existing && existing.expiresAt > now) {
      this.hits += 1;
      return existing.value as T;
    }

    const pending = this.inFlight.get(key);
    if (pending) {
      this.coalescedHits += 1;
      return pending as Promise<T>;
    }

    this.misses += 1;
    const startGeneration = this.generation;
    const promise = Promise.resolve()
      .then(() => loader())
      .then((fresh) => {
        // Guard against writing stale reads if cache was invalidated while in flight
        if (this.generation === startGeneration) {
          const writeNow = Date.now();
          if (this.store.size >= this.maxEntries) {
            for (const [k, v] of this.store.entries()) {
              if (v.expiresAt <= writeNow) this.store.delete(k);
            }
            if (this.store.size >= this.maxEntries) {
              const oldestKey = this.store.keys().next().value;
              if (oldestKey) this.store.delete(oldestKey);
            }
          }
          this.store.set(key, { value: fresh, expiresAt: writeNow + ttlMs });
        }
        return fresh;
      })
      .finally(() => {
        // Do not remove a newer loader started after invalidation.
        if (this.inFlight.get(key) === promise) this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  invalidate(prefix?: string): void {
    this.generation += 1;
    if (!prefix) {
      this.store.clear();
      this.inFlight.clear();
      return;
    }
    for (const key of this.inFlight.keys()) {
      if (key.startsWith(prefix)) this.inFlight.delete(key);
    }
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  stats() {
    const now = Date.now();
    let activeEntries = 0;
    for (const v of this.store.values()) {
      if (v.expiresAt > now) activeEntries += 1;
    }
    return {
      activeEntries,
      inFlightKeys: this.inFlight.size,
      hits: this.hits,
      misses: this.misses,
      coalescedHits: this.coalescedHits,
    };
  }
}

const sharedPublicCache = new TtlCache(250);

function isCacheDisabled(): boolean {
  if (process.env.DISABLE_PUBLIC_CACHE === 'false') return false;
  return process.env.NODE_ENV === 'test' || process.env.DISABLE_PUBLIC_CACHE === 'true';
}

/**
 * Lightweight bounded in-memory TTL cache with concurrent request deduplication
 * strictly for public, unpersonalized endpoints.
 */
export async function getOrSetPublicCache<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  if (isCacheDisabled()) {
    return loader();
  }
  return sharedPublicCache.getOrSet(key, ttlMs, loader);
}

export function invalidatePublicCache(prefix?: string): void {
  sharedPublicCache.invalidate(prefix);
}

export function getPublicCacheStats() {
  return sharedPublicCache.stats();
}
