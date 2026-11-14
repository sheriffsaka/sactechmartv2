import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, FolderTree, Package, ShoppingCart } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { useAuth } from '@/src/hooks/useAuth';
import { ROUTES } from '@/src/lib/config';
import { formatNaira } from '@/src/utils/currency';

const OVERVIEW_CARDS = [
  { label: 'Total Products', value: '0', note: 'Awaiting Phase 7 queries' },
  { label: 'Active Orders', value: '0', note: 'Awaiting Phase 4 & 7' },
  { label: 'Low-Stock Alerts', value: '0', note: 'Tracked per SKU' },
  { label: 'Total Sales (NGN)', value: formatNaira(0), note: 'Verified Paystack & POD' },
];

export const AdminDashboardPage: React.FC = () => {
  const { isConfigured } = useAuth();

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Administrative Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Central overview of SactechMart products, stock levels, orders, and store revenue.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Link to={ROUTES.ADMIN_PRODUCTS}>
            <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
              Manage Products
            </Button>
          </Link>
        </div>
      </div>

      {/* Zero-State KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {OVERVIEW_CARDS.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900">{card.value}</p>
            <p className="text-xs text-slate-400">{card.note}</p>
          </div>
        ))}
      </div>

      {/* Quick Module Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link
          to={ROUTES.ADMIN_PRODUCTS}
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-600/50 transition-colors flex items-start gap-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-teal-50 group-hover:text-teal-700 transition-colors">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">Product Management</h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Create, update, price, and toggle active status for storefront catalogue items.
            </p>
          </div>
        </Link>

        <Link
          to={ROUTES.ADMIN_CATEGORIES}
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-600/50 transition-colors flex items-start gap-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-teal-50 group-hover:text-teal-700 transition-colors">
            <FolderTree className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">Category Management</h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Organize product taxonomy and manage category imagery in Supabase Storage.
            </p>
          </div>
        </Link>

        <Link
          to={ROUTES.ADMIN_INVENTORY}
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-600/50 transition-colors flex items-start gap-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-teal-50 group-hover:text-teal-700 transition-colors">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">Inventory Control</h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Record stock adjustments, monitor low-stock thresholds, and audit inventory logs.
            </p>
          </div>
        </Link>

        <Link
          to={ROUTES.ADMIN_ORDERS}
          className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-600/50 transition-colors flex items-start gap-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-teal-50 group-hover:text-teal-700 transition-colors">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">Order Administration</h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Verify payments, track fulfillment statuses, and manage guest & customer orders.
            </p>
          </div>
        </Link>
      </div>

      <EmptyState
        title={isConfigured ? 'Live analytics connect in Phase 7' : 'Supabase Backend Pending Configuration'}
        description="In Phase 1, the administrative shell, layout, and route architecture are ready. Live backend KPIs, sales charts, and role-enforced PostgreSQL queries will be implemented in Phase 7."
        action={
          <Link to={ROUTES.ADMIN_SETTINGS}>
            <Button variant="outline">Review Store Settings</Button>
          </Link>
        }
      />
    </div>
  );
};
