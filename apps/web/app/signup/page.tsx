import type { Metadata } from 'next';
import { Nav } from '../../components/nav';
import { AuthForm } from '../../components/auth-form';
import { signupAction } from '../auth-actions';

export const metadata: Metadata = { title: 'Create your account' };

export default function SignupPage() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <AuthForm mode="signup" action={signupAction} />
      </main>
    </>
  );
}
