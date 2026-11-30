import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package, Search, ShoppingBag } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useAuth } from '@/src/hooks/useAuth';
import { ROUTES } from '@/src/lib/config';
import { accountService } from '@/src/services/account.service';
import type { CustomerOrderSummary } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';

type OrderFilterTab = 'all' | 'current' | 'completed' | 'cancelled';

const CURRENT_STATUSES = new Set([
  'pending_payment',
  'payment_confirmed',
  'processing',
  'ready_for_dispatch',
  'shipped',
  'out_for_delivery',
]);

function formatStatusLabel(raw: string): string {
  return raw
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getStatusTextClass(status: string): string {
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

export const MyOrdersPage: React.FC = () => {
  const { user, isAuthenticated, isLoading: authLoading, isConfigured } = useAuth();
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const userId = user?.id ?? null;

  const loadOrders = useCallback(async () => {
    if (!userId) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const res = await accountService.getCustomerOrders(userId);
    if (res.error) {
      setError(res.error);
      setOrders([]);
    } else {
      setOrders(res.data ?? []);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    if (!authLoading) {
      void loadOrders();
    }
  }, [authLoading, loadOrders]);

  const counts = useMemo(() => {
    let current = 0;
    let completed = 0;
    let cancelled = 0;
    for (const order of orders) {
      if (CURRENT_STATUSES.has(order.order_status)) current += 1;
      else if (order.order_status === 'delivered') completed += 1;
      else if (order.order_status === 'cancelled' || order.order_status === 'refunded') {
        cancelled += 1;
      }
    }
    return { all: orders.length, current, completed, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeTab === 'current' && !CURRENT_STATUSES.has(order.order_status)) return false;
      if (activeTab === 'completed' && order.order_status !== 'delivered') return false;
      if (
        activeTab === 'cancelled' &&
        order.order_status !== 'cancelled' &&
        order.order_status !== 'refunded'
      ) {
        return false;
      }
      if (query) {
        const matchesNumber = order.order_number.toLowerCase().includes(query);
        const matchesProduct = (order.preview_item_name ?? '').toLowerCase().includes(query);
        return matchesNumber || matchesProduct;
      }
      return true;
    });
  }, [orders, activeTab, searchTerm]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <EmptyState
        title="Sign in to view your order history"
        description={
          isConfigured
            ? 'Access past receipts, live fulfillment progress, and payment verification for all orders placed with your account.'
            : 'Connect Supabase and sign in to view your customer order history.'
        }
        action={
          <Link to={`${ROUTES.LOGIN}?redirect=${encodeURIComponent(ROUTES.MY_ORDERS)}`}>
            <Button variant="primary">Sign In</Button>
          </Link>
        }
        secondaryAction={
          <Link to={ROUTES.ORDER_CONFIRMATION}>
            <Button variant="outline">Track a Guest Order</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">Customer Account</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">My Orders</h1>
          <p className="text-sm text-slate-600">
            Review order receipts, complete pending Paystack payments, and follow real-time dispatch progress.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link to={ROUTES.MY_ACCOUNT}>
            <Button variant="outline" size="sm">
              Account Overview
            </Button>
          </Link>
          <Link to={ROUTES.SHOP}>
            <Button variant="primary" size="sm" leftIcon={<ShoppingBag className="w-4 h-4" />}>
              Shop Catalogue
            </Button>
          </Link>
        </div>
      </div>

      {/* Filter Segmented Tabs & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'current', label: `Current (${counts.current})` },
              { id: 'completed', label: `Completed (${counts.completed})` },
              { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-tabular',
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full md:w-72">
          <Input
            placeholder="Search order # or product..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            aria-label="Search orders by reference number or product name"
          />
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load orders"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadOrders()}>
              Retry
            </Button>
          }
        />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          title={orders.length === 0 ? 'No orders placed yet' : 'No matching orders found'}
          description={
            orders.length === 0
              ? 'When you place an order while signed in, it will appear here with live tracking updates.'
              : 'Try adjusting your status filter or search reference number.'
          }
          icon={<Package className="w-6 h-6" />}
          action={
            orders.length === 0 ? (
              <Link to={ROUTES.SHOP}>
                <Button variant="primary">Start Shopping</Button>
              </Link>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  setActiveTab('all');
                  setSearchTerm('');
                }}
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => (
            <article
              key={order.id}
              className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 transition-colors hover:border-slate-300"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <ProductImageFrame
                    src={order.preview_item_image}
                    alt={order.preview_item_name ?? order.order_number}
                    aspectClassName="w-16 h-16 rounded-lg shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-tabular font-semibold text-slate-900">
                        {order.order_number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(order.created_at).toLocaleDateString('en-NG', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {order.item_count} {order.item_count === 1 ? 'item' : 'items'}
                      </span>
                    </div>

                    <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                      {order.preview_item_name || 'SactechMart Order'}
                      {order.item_count > 1 ? ` & ${order.item_count - 1} more` : ''}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={cn('font-semibold', getStatusTextClass(order.order_status))}>
                        {formatStatusLabel(order.order_status)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        /
                      </span>
                      <span className="text-slate-600">
                        {order.payment_method === 'paystack' ? 'Paystack' : 'Pay on Delivery'} (
                        <span className={cn('font-medium', getStatusTextClass(order.payment_status))}>
                          {formatStatusLabel(order.payment_status)}
                        </span>
                        )
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <span className="font-mono-tabular text-lg font-bold text-slate-900">
                    {formatNaira(order.total_amount)}
                  </span>

                  <Link to={`/my-orders/${encodeURIComponent(order.order_number)}`}>
                    <Button
                      variant="outline"
                      size="sm"
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    >
                      Track Order
                    </Button>
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
