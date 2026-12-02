import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '@/src/components/common/Logo';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';

export const CustomerFooter: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const { settings } = useStoreConfig();
  const branding = settings.store_branding;

  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Logo to={ROUTES.HOME} logoUrl={branding.logo_url || null} />
            <p className="text-sm text-slate-600 leading-relaxed max-w-xs">
              {branding.tagline || APP_CONFIG.tagline} Transparent NGN pricing, verified stock availability, and secure Paystack checkout.
            </p>
            <div className="text-xs text-slate-500 space-y-1">
              <p>{branding.support_email || APP_CONFIG.supportEmail}</p>
              <p className="font-mono-tabular">{branding.support_phone || APP_CONFIG.supportPhone}</p>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">Storefront</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to={ROUTES.SHOP} className="hover:text-slate-900 transition-colors">
                  All Products
                </Link>
              </li>
              <li>
                <Link to={ROUTES.CATEGORIES} className="hover:text-slate-900 transition-colors">
                  Categories
                </Link>
              </li>
              <li>
                <Link to={ROUTES.CART} className="hover:text-slate-900 transition-colors">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link to={ROUTES.CHECKOUT} className="hover:text-slate-900 transition-colors">
                  Checkout
                </Link>
              </li>
              <li>
                <Link to={ROUTES.ORDER_CONFIRMATION} className="hover:text-slate-900 transition-colors">
                  Track Order
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">Customer Account</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to={ROUTES.LOGIN} className="hover:text-slate-900 transition-colors">
                  Customer Login
                </Link>
              </li>
              <li>
                <Link to={ROUTES.REGISTER} className="hover:text-slate-900 transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to={ROUTES.MY_ACCOUNT} className="hover:text-slate-900 transition-colors">
                  My Account
                </Link>
              </li>
              <li>
                <Link to={ROUTES.MY_ORDERS} className="hover:text-slate-900 transition-colors">
                  Order History
                </Link>
              </li>
              <li>
                <Link to={ROUTES.WISHLIST} className="hover:text-slate-900 transition-colors">
                  Saved Wishlist
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">Company & Operations</h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              <li>
                <Link to={ROUTES.ABOUT} className="hover:text-slate-900 transition-colors">
                  About SactechMart
                </Link>
              </li>
              <li>
                <Link to={ROUTES.CONTACT} className="hover:text-slate-900 transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to={ROUTES.ADMIN_LOGIN} className="hover:text-slate-900 transition-colors">
                  Admin Login
                </Link>
              </li>
              <li>
                <Link to={ROUTES.ADMIN_DASHBOARD} className="hover:text-slate-900 transition-colors">
                  Admin Dashboard
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-slate-200 pt-8 text-xs text-slate-500">
          <p>© {currentYear} {branding.store_name || APP_CONFIG.appName}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-2">
            <span>Currency: Nigerian Naira (NGN)</span>
            <span aria-hidden="true">·</span>
            <span>Paystack Payments</span>
            <span aria-hidden="true">·</span>
            <span>Guest & Registered Checkout</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
