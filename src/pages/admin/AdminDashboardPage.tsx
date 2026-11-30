import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  FolderTree,
  Package,
  RefreshCw,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { ROUTES } from '@/src/lib/config';
import { adminService } from '@/src/services/admin.service';
import type {
  AdminDashboardOverview,
  AdminProductRecord,
  CategoryWithCount,
} from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';

function formatStatusLabel(raw: string): string {
  return raw
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getStatusColorClass(status: string): string {
  if (status === 'delivered' || status === 'paid' || status === 'payment_confirmed') {
    return 'text-emerald-700';
  }
  if (status === 'cancelled' || status === 'failed') {
    return 'text-red-700';
  }
  if (status === 'refunded') {
    return 'text-slate-600';
  }
  return 'text-teal-700';
}

export const AdminDashboardPage: React.FC = () => {
  const [days, setDays] = useState<number>(14);
  const [overview, setOverview] = useState<AdminDashboardOverview | null>(null);
  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (selectedDays: number) => {
    setLoading(true);
    setError(null);
    const [overviewRes, productsRes, categoriesRes] = await Promise.all([
      adminService.getDashboardOverview(selectedDays),
      adminService.getAllProducts(),
      adminService.getAllCategories(),
    ]);

    if (overviewRes.error || !overviewRes.data) {
      setError(overviewRes.error ?? 'Unable to load dashboard analytics.');
      setOverview(null);
    } else {
      setOverview(overviewRes.data);
    }

    if (!productsRes.error && productsRes.data) {
      setProducts(productsRes.data);
    }
    if (!categoriesRes.error && categoriesRes.data) {
      setCategories(categoriesRes.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadOverview(days);
  }, [days, loadOverview]);

  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-6">
          <div className="space-y-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-80" />
          </div>
          <Skeleton className="h-9 w-40 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-7 h-72 rounded-xl" />
          <Skeleton className="lg:col-span-5 h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Dashboard analytics unavailable"
        description={error}
        action={
          <Button variant="primary" onClick={() => void loadOverview(days)}>
            Retry
          </Button>
        }
      />
    );
  }

  const summary = overview?.summary;
  const salesSeries = overview?.sales_series ?? [];
  const maxRevenue = Math.max(...salesSeries.map((pt) => Number(pt.revenue) || 0), 1);
  const orderDistribution = overview?.order_distribution ?? [];
  const totalOrdersCount = summary?.total_orders ?? 0;

  const productCount = summary?.total_products ?? products.length;
  const activeProductCount =
    summary?.active_products ?? products.filter((p) => p.is_active).length;
  const categoryCount = categories.length;
  const attentionStockCount =
    (summary?.low_stock_products ?? 0) + (summary?.out_of_stock_products ?? 0);

  return (
    <div className="space-y-8">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Administrative Dashboard
          </h1>
          <p className="text-sm text-slate-600">
            Live overview of SactechMart revenue, fulfillment queues, catalogue health, and customer accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
            {[7, 14, 30].map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setDays(option)}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  days === option
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {option} Days
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadOverview(days)}
            isLoading={loading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>

          <Link to={ROUTES.ADMIN_PRODUCTS}>
            <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
              Manage Products
            </Button>
          </Link>
        </div>
      </div>

      {/* Quick Store Operations Directory */}
      <section aria-label="Store management sections" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Link
          to={ROUTES.ADMIN_PRODUCTS}
          className="group rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600/60 transition-colors flex items-start justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-slate-500">Products</p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900">{productCount}</p>
            <p className="text-xs text-teal-700 font-medium group-hover:underline">
              {activeProductCount} active · Manage →
            </p>
          </div>
          <Package className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        </Link>

        <Link
          to={ROUTES.ADMIN_CATEGORIES}
          className="group rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600/60 transition-colors flex items-start justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-slate-500">Categories</p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900">{categoryCount}</p>
            <p className="text-xs text-teal-700 font-medium group-hover:underline">
              Organize taxonomy →
            </p>
          </div>
          <FolderTree className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        </Link>

        <Link
          to={ROUTES.ADMIN_INVENTORY}
          className="group rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600/60 transition-colors flex items-start justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-slate-500">Inventory</p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900">
              {attentionStockCount}
            </p>
            <p className="text-xs text-teal-700 font-medium group-hover:underline">
              Low/out alerts · Adjust →
            </p>
          </div>
          <Boxes className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        </Link>

        <Link
          to={ROUTES.ADMIN_ORDERS}
          className="group rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600/60 transition-colors flex items-start justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-slate-500">Orders</p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900">
              {summary?.total_orders ?? 0}
            </p>
            <p className="text-xs text-teal-700 font-medium group-hover:underline">
              {summary?.pending_orders ?? 0} pending · Inspect →
            </p>
          </div>
          <ShoppingCart className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        </Link>

        <Link
          to={ROUTES.ADMIN_CUSTOMERS}
          className="group rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600/60 transition-colors flex items-start justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-slate-500">Customers</p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900">
              {summary?.total_customers ?? 0}
            </p>
            <p className="text-xs text-teal-700 font-medium group-hover:underline">
              View accounts →
            </p>
          </div>
          <Users className="w-4 h-4 text-slate-400 group-hover:text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        </Link>
      </section>

      {/* Primary KPI Grid */}
      <section aria-label="Store metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Total Confirmed Sales</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {formatNaira(summary?.total_sales ?? 0)}
          </p>
          <p className="text-xs text-slate-500 font-mono-tabular">
            Avg. Order {formatNaira(summary?.average_order_value ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Total Orders</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {summary?.total_orders ?? 0}
          </p>
          <p className="text-xs text-slate-500 font-mono-tabular">
            {summary?.registered_orders ?? 0} Registered · {summary?.guest_orders ?? 0} Guest
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Active & Pending Fulfillment</p>
          <p className="font-mono-tabular text-2xl font-bold text-teal-700">
            {summary?.pending_orders ?? 0}
          </p>
          <p className="text-xs text-slate-500 font-mono-tabular">
            {summary?.completed_orders ?? 0} Delivered · {summary?.cancelled_orders ?? 0} Closed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Low & Out-of-Stock SKUs</p>
          <p className="font-mono-tabular text-2xl font-bold text-amber-700">
            {attentionStockCount}
          </p>
          <p className="text-xs text-slate-500 font-mono-tabular">
            {summary?.low_stock_products ?? 0} Low · {summary?.out_of_stock_products ?? 0} Out of stock
          </p>
        </div>
      </section>

      {/* Storefront Catalogue Snapshot (Always populated from live products) */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Live Storefront Catalogue ({productCount} Products · {categoryCount} Categories)
            </h2>
            <p className="text-xs text-slate-500">
              Quick snapshot of current products ready to edit, price, or adjust in stock.
            </p>
          </div>
          <Link to={ROUTES.ADMIN_PRODUCTS} className="text-xs font-medium text-teal-700 hover:underline">
            Manage All Products →
          </Link>
        </div>

        {products.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No products are in the database yet. Add your first product or run the sample catalogue seed.
            </p>
            <Link to={ROUTES.ADMIN_PRODUCTS}>
              <Button variant="primary" size="sm">
                Add Product
              </Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-6 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.slice(0, 6).map((prod) => {
                  const effectivePrice =
                    prod.discount_price !== null && prod.discount_price < prod.price
                      ? prod.discount_price
                      : prod.price;
                  const isLow = prod.stock_quantity <= prod.low_stock_threshold;
                  return (
                    <tr key={prod.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-3">
                          <ProductImageFrame
                            src={prod.primary_image_url}
                            alt={prod.name}
                            aspectClassName="w-10 h-10 rounded-md shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate max-w-[260px]">
                              {prod.name}
                            </p>
                            <p className="font-mono-tabular text-xs text-slate-500">{prod.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {prod.category?.name ?? 'Uncategorized'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatNaira(effectivePrice)}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-3 text-right font-mono-tabular font-semibold whitespace-nowrap',
                          prod.stock_quantity <= 0
                            ? 'text-red-700'
                            : isLow
                              ? 'text-amber-700'
                              : 'text-slate-900'
                        )}
                      >
                        {prod.stock_quantity}
                      </td>
                      <td className="px-6 py-3 text-right text-xs whitespace-nowrap">
                        <span
                          className={cn(
                            'font-semibold',
                            prod.is_active ? 'text-emerald-700' : 'text-slate-500'
                          )}
                        >
                          {prod.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Charts Row: Sales Over Time + Order Status Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Sales Over Time ({days} Days)
              </h2>
              <p className="text-xs text-slate-500">
                Daily confirmed revenue in NGN across Paystack and delivered POD orders.
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-700">
              {formatNaira(salesSeries.reduce((sum, s) => sum + Number(s.revenue || 0), 0))}
            </span>
          </div>

          {salesSeries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No sales data recorded in this period yet.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-end gap-1.5 h-44 pt-4">
                {salesSeries.map((pt) => {
                  const pct = Math.max(
                    pt.revenue > 0 ? 8 : 3,
                    Math.round((Number(pt.revenue) / maxRevenue) * 100)
                  );
                  return (
                    <div
                      key={pt.date}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                      title={`${pt.label}: ${formatNaira(pt.revenue)} (${pt.orders} order${pt.orders === 1 ? '' : 's'})`}
                    >
                      <div
                        className={cn(
                          'w-full rounded-t-sm transition-colors',
                          pt.revenue > 0
                            ? 'bg-teal-600 group-hover:bg-teal-700'
                            : 'bg-slate-200 group-hover:bg-slate-300'
                        )}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 border-t border-slate-100 pt-2">
                <span>{salesSeries[0]?.label}</span>
                <span>{salesSeries[Math.floor(salesSeries.length / 2)]?.label}</span>
                <span>{salesSeries[salesSeries.length - 1]?.label}</span>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Order Distribution
              </h2>
              <p className="text-xs text-slate-500">Breakdown by current fulfillment stage.</p>
            </div>
            <Link to={ROUTES.ADMIN_ORDERS} className="text-xs font-medium text-teal-700 hover:underline">
              All Orders
            </Link>
          </div>

          {orderDistribution.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No orders placed yet.
            </div>
          ) : (
            <div className="space-y-3">
              {orderDistribution.map((item) => {
                const share =
                  totalOrdersCount > 0 ? Math.round((item.count / totalOrdersCount) * 100) : 0;
                return (
                  <div key={item.status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {formatStatusLabel(item.status)}
                      </span>
                      <span className="font-mono-tabular text-slate-600">
                        {item.count} ({share}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-800"
                        style={{ width: `${Math.max(share, 3)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Best-Selling Products & Low-Stock Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Best-Selling Products
            </h2>
            <Link to={ROUTES.ADMIN_PRODUCTS} className="text-xs font-medium text-teal-700 hover:underline">
              Manage Catalogue
            </Link>
          </div>

          {(overview?.best_selling_products ?? []).length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Product sales rankings will populate as orders are placed.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Units</th>
                    <th className="px-6 py-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overview!.best_selling_products.map((prod) => (
                    <tr key={`${prod.product_id ?? prod.product_sku}`} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3">
                        <p className="font-medium text-slate-900 truncate max-w-[260px]">
                          {prod.product_name}
                        </p>
                        <p className="font-mono-tabular text-xs text-slate-500">{prod.product_sku}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">
                        {prod.units_sold}
                      </td>
                      <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-slate-900">
                        {formatNaira(prod.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Inventory Watchlist
            </h2>
            <Link to={ROUTES.ADMIN_INVENTORY} className="text-xs font-medium text-teal-700 hover:underline">
              Adjust Stock
            </Link>
          </div>

          {(overview?.low_stock_items ?? []).length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              All active SKUs are currently above their low-stock thresholds.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {overview!.low_stock_items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-6 py-3 hover:bg-slate-50/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{item.name}</p>
                    <p className="font-mono-tabular text-xs text-slate-500">
                      {item.sku} · Threshold {item.low_stock_threshold}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'font-mono-tabular text-xs font-semibold shrink-0',
                      item.stock_quantity <= 0 ? 'text-red-700' : 'text-amber-700'
                    )}
                  >
                    {item.stock_quantity === 0 ? 'Out of stock' : `${item.stock_quantity} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Recent Orders</h2>
          <Link to={ROUTES.ADMIN_ORDERS} className="text-xs font-medium text-teal-700 hover:underline">
            View All Orders →
          </Link>
        </div>

        {(overview?.recent_orders ?? []).length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No customer or guest orders recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Order Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Fulfillment</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-6 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview!.recent_orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-mono-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                      <Link
                        to={`${ROUTES.ADMIN_ORDERS}?search=${encodeURIComponent(order.order_number)}`}
                        className="text-teal-700 hover:underline"
                      >
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 truncate max-w-[200px]">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {order.is_guest ? 'Guest' : 'Registered'} · {order.customer_email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={cn('font-semibold', getStatusColorClass(order.payment_status))}>
                        {formatStatusLabel(order.payment_status)}
                      </span>
                      <span className="block text-slate-500">
                        {order.payment_method === 'paystack' ? 'Paystack' : 'Pay on Delivery'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={cn('font-semibold', getStatusColorClass(order.order_status))}>
                        {formatStatusLabel(order.order_status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                      {new Date(order.created_at).toLocaleDateString('en-NG', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {formatNaira(order.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
