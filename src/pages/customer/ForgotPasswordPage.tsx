import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { authService } from '@/src/services/auth.service';
import { isValidEmail, validateRequired } from '@/src/utils/validation';

export const ForgotPasswordPage: React.FC = () => {
  const { isConfigured } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err =
      validateRequired(email, 'Email address') ||
      (!isValidEmail(email) ? 'Enter a valid email address.' : null);

    if (err) {
      setEmailError(err);
      return;
    }

    setEmailError(null);
    setSubmitting(true);
    const result = await authService.requestPasswordReset(email);
    setSubmitting(false);

    if (result.error) {
      showToast({ title: 'Password reset unavailable', message: result.error, variant: 'error' });
      return;
    }

    setSent(true);
    showToast({
      title: 'Reset instructions sent',
      message: 'Check your email for a password recovery link.',
      variant: 'success',
    });
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">Recover Password</h1>
          <p className="text-sm text-slate-600">
            Enter the email address associated with your SactechMart account.
          </p>
        </div>

        {!isConfigured && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
            Supabase credentials are required to send live password recovery emails.
          </div>
        )}

        {sent ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2">
            <p className="font-semibold">Check your inbox</p>
            <p className="text-xs leading-relaxed">
              If an account exists for <span className="font-medium">{email}</span>, a password reset link has been sent.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={emailError}
              leftIcon={<Mail className="w-4 h-4" />}
              required
            />

            <Button type="submit" variant="primary" fullWidth isLoading={submitting}>
              Send Reset Link
            </Button>
          </form>
        )}

        <div className="border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
          Remembered your password?{' '}
          <Link to={ROUTES.LOGIN} className="font-semibold text-teal-700 hover:text-teal-800">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};
