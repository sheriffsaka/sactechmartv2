import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight, LogOut, Menu, Shield } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { ADMIN_NAV_ITEMS } from './AdminSidebar';

interface AdminHeaderProps {
  onOpenMobileMenu: () => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ onOpenMobileMenu }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, signOut } = useAuth();
  const { showToast } = useToast();

  const currentNav = ADMIN_NAV_ITEMS.find((item) => location.pathname.startsWith(item.to));
  const pageTitle = currentNav?.label ?? 'Administration';

  const handleSignOut = async () => {
    await signOut();
    showToast({
      title: 'Signed out',
      message: 'Your administrative session has been closed.',
      variant: 'info',
    });
    navigate(ROUTES.ADMIN_LOGIN);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden cursor-pointer"
            aria-label="Open admin sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>

          <nav className="flex items-center gap-1.5 text-sm text-slate-500 min-w-0" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN_DASHBOARD} className="hover:text-slate-900 whitespace-nowrap">
              Admin
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-slate-900 truncate">{pageTitle}</span>
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAuthenticated ? (
            <>
              <span className="hidden sm:inline-block text-xs text-slate-500 truncate max-w-[180px]">
                {user?.email}
              </span>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<LogOut className="w-3.5 h-3.5" />}
                onClick={handleSignOut}
              >
                Sign Out
              </Button>
            </>
          ) : (
            <Link to={ROUTES.ADMIN_LOGIN}>
              <Button variant="secondary" size="sm" leftIcon={<Shield className="w-3.5 h-3.5" />}>
                Admin Sign In
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};
