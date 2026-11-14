import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Heart, Menu, Search, ShoppingBag, User } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { Logo } from '@/src/components/common/Logo';
import { Modal } from '@/src/components/common/Modal';
import { useAuth } from '@/src/hooks/useAuth';
import { ROUTES } from '@/src/lib/config';
import { cn } from '@/src/utils/cn';
import { MobileNavDrawer } from './MobileNavDrawer';

const PRIMARY_NAV = [
  { label: 'Home', to: ROUTES.HOME, exact: true },
  { label: 'Shop', to: ROUTES.SHOP },
  { label: 'Categories', to: ROUTES.CATEGORIES },
  { label: 'About', to: ROUTES.ABOUT },
  { label: 'Contact', to: ROUTES.CONTACT },
];

export const CustomerHeader: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchOpen(false);
    if (trimmed) {
      navigate(`${ROUTES.SHOP}?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate(ROUTES.SHOP);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 md:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Logo to={ROUTES.HOME} />
          </div>

          {/* Zone 2: Primary Navigation Links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            aria-label="Primary navigation"
          >
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  cn(
                    'py-1 whitespace-nowrap shrink-0 transition-colors duration-150 border-b-2',
                    isActive
                      ? 'text-slate-900 border-teal-600'
                      : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Customer Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              aria-label="Search products"
            >
              <Search className="w-4 h-4" />
            </button>

            <Link
              to={ROUTES.WISHLIST}
              className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              aria-label="Wishlist"
            >
              <Heart className="w-4 h-4" />
            </Link>

            <Link
              to={isAuthenticated ? ROUTES.MY_ACCOUNT : ROUTES.LOGIN}
              className="hidden sm:inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <User className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>{isAuthenticated ? user?.email?.split('@')[0] || 'My Account' : 'Sign In'}</span>
            </Link>

            <Link
              to={ROUTES.CART}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-xs sm:text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              aria-label="Shopping cart, 0 items"
            >
              <ShoppingBag className="w-4 h-4 text-teal-400" aria-hidden="true" />
              <span>Cart</span>
              <span className="font-mono-tabular text-xs text-slate-300">(0)</span>
            </Link>
          </div>
        </div>
      </header>

      <MobileNavDrawer
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onOpenSearch={() => {
          setMobileMenuOpen(false);
          setSearchOpen(true);
        }}
      />

      <Modal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search SactechMart"
        description="Find products by name, SKU, or category across our catalogue."
        size="sm"
      >
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <Input
            label="Search term"
            placeholder="e.g. Wireless headphones, laptop stand..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            autoFocus
          />
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setSearchOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Search Catalogue
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};
