import React, { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ExternalLink, X } from 'lucide-react';
import { Logo } from '@/src/components/common/Logo';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { ROUTES } from '@/src/lib/config';
import { cn } from '@/src/utils/cn';
import { ADMIN_NAV_ITEMS } from './AdminSidebar';

interface AdminMobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdminMobileDrawer: React.FC<AdminMobileDrawerProps> = ({ isOpen, onClose }) => {
  const { settings } = useStoreConfig();

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5">
          <Logo to={ROUTES.ADMIN_DASHBOARD} logoUrl={settings.store_branding.logo_url || null} />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close admin menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Admin mobile navigation">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  )
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <Link
            to={ROUTES.HOME}
            onClick={onClose}
            className="flex min-h-[44px] items-center justify-between rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-medium text-slate-200 hover:text-white"
          >
            <span>Return to Storefront</span>
            <ExternalLink className="w-3.5 h-3.5 text-teal-400" />
          </Link>
        </div>
      </aside>
    </div>
  );
};
