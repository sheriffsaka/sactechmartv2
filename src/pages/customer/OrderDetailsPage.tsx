import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  CreditCard,
  Package,
  Printer,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { accountService } from '@/src/services/account.service';
import { paymentService } from '@/src/services/payment.service';
import type { CustomerOrderDetailData, OrderStatus } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';

const FULFILLMENT_STEPS: Array<{ status: OrderStatus; label: string; shortLabel: string }> = [
  { status: 'pending_payment', label: 'Pending Payment', shortLabel: 'Payment' },
  { status: 'payment_confirmed', label: 'Payment Confirmed', shortLabel: 'Confirmed' },
  { status: 'processing', label: 'Processing', shortLabel: 'Processing' },
  { status: 'ready_for_dispatch', label: 'Ready for Dispatch', shortLabel: 'Dispatch' },
  { status: 'shipped', label: 'Shipped', shortLabel: 'Shipped' },
  { status: 'out_for_delivery', label: 'Out for Delivery', shortLabel: 'Out Soon' },
  { status: 'delivered', label: 'Delivered', shortLabel: 'Delivered' },
];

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
    return 'text-slate-700';
  }
  return 'text-teal-700';
}

export const OrderDetailsPage: React.FC = () => {
  const { orderNumber } = useParams<{ orderNumber?: string }>();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<CustomerOrderDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initializingPayment, setInitializingPayment] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const userId = user?.id ?? null;

  const loadOrder = useCallback(async () => {
    if (!userId || !orderNumber) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const res = await accountService.getCustomerOrderDetail(userId, orderNumber);
    if (res.error) {
      setError(res.error);
      setDetail(null);
    } else {
      setDetail(res.data);
    }
    setLoading(false);
  }, [userId, orderNumber]);

  useEffect(() => {
    if (!authLoading) {
      void loadOrder();
    }
  }, [authLoading, loadOrder]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <EmptyState
        title="Sign in to track your order"
        description="View full order tracking history and delivery status updates from your customer account, or look up a guest order by email."
        action={
          <Link
            to={`${ROUTES.LOGIN}?redirect=${encodeURIComponent(
              orderNumber ? `/my-orders/${orderNumber}` : ROUTES.MY_ORDERS
            )}`}
          >
            <Button variant="primary">Sign In</Button>
          </Link>
        }
        secondaryAction={
          <Link to={ROUTES.ORDER_CONFIRMATION}>
            <Button variant="outline">Lookup Guest Order</Button>
          </Link>
        }
      />
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load order details"
        description={error}
        action={
          <Button variant="primary" onClick={() => void loadOrder()}>
            Retry
          </Button>
        }
        secondaryAction={
          <Link to={ROUTES.MY_ORDERS}>
            <Button variant="outline">Back to My Orders</Button>
          </Link>
        }
      />
    );
  }

  if (!detail) {
    return (
      <EmptyState
        title="Order not found"
        description="This order reference does not match any order on your SactechMart account."
        action={
          <Link to={ROUTES.MY_ORDERS}>
            <Button variant="primary" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Back to My Orders
            </Button>
          </Link>
        }
      />
    );
  }

  const { order, items, payments, status_history, reservation_expires_at } = detail;
  const isTerminated = order.order_status === 'cancelled' || order.order_status === 'refunded';
  const activeStepIndex = FULFILLMENT_STEPS.findIndex((step) => step.status === order.order_status);
  const latestPayment = payments[0] ?? null;

  const isPaystackPending =
    order.payment_method === 'paystack' &&
    order.payment_status === 'pending' &&
    order.order_status === 'pending_payment';

  const handleCompletePaystackPayment = async () => {
    setInitializingPayment(true);
    const res = await paymentService.initializePaystackPayment({
      orderNumber: order.order_number,
      customerEmail: order.customer_email,
    });
    setInitializingPayment(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Payment initialization failed',
        message: res.error ?? 'Unable to connect to Paystack right now.',
        variant: 'error',
      });
      return;
    }

    paymentService.savePendingPaymentContext({
      orderNumber: res.data.order_number,
      customerEmail: order.customer_email,
      reference: res.data.reference,
    });
    window.location.assign(res.data.authorization_url);
  };

  const handleVerifyPayment = async () => {
    if (!latestPayment?.payment_reference) return;

    setVerifyingPayment(true);
    const res = await paymentService.verifyPaystackPayment(
      latestPayment.payment_reference,
      order.order_number
    );
    setVerifyingPayment(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Verification unavailable',
        message: res.error ?? 'Unable to verify payment right now.',
        variant: 'error',
      });
      return;
    }

    if (res.data.verified) {
      showToast({
        title: 'Payment confirmed',
        message: `Transaction ${latestPayment.payment_reference} verified.`,
        variant: 'success',
      });
      await loadOrder();
    } else {
      showToast({
        title: 'Payment pending',
        message: res.data.gateway_response || 'Transaction is not settled yet.',
        variant: 'warning',
      });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {/* Top Return & Print Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to={ROUTES.MY_ORDERS}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to My Orders</span>
        </Link>

        <Button
          variant="outline"
          size="sm"
          onClick={() => window.print()}
          leftIcon={<Printer className="w-4 h-4" />}
        >
          Print Order Summary
        </Button>
      </div>

      {/* Order Header & Status Overview */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Placed {new Date(order.created_at).toLocaleString('en-NG')}</span>
              <span aria-hidden="true">·</span>
              <span>
                {order.payment_method === 'paystack' ? 'Paystack Online' : 'Pay on Delivery'}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 font-mono-tabular">
              {order.order_number}
            </h1>
          </div>

          <div className="flex flex-wrap sm:flex-col sm:items-end gap-2 text-sm">
            <span className={cn('font-display font-semibold', getStatusTextClass(order.order_status))}>
              {formatStatusLabel(order.order_status)}
            </span>
            <span className="text-xs text-slate-500">
              Payment:{' '}
              <span className={cn('font-semibold', getStatusTextClass(order.payment_status))}>
                {formatStatusLabel(order.payment_status)}
              </span>
            </span>
          </div>
        </div>

        {/* 9-Stage Fulfillment Progress Tracker */}
        {isTerminated ? (
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 sm:p-5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-display text-sm font-semibold text-red-900">
                Order {formatStatusLabel(order.order_status)}
              </p>
              <p className="text-xs text-red-800 leading-relaxed">
                {order.order_status === 'refunded'
                  ? 'This order has been refunded. Check the status timeline below for processing notes.'
                  : 'This order was cancelled and reserved inventory has been returned to stock.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Fulfillment Progress
              </h2>
              <span className="font-mono-tabular text-xs text-slate-500">
                Stage {Math.max(1, activeStepIndex + 1)} of {FULFILLMENT_STEPS.length}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {FULFILLMENT_STEPS.map((step, index) => {
                const isDone = activeStepIndex > index || order.order_status === 'delivered';
                const isCurrent = activeStepIndex === index && order.order_status !== 'delivered';

                return (
                  <div
                    key={step.status}
                    className={cn(
                      'rounded-lg border p-3 transition-colors space-y-2',
                      isDone
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : isCurrent
                          ? 'border-teal-600 bg-teal-50/60'
                          : 'border-slate-200 bg-slate-50/60'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular text-xs font-semibold text-slate-500">
                        0{index + 1}
                      </span>
                      {isDone ? (
                        <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                      ) : isCurrent ? (
                        <Truck className="w-4 h-4 text-teal-700" aria-hidden="true" />
                      ) : (
                        <Package className="w-4 h-4 text-slate-300" aria-hidden="true" />
                      )}
                    </div>
                    <p
                      className={cn(
                        'text-xs font-medium leading-snug',
                        isDone
                          ? 'text-emerald-900'
                          : isCurrent
                            ? 'text-teal-900 font-semibold'
                            : 'text-slate-500'
                      )}
                    >
                      {step.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Paystack Recovery Action Bar */}
        {isPaystackPending && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 sm:p-5 space-y-3 print:hidden">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-sm text-slate-900">
                  Awaiting Paystack payment confirmation
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Complete your checkout payment on Paystack
                  {reservation_expires_at
                    ? ` (inventory reserved until ${new Date(reservation_expires_at).toLocaleTimeString('en-NG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })})`
                    : ''}
                  .
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="sm"
                isLoading={initializingPayment}
                onClick={() => void handleCompletePaystackPayment()}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                Complete Payment with Paystack
              </Button>
              {latestPayment?.payment_reference && (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={verifyingPayment}
                  onClick={() => void handleVerifyPayment()}
                  leftIcon={<RefreshCw className="w-4 h-4" />}
                >
                  Verify Payment Status
                </Button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Main Content Grid: Items & Timeline | Delivery & Totals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Ordered Items */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              Items in This Order ({items.reduce((sum, i) => sum + i.quantity, 0)})
            </h2>
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const canReviewItem =
                  !isTerminated &&
                  (order.payment_status === 'paid' || order.order_status === 'delivered') &&
                  Boolean(item.product_slug);

                return (
                  <div
                    key={item.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImageFrame
                        src={item.product_image}
                        alt={item.product_name}
                        aspectClassName="w-14 h-14 rounded-lg shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.product_name}
                        </p>
                        <p className="font-mono-tabular text-xs text-slate-500">
                          SKU: {item.product_sku} · {item.quantity} × {formatNaira(item.unit_price)}
                        </p>
                        {canReviewItem && item.product_slug && (
                          <Link
                            to={`${ROUTES.PRODUCT}${encodeURIComponent(item.product_slug)}#customer-reviews`}
                            className="inline-block text-xs font-medium text-teal-700 hover:text-teal-800 pt-0.5 print:hidden"
                          >
                            Review item →
                          </Link>
                        )}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-sm font-semibold text-slate-900 shrink-0">
                      {formatNaira(item.subtotal)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chronological Status History */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              Status History Timeline
            </h2>

            {status_history.length === 0 ? (
              <p className="text-sm text-slate-500">
                Order created on {new Date(order.created_at).toLocaleString('en-NG')}.
              </p>
            ) : (
              <ol className="space-y-4">
                {status_history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-slate-100 pb-3.5 last:border-b-0 last:pb-0"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatStatusLabel(entry.new_status)}
                      </p>
                      {entry.previous_status && (
                        <p className="text-xs text-slate-500">
                          Updated from {formatStatusLabel(entry.previous_status)}
                        </p>
                      )}
                      {entry.notes && (
                        <p className="text-xs text-slate-600 leading-relaxed">{entry.notes}</p>
                      )}
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
                      {new Date(entry.created_at).toLocaleString('en-NG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        {/* Right Sidebar: Delivery, Payment Breakdown & Transactions */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm">
            <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              Delivery Address
            </h2>
            <p className="font-medium text-slate-900">{order.customer_name}</p>
            <p className="text-slate-600">{order.customer_email}</p>
            <p className="font-mono-tabular text-slate-600">{order.customer_phone}</p>
            <p className="text-slate-700 leading-relaxed pt-1">{order.delivery_address}</p>
            {order.delivery_instructions && (
              <p className="text-xs text-slate-500 pt-1">
                Instructions: {order.delivery_instructions}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-3 text-sm">
            <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-200 pb-3">
              Payment Summary
            </h2>
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono-tabular font-medium text-slate-900">
                {formatNaira(order.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Delivery Fee</span>
              <span className="font-mono-tabular font-medium text-slate-900">
                {order.delivery_fee === 0 ? 'Free' : formatNaira(order.delivery_fee)}
              </span>
            </div>
            {order.discount_amount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono-tabular font-medium">
                  -{formatNaira(order.discount_amount)}
                </span>
              </div>
            )}
            {order.tax_amount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatNaira(order.tax_amount)}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-3">
              <span className="font-display font-bold text-slate-900">Total Amount</span>
              <span className="font-mono-tabular text-lg font-bold text-slate-900">
                {formatNaira(order.total_amount)}
              </span>
            </div>
          </div>

          {payments.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <ShieldCheck className="w-4 h-4 text-teal-700" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Payment Transactions
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {payments.map((payment) => (
                  <div key={payment.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-medium text-slate-900 truncate">
                        {payment.payment_reference}
                      </span>
                      <span className={cn('text-xs font-semibold', getStatusTextClass(payment.status))}>
                        {formatStatusLabel(payment.status)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {payment.payment_provider.toUpperCase()}
                        {payment.channel ? ` · ${payment.channel.replace(/_/g, ' ')}` : ''}
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        {formatNaira(payment.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
