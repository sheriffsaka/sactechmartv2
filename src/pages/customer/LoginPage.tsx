import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { authService } from '@/src/services/auth.service';
import { isValidEmail, validateRequired } from '@/src/utils/validation';

function getSafeRedirectTarget(raw: string | null): string {
  if (!raw) return ROUTES.MY_ACCOUNT;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return ROUTES.MY_ACCOUNT;
  }
  return trimmed;
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, isLoading, isConfigured } = useAuth();
  const { showToast } = useToast();

  const redirectTarget = getSafeRedirectTarget(searchParams.get('redirect'));
  const submittingRef = useRef(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !submittingRef.current) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isLoading, isAuthenticated, navigate, redirectTarget]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const emailErr =
      validateRequired(email, 'Email address') ||
      (!isValidEmail(email) ? 'Enter a valid email address.' : null);
    const passwordErr = validateRequired(password, 'Password');

    if (emailErr || passwordErr) {
      setErrors({ email: emailErr, password: passwordErr });
      return;
    }

    setErrors({});
    submittingRef.current = true;
    setSubmitting(true);
    const result = await authService.signIn({ email, password });
    setSubmitting(false);

    if (result.error) {
      submittingRef.current = false;
      setFormError(result.error);
      showToast({ title: 'Sign in unavailable', message: result.error, variant: 'error' });
      return;
    }

    showToast({ title: 'Welcome back', message: 'You have signed in successfully.', variant: 'success' });
    navigate(redirectTarget, { replace: true });
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">Customer Sign In</h1>
          <p className="text-sm text-slate-600">
            Access your saved delivery addresses, order history, and wishlist.
          </p>
        </div>

        {!isConfigured && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
            Supabase environment variables are currently using placeholders. Live authentication activates once <code className="font-mono-tabular font-semibold">VITE_SUPABASE_URL</code> and <code className="font-mono-tabular font-semibold">VITE_SUPABASE_ANON_KEY</code> are set.
          </div>
        )}

        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            leftIcon={<Mail className="w-4 h-4" />}
            required
          />

          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />

          <div className="flex items-center justify-between text-xs">
            <Link to={ROUTES.FORGOT_PASSWORD} className="font-medium text-teal-700 hover:text-teal-800">
              Forgot password?
            </Link>
            <Link to={ROUTES.CHECKOUT} className="text-slate-500 hover:text-slate-800">
              Continue as guest
            </Link>
          </div>

          <Button type="submit" variant="primary" fullWidth isLoading={submitting}>
            Sign In
          </Button>
        </form>

        <div className="border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
          New to SactechMart?{' '}
          <Link to={ROUTES.REGISTER} className="font-semibold text-teal-700 hover:text-teal-800">
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
};
