import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, Phone, User } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { authService } from '@/src/services/auth.service';
import {
  isValidEmail,
  isValidNigerianPhone,
  validatePasswordStrength,
  validateRequired,
} from '@/src/utils/validation';

interface RegisterErrors {
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  password?: string | null;
  confirmPassword?: string | null;
}

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { isConfigured } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const nextErrors: RegisterErrors = {
      fullName: validateRequired(fullName, 'Full name'),
      email:
        validateRequired(email, 'Email address') ||
        (!isValidEmail(email) ? 'Enter a valid email address.' : null),
      phone:
        validateRequired(phone, 'Phone number') ||
        (!isValidNigerianPhone(phone)
          ? 'Enter a valid Nigerian phone number (e.g. 0803 123 4567).'
          : null),
      password: validatePasswordStrength(password),
      confirmPassword:
        password !== confirmPassword ? 'Passwords do not match.' : null,
    };

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    const result = await authService.signUp({ fullName, email, phone, password });
    setSubmitting(false);

    if (result.error) {
      setFormError(result.error);
      showToast({ title: 'Registration unavailable', message: result.error, variant: 'error' });
      return;
    }

    showToast({
      title: 'Account created',
      message: 'Please check your email inbox to verify your account.',
      variant: 'success',
    });
    navigate(ROUTES.LOGIN);
  };

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">Create Account</h1>
          <p className="text-sm text-slate-600">
            Register to save delivery addresses, track orders, and review purchases.
          </p>
        </div>

        {!isConfigured && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
            Supabase environment variables are currently using placeholders. Account creation requires live Supabase credentials.
          </div>
        )}

        {formError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Adaeze Okafor"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={errors.fullName}
            leftIcon={<User className="w-4 h-4" />}
            required
          />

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
            label="Phone number"
            type="tel"
            autoComplete="tel"
            placeholder="0803 123 4567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
            leftIcon={<Phone className="w-4 h-4" />}
            required
          />

          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            helperText="Include uppercase, lowercase, and at least one number."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />

          <Input
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />

          <Button type="submit" variant="primary" fullWidth isLoading={submitting}>
            Create Account
          </Button>
        </form>

        <div className="border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link to={ROUTES.LOGIN} className="font-semibold text-teal-700 hover:text-teal-800">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
};
