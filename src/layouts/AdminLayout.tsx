import React, { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AdminHeader } from '@/src/components/admin/AdminHeader';
import { AdminMobileDrawer } from '@/src/components/admin/AdminMobileDrawer';
import { AdminSidebar } from '@/src/components/admin/AdminSidebar';
import { Button } from '@/src/components/common/Button';
import { Logo } from '@/src/components/common/Logo';
import { Skeleton } from '@/src/components/common/Skeleton';
import { useAuth } from '@/src/hooks/useAuth';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { ROUTES } from '@/src/lib/config';

export const AdminLayout: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isAuthenticated, isAdmin, isLoading, user, signOut } = useAuth();
  const { settings } = useStoreConfig();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 space-y-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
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
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-lg font-bold text-slate-900">
                Administrator Sign-In Required
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Sign in with an authorized administrator account to access store management, inventory controls, and customer orders.
              </p>
            </div>
          </div>
          <Link to={ROUTES.ADMIN_LOGIN} className="block">
            <Button variant="secondary" fullWidth>
              Go to Administrator Login
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    const handleSwitchAccount = async () => {
      await signOut();
      navigate(ROUTES.ADMIN_LOGIN);
    };

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <Logo to={ROUTES.HOME} logoUrl={settings.store_branding.logo_url || null} />
          </div>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700 border border-red-200">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-lg font-bold text-slate-900">
                Administrator Access Restricted
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Signed in as <span className="font-medium text-slate-900">{user?.email}</span>, which does not have administrator permissions.
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link to={ROUTES.HOME} className="flex-1">
              <Button variant="primary" fullWidth>
                Return to Storefront
              </Button>
            </Link>
            <Button
              variant="outline"
              onClick={() => void handleSwitchAccount()}
              leftIcon={<LogOut className="w-4 h-4" />}
              className="flex-1"
            >
              Switch Account
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AdminSidebar />
      <AdminMobileDrawer isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="lg:pl-64 flex min-h-screen flex-col">
        <AdminHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
