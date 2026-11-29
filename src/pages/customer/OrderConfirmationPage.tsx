import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { checkoutService } from '@/src/services/checkout.service';
import { paymentService } from '@/src/services/payment.service';
import type { OrderConfirmationDetails } from '@/src/types/database.types';
import { formatNaira } from '@/src/utils/currency';
import { isValidEmail, validateRequired } from '@/src/utils/validation';

function formatStatusLabel(raw: string): string {
  return raw
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const OrderConfirmationPage: React.FC = () => {
  const { orderNumber: paramOrderNumber } = useParams<{ orderNumber?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const stateConfirmation = (location.state as { confirmation?: OrderConfirmationDetails } | null)
    ?.confirmation;
  const emailQuery = searchParams.get('email') ?? '';

  const [lookupOrderNumber, setLookupOrderNumber] = useState(paramOrderNumber ?? '');
  const [lookupEmail, setLookupEmail] = useState(emailQuery || user?.email || '');
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [confirmation, setConfirmation] = useState<OrderConfirmationDetails | null>(
    stateConfirmation ?? null
  );
  const [loading, setLoading] = useState<boolean>(
    Boolean(paramOrderNumber && !stateConfirmation)
  );
  const [error, setError] = useState<string | null>(null);
  const [initializingPayment, setInitializingPayment] = useState(false);
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  const fetchOrder = useCallback(async (orderRef: string, email: string) => {
    setLoading(true);
    setError(null);
    const res = await checkoutService.getOrderConfirmation(orderRef, email || null);
    setLoading(false);

    if (res.error) {
      setError(res.error);
      setConfirmation(null);
      return;
    }

    if (!res.data) {
      setError('No matching order was found for that reference and email combination.');
      setConfirmation(null);
      return;
    }

    setConfirmation(res.data);
  }, []);

  useEffect(() => {
    if (stateConfirmation) {
      setConfirmation(stateConfirmation);
      setLoading(false);
      return;
    }

    if (paramOrderNumber && (isAuthenticated || emailQuery)) {
      void fetchOrder(paramOrderNumber, emailQuery);
    } else {
      setLoading(false);
    }
  }, [paramOrderNumber, emailQuery, isAuthenticated, stateConfirmation, fetchOrder]);

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const refErr = validateRequired(lookupOrderNumber, 'Order reference');
    const emailErr = !isAuthenticated
      ? validateRequired(lookupEmail, 'Email address') ||
        (!isValidEmail(lookupEmail) ? 'Enter a valid email address.' : null)
      : null;

    if (refErr || emailErr) {
      setLookupError(refErr || emailErr);
      return;
    }

    setLookupError(null);
    if (lookupEmail.trim()) {
      setSearchParams({ email: lookupEmail.trim() });
    }
    await fetchOrder(lookupOrderNumber.trim(), lookupEmail.trim());
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  // Secure Guest Order Verification Form when no order loaded yet
  if (!confirmation) {
    return (
      <div className="mx-auto max-w-lg py-6 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-500">Order Retrieval & Tracking</p>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Verify Your Order
            </h1>
            <p className="text-sm text-slate-600">
              Enter your order reference number and the email address used at checkout to view your confirmation and status.
            </p>
          </div>

          {(error || lookupError) && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800" role="alert">
              {lookupError || error}
            </div>
          )}

          <form onSubmit={handleLookupSubmit} noValidate className="space-y-4">
            <Input
              label="Order reference number"
              placeholder="STM-20261128-XXXXXX"
              value={lookupOrderNumber}
              onChange={(e) => setLookupOrderNumber(e.target.value)}
              required
            />
            {!isAuthenticated && (
              <Input
                label="Checkout email address"
                type="email"
                placeholder="you@example.com"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                required
              />
            )}
            <Button type="submit" variant="primary" fullWidth leftIcon={<Search className="w-4 h-4" />}>
              Retrieve Order Confirmation
            </Button>
          </form>

          <div className="border-t border-slate-100 pt-4 text-center">
            <Link to={ROUTES.SHOP} className="text-xs font-medium text-teal-700 hover:text-teal-800">
              Continue Shopping →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { order, items, reservation_expires_at, latest_payment } = confirmation;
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

  const handleVerifyLatestPayment = async () => {
    const ref = latest_payment?.payment_reference;
    if (!ref) return;

    setVerifyingPayment(true);
    const res = await paymentService.verifyPaystackPayment(ref, order.order_number);
    setVerifyingPayment(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Verification unavailable',
        message: res.error ?? 'Could not verify transaction with Paystack.',
        variant: 'error',
      });
      return;
    }

    if (res.data.verified) {
      showToast({
        title: 'Payment confirmed',
        message: `Transaction ${ref} verified and settled.`,
        variant: 'success',
      });
      await fetchOrder(order.order_number, emailQuery || order.customer_email);
    } else {
      showToast({
        title: 'Payment still pending',
        message: res.data.gateway_response || 'Transaction has not succeeded yet.',
        variant: 'warning',
      });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Confirmation Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-6">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">Order Confirmation</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Thank you, {order.customer_name}
              </h1>
              <p className="text-sm text-slate-600">
                Order Reference:{' '}
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {order.order_number}
                </span>
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="w-4 h-4" />}
            className="print:hidden"
          >
            Print Receipt
          </Button>
        </div>

        {/* Status Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
            <p className="text-xs text-slate-500">Order Status</p>
            <p className="font-display font-semibold text-slate-900">
              {formatStatusLabel(order.order_status)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
            <p className="text-xs text-slate-500">Payment Method</p>
            <p className="font-display font-semibold text-slate-900">
              {order.payment_method === 'paystack' ? 'Paystack Online' : 'Pay on Delivery'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
            <p className="text-xs text-slate-500">Payment Status</p>
            <p className="font-display font-semibold text-slate-900">
              {formatStatusLabel(order.payment_status)}
            </p>
          </div>
        </div>

        {/* Verified Payment Details */}
        {order.payment_status === 'paid' && latest_payment && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs text-slate-700">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-slate-900">
                  Paystack transaction verified
                </p>
                <p className="font-mono-tabular text-slate-600">
                  Ref: {latest_payment.payment_reference}
                  {latest_payment.channel ? ` · ${latest_payment.channel.replace(/_/g, ' ')}` : ''}
                </p>
              </div>
            </div>
            {latest_payment.verified_at && (
              <span className="font-mono-tabular text-slate-500">
                Verified {new Date(latest_payment.verified_at).toLocaleString('en-NG')}
              </span>
            )}
          </div>
        )}

        {/* Paystack Action Bar for Pending Orders */}
        {isPaystackPending && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 sm:p-5 space-y-3">
            <div className="flex items-start gap-3 text-sm text-slate-800">
              <Clock className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">
                  Inventory reserved — complete your Paystack payment
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Your order items are reserved
                  {reservation_expires_at
                    ? ` until ${new Date(reservation_expires_at).toLocaleTimeString('en-NG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''}
                  . Click below to pay securely on Paystack or verify an already-completed transfer.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1 print:hidden">
              <Button
                variant="primary"
                size="sm"
                isLoading={initializingPayment}
                onClick={() => void handleCompletePaystackPayment()}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                Complete Payment with Paystack
              </Button>
              {latest_payment?.payment_reference && (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={verifyingPayment}
                  onClick={() => void handleVerifyLatestPayment()}
                  leftIcon={<RefreshCw className="w-4 h-4" />}
                >
                  Verify Payment Status
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Purchased Items & Delivery Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
            Purchased Products
          </h2>

          {items.length === 0 ? (
            <EmptyState
              title="No line items found"
              description="Order item records could not be retrieved."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductImageFrame
                      src={item.product_image}
                      alt={item.product_name}
                      aspectClassName="w-14 h-14 rounded-lg shrink-0"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-slate-900 truncate">{item.product_name}</p>
                      <p className="font-mono-tabular text-xs text-slate-500">
                        SKU: {item.product_sku} · {item.quantity} × {formatNaira(item.unit_price)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-slate-900 shrink-0">
                    {formatNaira(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm">
            <h2 className="font-display text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
              Delivery Details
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
              Payment Breakdown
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
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={ROUTES.SHOP}>
          <Button variant="primary" leftIcon={<ShoppingBag className="w-4 h-4" />}>
            Continue Shopping
          </Button>
        </Link>
        {isAuthenticated && (
          <Link to={ROUTES.MY_ORDERS}>
            <Button variant="outline">View My Orders</Button>
          </Link>
        )}
      </div>
    </div>
  );
};
