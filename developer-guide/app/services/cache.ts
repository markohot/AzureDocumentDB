/**
 * Simple in-memory cache for DocumentDB query results
 *
 * Production should use Redis or similar for distributed caching
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  hits: number;
}

class Cache {
  private store: Map<string, CacheEntry<any>>;
  private maxSize: number;
  private ttl: number; // Time to live in milliseconds

  constructor(maxSize: number = 100, ttlMinutes: number = 5) {
    this.store = new Map();
    this.maxSize = maxSize;
    this.ttl = ttlMinutes * 60 * 1000;
  }

  /**
   * Generate cache key from query parameters
   */
  generateKey(collection: string, operation: string, params: any): string {
    return `${collection}:${operation}:${JSON.stringify(params)}`;
  }

  /**
   * Get cached data if valid
   */
  get<T>(key: string): T | null {
    const entry = this.store.get(key);

    if (!entry) {
      return null;
    }

    // Check if expired
    if (Date.now() - entry.timestamp > this.ttl) {
      this.store.delete(key);
      return null;
    }

    // Update hit count
    entry.hits++;
    return entry.data;
  }

  /**
   * Set cache entry
   */
  set<T>(key: string, data: T): void {
    // If at max size, remove least recently used
    if (this.store.size >= this.maxSize) {
      this.evictLRU();
    }

    this.store.set(key, {
      data,
      timestamp: Date.now(),
      hits: 0
    });
  }

  /**
   * Evict least recently used entry
   */
  private evictLRU(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, entry] of this.store.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.store.delete(oldestKey);
    }
  }

  /**
   * Clear entire cache
   */
  clear(): void {
    this.store.clear();
  }

  /**
   * Clear entries for a specific collection
   */
  clearCollection(collection: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(`${collection}:`)) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    size: number;
    maxSize: number;
    hitRate: number;
    topKeys: Array<{ key: string; hits: number }>;
  } {
    let totalHits = 0;
    const keyHits: Array<{ key: string; hits: number }> = [];

    for (const [key, entry] of this.store.entries()) {
      totalHits += entry.hits;
      keyHits.push({ key, hits: entry.hits });
    }

    keyHits.sort((a, b) => b.hits - a.hits);

    return {
      size: this.store.size,
      maxSize: this.maxSize,
      hitRate: this.store.size > 0 ? totalHits / this.store.size : 0,
      topKeys: keyHits.slice(0, 5)
    };
  }
}

// Export singleton instance
export const cache = new Cache(100, 5); // 100 entries, 5 minute TTL

/**
 * Decorator for caching async functions
 */
export function withCache<_T extends (...args: any[]) => Promise<any>>(
  collection: string,
  operation: string
) {
  return function(_target: any, _propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;

    descriptor.value = async function(...args: any[]) {
      const cacheKey = cache.generateKey(collection, operation, args);

      // Check cache first
      const cached = cache.get(cacheKey);
      if (cached !== null) {
        console.log(`Cache hit: ${cacheKey}`);
        return cached;
      }

      // Call original method
      console.log(`Cache miss: ${cacheKey}`);
      const result = await originalMethod.apply(this, args);

      // Store in cache
      cache.set(cacheKey, result);

      return result;
    };

    return descriptor;
  };
}