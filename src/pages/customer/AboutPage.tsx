import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';

export const AboutPage: React.FC = () => {
  const { settings } = useStoreConfig();
  const storeName = settings.store_branding.store_name || APP_CONFIG.appName;

  return (
    <div className="mx-auto max-w-4xl space-y-12 py-4">
      <div className="space-y-4 border-b border-slate-200 pb-8">
        <p className="text-xs font-medium text-slate-500">About Us</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
          Built to make online shopping straightforward, transparent, and dependable.
        </h1>
        <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
          {storeName} is a modern retail e-commerce platform designed around fast product discovery, accurate live inventory, and frictionless Nigerian Naira checkout for both guest shoppers and registered members.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            01. Verified Availability
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every product listing reflects real-time database inventory so customers know what is ready to ship before ordering.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            02. Guest-First Convenience
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Shoppers can browse, manage a persistent cart, and complete checkout without mandatory account creation.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            03. Secure Transactions
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Payments and order calculations are verified server-side via PostgreSQL transactions and Paystack verification.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Ready to explore the storefront?
          </h2>
          <p className="text-sm text-slate-600">
            Browse our catalogue or contact our support team for assistance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to={ROUTES.SHOP}>
            <Button variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
              Shop Now
            </Button>
          </Link>
          <Link to={ROUTES.CONTACT}>
            <Button variant="outline">Contact Us</Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
