import { visitorHeaders } from '@booking/shared/server';
import { headers as requestHeaders } from 'next/headers';
import { auth } from '../auth';
import { API_BASE_URL, authSecret } from './config';
import { mintServiceToken } from './service-token';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = body.message ?? message;
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, message);
  }
  // Some answers say all they have to with the status: 204, and the 202 of a lookup.
  const body = await res.text();
  return (body === '' ? undefined : JSON.parse(body)) as T;
}

/** Authenticated server-side call as the current host. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await auth();
  if (!session?.user) throw new ApiError(401, 'Not authenticated');
  const token = mintServiceToken(session.user.id, session.user.email);
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  });
  return parse<T>(res);
}

/** Unauthenticated server-side call (public endpoints). */
export async function publicApiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...visitorHeaders(await requestHeaders(), authSecret()),
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  });
  return parse<T>(res);
}
