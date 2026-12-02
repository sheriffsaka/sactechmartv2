import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ArrowRight, Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { Logo } from '@/src/components/common/Logo';
import { Modal } from '@/src/components/common/Modal';
import { useAuth } from '@/src/hooks/useAuth';
import { useCart } from '@/src/hooks/useCart';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { useWishlist } from '@/src/hooks/useWishlist';
import { ROUTES } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import type { ProductCatalogItem } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';
import { MobileNavDrawer } from './MobileNavDrawer';
import { ProductImageFrame } from './ProductImageFrame';

const PRIMARY_NAV = [
  { label: 'Home', to: ROUTES.HOME, exact: true },
  { label: 'Shop', to: ROUTES.SHOP },
  { label: 'Categories', to: ROUTES.CATEGORIES },
  { label: 'About', to: ROUTES.ABOUT },
  { label: 'Contact', to: ROUTES.CONTACT },
];

export const CustomerHeader: React.FC = () => {
  const { isAuthenticated, user, isConfigured } = useAuth();
  const { itemCount } = useCart();
  const { wishlistCount } = useWishlist();
  const { settings } = useStoreConfig();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<ProductCatalogItem[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  useEffect(() => {
    if (!searchOpen || !isConfigured) {
      setSuggestions([]);
      return undefined;
    }

    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingSuggestions(true);
      const res = await databaseService.getSearchSuggestions(trimmed, 5);
      if (active) {
        setSuggestions(res.data ?? []);
        setLoadingSuggestions(false);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery, searchOpen, isConfigured]);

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
            <Logo to={ROUTES.HOME} logoUrl={settings.store_branding.logo_url || null} />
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
              className="hidden sm:inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              aria-label={`Wishlist, ${wishlistCount} ${wishlistCount === 1 ? 'item' : 'items'}`}
            >
              <Heart className="w-4 h-4" aria-hidden="true" />
              {wishlistCount > 0 && (
                <span className="font-mono-tabular text-xs font-medium text-slate-700">
                  ({wishlistCount})
                </span>
              )}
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
              aria-label={`Shopping cart, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
            >
              <ShoppingBag className="w-4 h-4 text-teal-400" aria-hidden="true" />
              <span>Cart</span>
              <span className="font-mono-tabular text-xs text-slate-300">({itemCount})</span>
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
        description="Search by product name, description, SKU, or category."
        size="md"
      >
        <form onSubmit={handleSearchSubmit} className="space-y-4">
          <Input
            label="Search term"
            placeholder="e.g. Wireless headphones, laptop stand, SKU..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            rightElement={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="rounded-md p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Clear search term"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null
            }
            autoFocus
          />

          {loadingSuggestions && (
            <p className="text-xs text-slate-500">Searching catalogue...</p>
          )}

          {!loadingSuggestions && suggestions.length > 0 && (
            <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {suggestions.map((item) => {
                const effectivePrice =
                  item.discount_price !== null && item.discount_price < item.price
                    ? item.discount_price
                    : item.price;

                return (
                  <Link
                    key={item.id}
                    to={`${ROUTES.PRODUCT}${encodeURIComponent(item.slug)}`}
                    onClick={() => setSearchOpen(false)}
                    className="flex items-center justify-between gap-3 p-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImageFrame
                        src={item.primary_image_url}
                        alt={item.name}
                        aspectClassName="w-11 h-11 rounded-md shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.category?.name ?? 'General'} · <span className="font-mono-tabular">{item.sku}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-xs font-semibold text-slate-900">
                        {formatNaira(effectivePrice)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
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
