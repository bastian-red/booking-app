import jwt from 'jsonwebtoken';
import { authSecret } from './config';

/**
 * Mint a short-lived HS256 token the NestJS API verifies with the shared
 * AUTH_SECRET. The web server holds the Auth.js session and forwards this token
 * when calling host-scoped API endpoints.
 */
export function mintServiceToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email }, authSecret(), { algorithm: 'HS256', expiresIn: '5m' });
}
