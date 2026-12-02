import React, { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Heart, Package, Search, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import { Logo } from '@/src/components/common/Logo';
import { useAuth } from '@/src/hooks/useAuth';
import { useCart } from '@/src/hooks/useCart';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { useWishlist } from '@/src/hooks/useWishlist';
import { ROUTES } from '@/src/lib/config';
import { cn } from '@/src/utils/cn';

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
}

const MOBILE_LINKS = [
  { label: 'Home', to: ROUTES.HOME, exact: true },
  { label: 'Shop All Products', to: ROUTES.SHOP },
  { label: 'Categories', to: ROUTES.CATEGORIES },
  { label: 'About SactechMart', to: ROUTES.ABOUT },
  { label: 'Contact Support', to: ROUTES.CONTACT },
];

export const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({
  isOpen,
  onClose,
  onOpenSearch,
}) => {
  const { isAuthenticated } = useAuth();
  const { itemCount } = useCart();
  const { wishlistCount } = useWishlist();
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
    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Mobile menu">
      <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-white shadow-2xl">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <Logo to={ROUTES.HOME} logoUrl={settings.store_branding.logo_url || null} />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex w-full min-h-[44px] items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-500 hover:border-slate-300 hover:text-slate-700 cursor-pointer"
          >
            <Search className="w-4 h-4 text-slate-400" />
            <span>Search products...</span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Mobile navigation">
          {MOBILE_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.exact}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] items-center rounded-lg px-3.5 text-sm font-medium transition-colors',
                  isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}

          <div className="my-3 border-t border-slate-100 pt-3 space-y-1">
            <p className="px-3.5 pb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Account & Shopping
            </p>
            <Link
              to={ROUTES.CART}
              onClick={onClose}
              className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span className="flex items-center gap-3">
                <ShoppingBag className="w-4 h-4 text-slate-400" />
                <span>Shopping Cart</span>
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                {itemCount}
              </span>
            </Link>
            <Link
              to={ROUTES.WISHLIST}
              onClick={onClose}
              className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span className="flex items-center gap-3">
                <Heart className="w-4 h-4 text-slate-400" />
                <span>Wishlist</span>
              </span>
              <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                {wishlistCount}
              </span>
            </Link>
            <Link
              to={ROUTES.MY_ORDERS}
              onClick={onClose}
              className="flex min-h-[44px] items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Package className="w-4 h-4 text-slate-400" />
              <span>My Orders</span>
            </Link>
            <Link
              to={isAuthenticated ? ROUTES.MY_ACCOUNT : ROUTES.LOGIN}
              onClick={onClose}
              className="flex min-h-[44px] items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <User className="w-4 h-4 text-slate-400" />
              <span>{isAuthenticated ? 'My Account' : 'Sign In / Register'}</span>
            </Link>
          </div>
        </nav>

        <div className="border-t border-slate-200 p-4 bg-slate-50">
          <Link
            to={ROUTES.ADMIN_LOGIN}
            onClick={onClose}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>Admin Portal</span>
          </Link>
        </div>
      </aside>
    </div>
  );
};
