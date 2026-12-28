import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { loginSchema } from '@booking/shared';
import { visitorHeaders } from '@booking/shared/server';
import { headers } from 'next/headers';
import { API_BASE_URL, authSecret } from './lib/config';

/** Not a wrong password. The form reads `code` and says what really happened. */
class SignInUnavailable extends CredentialsSignin {
  constructor(tooMany: boolean) {
    super();
    this.code = tooMany ? 'too_many' : 'unavailable';
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt' },
  trustHost: true,
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: async (raw) => {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const res = await fetch(`${API_BASE_URL}/auth/login`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...visitorHeaders(await headers(), authSecret()),
          },
          body: JSON.stringify(parsed.data),
        });
        if (res.status === 401) return null;
        if (!res.ok) throw new SignInUnavailable(res.status === 429);
        const user = (await res.json()) as {
          id: string;
          email: string;
          name: string;
          timezone: string;
        };
        return user;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = (user as { id: string }).id;
        token.timezone = (user as { timezone: string }).timezone;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.timezone = token.timezone;
      return session;
    },
  },
});
