import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import { closeRedis } from './close-redis';

/** Lua: delete the key only if it still holds our token (safe release). */
const RELEASE_SCRIPT = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
else
  return 0
end`;

export const WORKER_HEARTBEAT_KEY = 'worker:heartbeat';

/**
 * A command that cannot be answered fails, and soon. ioredis would keep it until Redis comes
 * back, and the rate limiter runs one before every request: with Redis away every page waited,
 * the ones that need only Postgres included. (BullMQ asks for the opposite in a worker, which
 * has a connection of its own.)
 */
const FAIL_FAST = {
  enableOfflineQueue: false,
  // Not sent again later either: by then the caller has been told that it failed.
  autoResendUnfulfilledCommands: false,
  connectTimeout: 2_000,
  // For a Redis that holds the connection open and says nothing.
  commandTimeout: 1_000,
};

@Injectable()
export class RedisService implements OnApplicationShutdown {
  readonly client: Redis;

  constructor(url: string) {
    this.client = new Redis(url, FAIL_FAST);
    // Without a listener an emitted 'error' takes the process down. ioredis keeps
    // reconnecting by itself, and /health is what reports the outage.
    this.client.on('error', () => undefined);
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Acquire a short-lived lock. Returns a release token, or null if the lock is
   * already held. Serializes concurrent booking attempts on the same slot so the
   * loser gets a clean 409 instead of racing the DB exclusion constraint.
   */
  async acquireLock(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    const res = await this.client.set(key, token, 'PX', ttlMs, 'NX');
    return res === 'OK' ? token : null;
  }

  /** A lock that cannot be released runs out by itself, and the work it covered is done. */
  async releaseLock(key: string, token: string): Promise<void> {
    await this.client.eval(RELEASE_SCRIPT, 1, key, token).catch(() => undefined);
  }

  /** Read the worker heartbeat timestamp (ms epoch), or null if absent/down. */
  async workerHeartbeat(): Promise<number | null> {
    const v = await this.client.get(WORKER_HEARTBEAT_KEY).catch(() => null);
    return v ? Number(v) : null;
  }

  /** Not `onModuleDestroy`: that runs while requests are still being answered. */
  async onApplicationShutdown(): Promise<void> {
    await closeRedis(this.client);
  }
}
