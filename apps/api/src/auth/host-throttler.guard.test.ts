import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UseGuards, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import jwt from 'jsonwebtoken';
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
