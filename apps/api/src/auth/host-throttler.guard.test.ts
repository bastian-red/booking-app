import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UseGuards, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CLIENT_ADDRESS_HEADER, signClientAddress } from '@booking/shared/server';
import { ThrottlerStorageService, type ThrottlerModuleOptions } from '@nestjs/throttler';
import { Redis } from 'ioredis';
import jwt from 'jsonwebtoken';
import { throttlerOptions, type FallbackThrottlerStorage } from '../common/throttle';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { HOST_RATE_LIMIT, HostThrottlerGuard } from './host-throttler.guard';

const secret = 'test-secret-least-16-chars';
const IP_LIMIT = 3;

class PublicRoutes {
  list() {}
}
class HostRoutes {
  list() {}
}
UseGuards(AuthGuard)(HostRoutes);

const tokenFor = (sub: string, key = secret) => `Bearer ${jwt.sign({ sub }, key)}`;

describe('HostThrottlerGuard', () => {
  let storage: ThrottlerStorageService;
  let guard: HostThrottlerGuard;

  beforeEach(async () => {
    storage = new ThrottlerStorageService();
    guard = new HostThrottlerGuard([{ ttl: 60_000, limit: IP_LIMIT }], storage, new Reflector());
    Object.assign(guard, { config: { authSecret: secret } });
    await guard.onModuleInit();
  });
  afterEach(() => storage.onApplicationShutdown());

  // Everybody arrives from the web server's address.
  const call = (routes: typeof HostRoutes | typeof PublicRoutes, authorization?: string) =>
    guard.canActivate({
      getHandler: () => routes.prototype.list,
      getClass: () => routes,
      switchToHttp: () => ({
        getRequest: () => ({ ip: '10.0.0.1', headers: { authorization } }),
        getResponse: () => ({ header() {} }),
      }),
    } as unknown as ExecutionContext);
  const times = async (n: number, run: () => Promise<boolean>) => {
    for (let i = 0; i < n; i++) await run();
  };

  it('does not let one busy host use up the budget of another', async () => {
    await times(HOST_RATE_LIMIT, () => call(HostRoutes, tokenFor('ana')));
    await expect(call(HostRoutes, tokenFor('ana'))).rejects.toThrow();
    await expect(call(HostRoutes, tokenFor('ben'))).resolves.toBe(true);
  });

  it('counts a token that does not verify by its address', async () => {
    await times(IP_LIMIT, () => call(HostRoutes, tokenFor('ana', 'another-secret-16-chars')));
    await expect(call(HostRoutes, tokenFor('ben', 'another-secret-16-chars'))).rejects.toThrow();
  });

  it('keeps public routes per address, even with a valid token', async () => {
    await times(IP_LIMIT, () => call(PublicRoutes, tokenFor('ana')));
    await expect(call(PublicRoutes, tokenFor('ben'))).rejects.toThrow();
  });
});

/** The budgets the application uses. Nothing answers for Redis, so the guard counts by itself. */
describe('sign-in and sign-up', () => {
  let options: ThrottlerModuleOptions & { storage: FallbackThrottlerStorage };
  let guard: HostThrottlerGuard;

  beforeEach(async () => {
    const redis = new Redis({ lazyConnect: true, enableOfflineQueue: false });
    options = throttlerOptions(redis) as typeof options;
    guard = new HostThrottlerGuard(options, options.storage, new Reflector());
    Object.assign(guard, { config: { authSecret: secret } });
    await guard.onModuleInit();
  });
  afterEach(() => options.storage.onApplicationShutdown());

  /** How many requests in a row are answered before one is refused. */
  async function allowed(
    route: 'login' | 'signup',
    email: string,
    headers: Record<string, string>,
  ): Promise<number> {
    const context = {
      getHandler: () => AuthController.prototype[route],
      getClass: () => AuthController,
      switchToHttp: () => ({
        getRequest: () => ({ ip: '10.0.0.1', body: { email }, headers }),
        getResponse: () => ({ header() {} }),
      }),
    } as unknown as ExecutionContext;
    for (let n = 0; n < 100; n++) {
      try {
        await guard.canActivate(context);
      } catch {
        return n;
      }
    }
    return Infinity;
  }
  const from = (address: string) => ({
    [CLIENT_ADDRESS_HEADER]: signClientAddress(address, secret),
  });

  it('gives each visitor their own attempts', async () => {
    expect(await allowed('login', 'ana@x.co', from('198.51.100.1'))).toBe(10);
    expect(await allowed('login', 'ben@x.co', from('198.51.100.2'))).toBe(10);
    expect(await allowed('login', 'cat@x.co', from('198.51.100.1'))).toBe(0);
    expect(await allowed('signup', 'ana@x.co', from('198.51.100.1'))).toBe(10);
  });

  it('counts the sign-ins to one account from every address together', async () => {
    let total = 0;
    for (let n = 1; n <= 5; n++) {
      total += await allowed('login', n % 2 ? 'Ana@x.co ' : 'ana@x.co', from(`198.51.100.${n}`));
    }
    expect(total).toBe(20);
  });

  it('does not believe an address nobody signed', async () => {
    expect(await allowed('signup', 'ana@x.co', {})).toBe(10);
    const forged = { [CLIENT_ADDRESS_HEADER]: 'v1;198.51.100.7;1;AAAA' };
    expect(await allowed('signup', 'ana@x.co', forged)).toBe(0);
  });
});
