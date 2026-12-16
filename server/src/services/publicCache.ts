interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;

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

    this.misses += 1;
    const fresh = await loader();
    if (this.store.size >= this.maxEntries) {
      for (const [k, v] of this.store.entries()) {
        if (v.expiresAt <= now) this.store.delete(k);
      }
      if (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey) this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value: fresh, expiresAt: now + ttlMs });
    return fresh;
  }

  invalidate(prefix?: string): void {
    if (!prefix) {
      this.store.clear();
      return;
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
      hits: this.hits,
      misses: this.misses,
    };
  }
}

const sharedPublicCache = new TtlCache(250);

function isCacheDisabled(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.DISABLE_PUBLIC_CACHE === 'true';
}

/**
 * Lightweight bounded in-memory TTL cache strictly for public, unpersonalized endpoints.
 * Never store per-user responses or private tokens in this cache.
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
