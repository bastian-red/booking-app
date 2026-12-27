import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { HostThrottlerGuard } from '../auth/host-throttler.guard';
import { PAGE_RATE_LIMIT, PublicController } from './public.controller';

const IP_LIMIT = 60;

describe('rate limit of the public routes', () => {
  let storage: ThrottlerStorageService;
  let guard: HostThrottlerGuard;

  beforeEach(async () => {
    storage = new ThrottlerStorageService();
    guard = new HostThrottlerGuard([{ ttl: 60_000, limit: IP_LIMIT }], storage, new Reflector());
    Object.assign(guard, { config: { authSecret: 'test-secret-least-16-chars' } });
    await guard.onModuleInit();
  });
  afterEach(() => storage.onApplicationShutdown());

  type Route = 'getEventType' | 'getBooking' | 'getSlots' | 'createBooking';

  /** How many requests from one address a route answers before it refuses. */
  async function allowed(route: Route): Promise<number> {
    const context = {
      getHandler: () => PublicController.prototype[route],
      getClass: () => PublicController,
      switchToHttp: () => ({
        getRequest: () => ({ ip: '10.0.0.1', headers: {} }),
        getResponse: () => ({ header() {} }),
      }),
    } as unknown as ExecutionContext;
    for (let n = 0; n <= PAGE_RATE_LIMIT.default.limit; n++) {
      try {
        await guard.canActivate(context);
      } catch {
        return n;
      }
    }
    return Infinity;
  }

  it.each(['getEventType', 'getBooking'] as const)(
    'lets the web server render pages for many guests: %s',
    async (route) => {
      expect(await allowed(route)).toBe(PAGE_RATE_LIMIT.default.limit);
    },
  );

  it.each(['getSlots', 'createBooking'] as const)('keeps the global limit: %s', async (route) => {
    expect(await allowed(route)).toBe(IP_LIMIT);
  });
});
