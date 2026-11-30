import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, Lock } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { Skeleton } from '@/src/components/common/Skeleton';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { authService } from '@/src/services/auth.service';
import { validatePasswordStrength, validateRequired } from '@/src/utils/validation';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading, isConfigured, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{ password?: string | null; confirmPassword?: string | null }>(
    {}
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);

  // Inspect URL hash for Supabase auth link errors (e.g., expired recovery token)
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const hashError = hashParams.get('error_description') || hashParams.get('error');

  useEffect(() => {
    if (isAuthenticated) {
      setRecoveryReady(true);
    }

    const { data } = authService.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setRecoveryReady(true);
      }
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, [isAuthenticated]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const passwordErr =
      validateRequired(password, 'New password') || validatePasswordStrength(password);
    const confirmErr =
      validateRequired(confirmPassword, 'Password confirmation') ||
      (password !== confirmPassword ? 'Passwords do not match.' : null);

    if (passwordErr || confirmErr) {
      setErrors({ password: passwordErr, confirmPassword: confirmErr });
      return;
    }

    setErrors({});
    setSubmitting(true);
    const result = await authService.updatePassword(password);
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      showToast({ title: 'Password reset failed', message: result.error, variant: 'error' });
      return;
    }

    await refreshSession();
    setCompleted(true);
    showToast({
      title: 'Password updated',
      message: 'Your account password has been updated securely.',
      variant: 'success',
    });
  };

  if (isLoading && !recoveryReady) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        {completed ? (
          <div className="space-y-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-slate-900">Password Updated</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your SactechMart password has been changed. You can now continue to your account or return to shopping.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Button variant="primary" fullWidth onClick={() => navigate(ROUTES.MY_ACCOUNT)}>
                Go to My Account
              </Button>
              <Link to={ROUTES.SHOP} className="w-full">
                <Button variant="outline" fullWidth>
                  Browse Shop
                </Button>
              </Link>
            </div>
          </div>
        ) : hashError || (!recoveryReady && !isAuthenticated) ? (
          <div className="space-y-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Reset Link Expired or Missing
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {hashError
                  ? hashError.replace(/\+/g, ' ')
                  : 'Open this page directly from the password reset email sent by SactechMart, or request a fresh recovery link.'}
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <Link to={ROUTES.FORGOT_PASSWORD}>
                <Button variant="primary" fullWidth>
                  Request New Reset Link
                </Button>
              </Link>
              <Link to={ROUTES.LOGIN}>
                <Button variant="outline" fullWidth>
                  Back to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-slate-900">Set New Password</h1>
              <p className="text-sm text-slate-600">
                Choose a strong password of at least 8 characters including uppercase, lowercase, and a number.
              </p>
            </div>

            {!isConfigured && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                Supabase environment variables are required to update account passwords.
              </div>
            )}

            {formError && (
              <div
                className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
                role="alert"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                leftIcon={<Lock className="w-4 h-4" />}
                required
              />

              <Input
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={errors.confirmPassword}
                leftIcon={<Lock className="w-4 h-4" />}
                required
              />

              <Button type="submit" variant="primary" fullWidth isLoading={submitting}>
                Update Password
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
