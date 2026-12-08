import { env } from './env.js';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryStore = new Map<string, MemoryEntry>();

function pruneExpired(key: string): MemoryEntry | null {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry;
}

async function upstashCommand<T>(command: Array<string | number>): Promise<T | null> {
  if (!env.upstashUrl || !env.upstashToken) return null;
  try {
    const res = await fetch(env.upstashUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.upstashToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result: T };
    return data.result;
  } catch {
    return null;
  }
}

export const cache = {
  isRedisConfigured(): boolean {
    return Boolean(env.upstashUrl && env.upstashToken);
  },

  async ping(): Promise<boolean> {
    if (!this.isRedisConfigured()) return true;
    const pong = await upstashCommand<string>(['PING']);
    return pong === 'PONG';
  },

  async getJson<T>(key: string): Promise<T | null> {
    if (this.isRedisConfigured()) {
      const raw = await upstashCommand<string | null>(['GET', key]);
      if (raw) {
        try {
          return JSON.parse(raw) as T;
        } catch {
          return null;
        }
      }
      return null;
    }
    const entry = pruneExpired(key);
    if (!entry) return null;
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return null;
    }
  },

  async setJson(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.isRedisConfigured()) {
      await upstashCommand(['SET', key, serialized, 'EX', ttlSeconds]);
      return;
    }
    memoryStore.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  },

  async delPrefix(prefix: string): Promise<void> {
    for (const key of memoryStore.keys()) {
      if (key.startsWith(prefix)) {
        memoryStore.delete(key);
      }
    }
    if (this.isRedisConfigured()) {
      let cursor = '0';
      do {
        const scanResult = await upstashCommand<[string, string[]]>(['SCAN', cursor, 'MATCH', `${prefix}*`, 'COUNT', 100]);
        if (!scanResult || !Array.isArray(scanResult) || scanResult.length < 2) break;
        cursor = String(scanResult[0]);
        const keys = scanResult[1];
        if (Array.isArray(keys) && keys.length > 0) {
          await upstashCommand(['DEL', ...keys]);
        }
      } while (cursor !== '0');
    }
  },

  async incrementWindow(key: string, windowSeconds: number): Promise<number> {
    if (this.isRedisConfigured()) {
      const count = await upstashCommand<number>(['INCR', key]);
      if (count === 1) {
        await upstashCommand(['EXPIRE', key, windowSeconds]);
      }
      if (typeof count === 'number') return count;
    }
    const now = Date.now();
    const existing = pruneExpired(key);
    if (!existing) {
      memoryStore.set(key, {
        value: '1',
        expiresAt: now + windowSeconds * 1000,
      });
      return 1;
    }
    const next = Number(existing.value || '0') + 1;
    memoryStore.set(key, {
      value: String(next),
      expiresAt: existing.expiresAt,
    });
    return next;
  },
};
