import { Inject, Injectable, type ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ThrottlerGuard, type ThrottlerRequest } from '@nestjs/throttler';
import type { Request } from 'express';
import { CLIENT_ADDRESS_HEADER, verifyClientAddress } from '@booking/shared/server';
import { CONFIG, type AppConfig } from '../config/config';
import { AuthGuard, readHostToken } from './auth.guard';

/** Requests per minute one host may make to one of their own routes. */
export const HOST_RATE_LIMIT = 300;

/**
 * Counts a signed-in host as themselves, and a visitor by their own address.
 *
 * The web app renders the dashboard on its server, so every host reaches this API from the
 * same address. Counted by that, one busy host closes the dashboard for all the others.
 *
 * Only routes behind AuthGuard count this way, and only when the token verifies. Sign-up,
 * login and the public booking routes count per visitor, whatever token the request carries, and
 * the visitor's address counts only when the web server signed it.
 */
@Injectable()
export class HostThrottlerGuard extends ThrottlerGuard {
  @Inject(CONFIG) private readonly config!: AppConfig;

  protected override handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const hostId = this.hostId(props.context);
    if (!hostId) return super.handleRequest(props);
    return super.handleRequest({
      ...props,
      limit: HOST_RATE_LIMIT,
      getTracker: () => Promise.resolve(`host:${hostId}`),
    });
  }

  protected override getTracker(request: Request): Promise<string> {
    const vouched = verifyClientAddress(
      request.headers[CLIENT_ADDRESS_HEADER],
      this.config.authSecret,
    );
    return super.getTracker(vouched ? { ip: vouched } : request);
  }

  private hostId(context: ExecutionContext): string | null {
    const guards = this.reflector.getAllAndMerge<unknown[]>(GUARDS_METADATA, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!guards.includes(AuthGuard)) return null;
    const { authorization } = context.switchToHttp().getRequest<Request>().headers;
    return readHostToken(authorization, this.config.authSecret)?.sub ?? null;
  }
}
