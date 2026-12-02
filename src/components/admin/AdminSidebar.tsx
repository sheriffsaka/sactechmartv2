import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Boxes,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  MessageSquareQuote,
  Package,
  Settings,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { Logo } from '@/src/components/common/Logo';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { ROUTES } from '@/src/lib/config';
import { cn } from '@/src/utils/cn';

export const ADMIN_NAV_ITEMS = [
  { label: 'Dashboard', to: ROUTES.ADMIN_DASHBOARD, icon: LayoutDashboard },
  { label: 'Products', to: ROUTES.ADMIN_PRODUCTS, icon: Package },
  { label: 'Categories', to: ROUTES.ADMIN_CATEGORIES, icon: FolderTree },
  { label: 'Inventory', to: ROUTES.ADMIN_INVENTORY, icon: Boxes },
  { label: 'Orders', to: ROUTES.ADMIN_ORDERS, icon: ShoppingCart },
  { label: 'Customers', to: ROUTES.ADMIN_CUSTOMERS, icon: Users },
  { label: 'Reviews', to: ROUTES.ADMIN_REVIEWS, icon: MessageSquareQuote },
  { label: 'Settings', to: ROUTES.ADMIN_SETTINGS, icon: Settings },
];

export const AdminSidebar: React.FC = () => {
  const { settings } = useStoreConfig();

  return (
    <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-slate-900 text-slate-100">
      <div className="flex h-16 items-center border-b border-slate-200 bg-white px-5">
        <Logo to={ROUTES.ADMIN_DASHBOARD} logoUrl={settings.store_branding.logo_url || null} />
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Store Operations
        </p>
        <nav className="space-y-1" aria-label="Admin navigation">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-[42px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
                    isActive
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  )
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 p-4 space-y-2">
        <Link
          to={ROUTES.HOME}
          className="flex min-h-[40px] items-center justify-between rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <span>View Customer Storefront</span>
          <ExternalLink className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
};
