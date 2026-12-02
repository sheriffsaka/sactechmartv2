import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { Logo } from '@/src/components/common/Logo';
import { useAuth } from '@/src/hooks/useAuth';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { authService } from '@/src/services/auth.service';
import { isValidEmail, validateRequired } from '@/src/utils/validation';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isAdmin, isLoading, isConfigured } = useAuth();
  const { settings } = useStoreConfig();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated && isAdmin && !submittingRef.current) {
      navigate(ROUTES.ADMIN_DASHBOARD, { replace: true });
    }
  }, [isLoading, isAuthenticated, isAdmin, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const emailErr =
      validateRequired(email, 'Administrator email') ||
      (!isValidEmail(email) ? 'Enter a valid email address.' : null);
    const passwordErr = validateRequired(password, 'Password');

    if (emailErr || passwordErr) {
      setErrors({ email: emailErr, password: passwordErr });
      return;
    }

    setErrors({});
    setSubmitting(true);
    submittingRef.current = true;
    const signInResult = await authService.signIn({ email, password });

    if (signInResult.error || !signInResult.data?.user) {
      submittingRef.current = false;
      setSubmitting(false);
      const errMessage = signInResult.error || 'Unable to verify administrator credentials.';
      setFormError(errMessage);
      showToast({ title: 'Admin sign in unavailable', message: errMessage, variant: 'error' });
      return;
    }

    const roleResult = await authService.getUserRole(signInResult.data.user.id);
    if (roleResult.data !== 'admin' && roleResult.data !== 'super_admin') {
      await authService.signOut();
      submittingRef.current = false;
      setSubmitting(false);
      const deniedMsg = 'This account does not have administrator permissions.';
      setFormError(deniedMsg);
      showToast({ title: 'Access denied', message: deniedMsg, variant: 'error' });
      return;
    }

    submittingRef.current = false;
    setSubmitting(false);
    showToast({ title: 'Administrator signed in', variant: 'success' });
    navigate(ROUTES.ADMIN_DASHBOARD, { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Logo to={ROUTES.HOME} logoUrl={settings.store_branding.logo_url || null} />
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Storefront
          </Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-xl font-bold text-slate-900">
                Administrator Sign In
              </h1>
              <p className="text-xs text-slate-500">
                Restricted console for authorized SactechMart administrators.
              </p>
            </div>
          </div>

          {!isConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
              Supabase environment keys are not configured yet. Role-verified authentication will become active once <code className="font-mono-tabular font-semibold">VITE_SUPABASE_URL</code> and <code className="font-mono-tabular font-semibold">VITE_SUPABASE_ANON_KEY</code> are provided.
            </div>
          )}

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800" role="alert">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="Administrator email"
              type="email"
              autoComplete="email"
              placeholder="admin@sactechmart.com"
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
              placeholder="Enter administrator password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              leftIcon={<Lock className="w-4 h-4" />}
              required
            />

            <Button type="submit" variant="secondary" fullWidth isLoading={submitting}>
              Sign In to Admin Console
            </Button>
          </form>

          <div className="border-t border-slate-100 pt-4 text-center">
            <Link
              to={ROUTES.LOGIN}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Looking for customer account sign-in? Go to Customer Login →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
