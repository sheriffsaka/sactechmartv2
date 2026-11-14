import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, CreditCard, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Modal } from '@/src/components/common/Modal';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';
import { formatNaira } from '@/src/utils/currency';

export const HomePage: React.FC = () => {
  const { isConfigured } = useAuth();
  const { showToast } = useToast();
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const handleTestToast = () => {
    showToast({
      title: 'Storefront foundation active',
      message: isConfigured
        ? 'Connected to Supabase backend.'
        : 'Running in Phase 1 foundation mode. Add Supabase credentials to load live catalogue data.',
      variant: 'success',
    });
  };

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* Section 1: Storefront Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6 py-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>SactechMart Storefront</span>
            <span aria-hidden="true">·</span>
            <span>Nigerian Naira ({APP_CONFIG.currency})</span>
            <span aria-hidden="true">·</span>
            <span>Paystack Ready</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance">
            Everyday essentials, delivered with clarity and speed.
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
            Browse verified stock, compare transparent Naira pricing, and check out as a guest or registered customer with confidence.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to={ROUTES.SHOP}>
              <Button variant="primary" size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Explore Catalogue
              </Button>
            </Link>
            <Link to={ROUTES.CATEGORIES}>
              <Button variant="outline" size="lg">
                Browse Categories
              </Button>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="h-full min-h-[280px] rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <span className="font-display text-sm font-semibold text-slate-900">
                Storefront Architecture
              </span>
              <span className="font-mono-tabular text-xs text-teal-700 font-medium">
                {formatNaira(0)} Base Ready
              </span>
            </div>

            <div className="my-6 space-y-4">
              <div className="flex items-start gap-3">
                <ShoppingBag className="w-5 h-5 text-teal-600 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Live Supabase Catalogue</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Products, inventory counts, and categories will stream directly from PostgreSQL in Phase 2.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CreditCard className="w-5 h-5 text-teal-600 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Paystack & Pay on Delivery</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Backend-verified NGN transaction workflows designed for zero race conditions.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200 pt-4">
              <Button variant="secondary" size="sm" onClick={() => setPreviewModalOpen(true)}>
                Inspect UI Foundation
              </Button>
              <Button variant="ghost" size="sm" onClick={handleTestToast}>
                Test Notification
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Store Guarantees */}
      <section className="border-t border-slate-200 pt-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5">
            <Truck className="w-5 h-5 text-teal-600" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Nationwide Nigerian Delivery
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Structured state and city delivery zones with transparent shipping fees calculated before payment.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5">
            <ShieldCheck className="w-5 h-5 text-teal-600" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Verified Stock & Pricing
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Server-validated inventory levels prevent overselling and ensure accurate checkout totals.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5">
            <CheckCircle2 className="w-5 h-5 text-teal-600" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Guest & Registered Checkout
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Complete orders seamlessly without mandatory account creation, or register to track history and wishlists.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Next Step Routes */}
      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Phase 1 Foundation & Navigation Ready
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Customer storefront routes, authentication screens, reusable UI components, and the administrative console shell are initialized and ready for database integration.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link to={ROUTES.ADMIN_DASHBOARD}>
            <Button variant="outline">Open Admin Console</Button>
          </Link>
          <Link to={ROUTES.CONTACT}>
            <Button variant="primary">Contact Support</Button>
          </Link>
        </div>
      </section>

      <Modal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        title="SactechMart Phase 1 Foundation"
        description="Summary of the active client architecture and Supabase readiness."
        footer={
          <Button variant="primary" onClick={() => setPreviewModalOpen(false)}>
            Close Preview
          </Button>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          <p>
            This modal demonstrates the reusable dialog primitive with Escape-key handling, backdrop click dismissal, and accessible focus rings.
          </p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Supabase Client Status</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {isConfigured ? 'Configured' : 'Awaiting Environment Keys'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Configured Currency</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {APP_CONFIG.currency} ({APP_CONFIG.currencySymbol})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Storage Buckets Defined</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                product-images, category-images, store-assets
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
