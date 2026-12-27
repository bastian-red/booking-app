import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import jwt from 'jsonwebtoken';
import type { Request } from 'express';
import { CONFIG, type AppConfig } from '../config/config';

export interface HostTokenPayload {
  /** Host user id. */
  sub: string;
  email: string;
}

export interface AuthedRequest extends Request {
  hostId: string;
  hostEmail: string;
}

/** The host behind an Authorization header, or null when the token does not verify. */
export function readHostToken(header: string | undefined, secret: string): HostTokenPayload | null {
  if (!header?.startsWith('Bearer ')) return null;
  try {
    const payload = jwt.verify(header.slice('Bearer '.length), secret, {
      algorithms: ['HS256'],
    }) as HostTokenPayload;
    return payload.sub ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Verifies the HS256 service token minted by the web app (signed with the shared
 * AUTH_SECRET) and attaches the host id to the request. The web app holds the
 * Auth.js session; it mints this short-lived token when calling the API.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (!req.headers.authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const payload = readHostToken(req.headers.authorization, this.config.authSecret);
    if (!payload) throw new UnauthorizedException('Invalid token');
    req.hostId = payload.sub;
    req.hostEmail = payload.email;
    return true;
  }
}
