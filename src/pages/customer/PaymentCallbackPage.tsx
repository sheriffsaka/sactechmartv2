import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { ROUTES } from '@/src/lib/config';
import { paymentService } from '@/src/services/payment.service';
import type { PaystackVerifyResult } from '@/src/types/database.types';
import { useToast } from '@/src/hooks/useToast';
import { formatNaira } from '@/src/utils/currency';

export const PaymentCallbackPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const pendingContext = paymentService.readPendingPaymentContext();
  const reference = (
    searchParams.get('reference') ||
    searchParams.get('trxref') ||
    pendingContext?.reference ||
    ''
  ).trim();
  const orderNumberHint = (
    searchParams.get('orderNumber') ||
    pendingContext?.orderNumber ||
    ''
  ).trim();

  const [verifying, setVerifying] = useState<boolean>(Boolean(reference));
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [result, setResult] = useState<PaystackVerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runVerification = useCallback(async () => {
    if (!reference) {
      setVerifying(false);
      setError('No Paystack transaction reference was found in the callback URL.');
      return;
    }

    setVerifying(true);
    setError(null);
    const res = await paymentService.verifyPaystackPayment(reference, orderNumberHint || null);
    setVerifying(false);

    if (res.error || !res.data) {
      setError(res.error ?? 'Could not verify payment with Paystack.');
      setResult(null);
      return;
    }

    setResult(res.data);
    if (res.data.verified) {
      paymentService.clearPendingPaymentContext();
    }
  }, [reference, orderNumberHint]);

  useEffect(() => {
    void runVerification();
  }, [runVerification]);

  const resolvedOrderNumber = result?.order_number || orderNumberHint;
  const resolvedEmail = result?.customer_email || pendingContext?.customerEmail || '';

  const confirmationHref = resolvedOrderNumber
    ? resolvedEmail
      ? `${ROUTES.ORDER_CONFIRMATION}/${encodeURIComponent(resolvedOrderNumber)}?email=${encodeURIComponent(resolvedEmail)}`
      : `${ROUTES.ORDER_CONFIRMATION}/${encodeURIComponent(resolvedOrderNumber)}`
    : ROUTES.ORDER_CONFIRMATION;

  const handleRetryPayment = async () => {
    if (!resolvedOrderNumber) return;
    setRetryingPayment(true);
    const initRes = await paymentService.initializePaystackPayment({
      orderNumber: resolvedOrderNumber,
      customerEmail: resolvedEmail || undefined,
    });
    setRetryingPayment(false);

    if (initRes.error || !initRes.data) {
      showToast({
        title: 'Unable to restart Paystack checkout',
        message: initRes.error ?? 'Please open your order details page to check order status.',
        variant: 'error',
      });
      return;
    }

    paymentService.savePendingPaymentContext({
      orderNumber: initRes.data.order_number,
      customerEmail: resolvedEmail,
      reference: initRes.data.reference,
    });
    window.location.assign(initRes.data.authorization_url);
  };

  if (verifying) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-200">
            <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-slate-900">
              Verifying Your Paystack Payment
            </h1>
            <p className="text-sm text-slate-600">
              Confirming transaction details securely with Paystack and updating your order.
            </p>
          </div>
          {reference && (
            <p className="font-mono-tabular text-xs text-slate-500">
              Reference: {reference}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (result?.verified) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4 border-b border-slate-100 pb-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-emerald-700">Payment Verified</p>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Your payment was successful
              </h1>
              <p className="text-sm text-slate-600">
                Paystack confirmed your transaction and your inventory reservation has been committed.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {resolvedOrderNumber && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
                <p className="text-xs text-slate-500">Order Reference</p>
                <p className="font-mono-tabular font-semibold text-slate-900">
                  {resolvedOrderNumber}
                </p>
              </div>
            )}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
              <p className="text-xs text-slate-500">Paystack Reference</p>
              <p className="font-mono-tabular font-semibold text-slate-900 break-all">
                {result.payment_reference || reference}
              </p>
            </div>
            {typeof result.amount === 'number' && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
                <p className="text-xs text-slate-500">Verified Amount</p>
                <p className="font-mono-tabular font-semibold text-slate-900">
                  {formatNaira(result.amount)}
                </p>
              </div>
            )}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1">
              <p className="text-xs text-slate-500">Payment Channel</p>
              <p className="font-display font-semibold text-slate-900 capitalize">
                {result.channel ? result.channel.replace(/_/g, ' ') : 'Paystack'}
              </p>
            </div>
          </div>

          {result.stock_attention_required && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              Your payment succeeded right after the 15-minute reservation window elapsed. Our fulfillment team has been flagged to verify remaining inventory.
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link to={confirmationHref} className="flex-1">
              <Button variant="primary" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />}>
                View Order Confirmation
              </Button>
            </Link>
            <Link to={ROUTES.SHOP}>
              <Button variant="outline">Continue Shopping</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4 border-b border-slate-100 pb-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-amber-700">Payment Not Confirmed</p>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              We could not confirm this payment yet
            </h1>
            <p className="text-sm text-slate-600">
              {error ||
                result?.gateway_response ||
                'The Paystack transaction was cancelled, abandoned, or is still pending confirmation.'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5">
          {resolvedOrderNumber && (
            <p>
              Order Reference:{' '}
              <span className="font-mono-tabular font-semibold text-slate-900">
                {resolvedOrderNumber}
              </span>
            </p>
          )}
          {reference && (
            <p>
              Transaction Reference:{' '}
              <span className="font-mono-tabular font-semibold text-slate-900 break-all">
                {reference}
              </span>
            </p>
          )}
          <p className="flex items-center gap-1.5 pt-1 text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            Orders are only marked paid after backend verification or signed Paystack webhook confirmation.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          {reference && (
            <Button
              variant="outline"
              onClick={() => void runVerification()}
              leftIcon={<RefreshCw className="w-4 h-4" />}
            >
              Re-verify Status
            </Button>
          )}
          {resolvedOrderNumber && (
            <Button
              variant="primary"
              isLoading={retryingPayment}
              onClick={() => void handleRetryPayment()}
              leftIcon={<CreditCard className="w-4 h-4" />}
            >
              Retry Paystack Payment
            </Button>
          )}
          <Link to={confirmationHref}>
            <Button variant="ghost">View Order Details</Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
