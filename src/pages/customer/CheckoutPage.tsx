import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Plus,
  Tag,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Select } from '@/src/components/common/Select';
import { Skeleton } from '@/src/components/common/Skeleton';
import { Textarea } from '@/src/components/common/Textarea';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useAuth } from '@/src/hooks/useAuth';
import { useCart } from '@/src/hooks/useCart';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { checkoutService } from '@/src/services/checkout.service';
import { paymentService } from '@/src/services/payment.service';
import type { Address, CheckoutQuote, PaymentMethod } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';
import { getExistingGuestToken, hashGuestToken } from '@/src/utils/guestToken';
import { NIGERIAN_STATE_OPTIONS } from '@/src/utils/nigerianStates';
import { isValidEmail, isValidNigerianPhone, validateRequired } from '@/src/utils/validation';

interface CheckoutFormErrors {
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  addressLine?: string | null;
  city?: string | null;
  state?: string | null;
  paymentMethod?: string | null;
}

const CHECKOUT_STEPS = [
  '1. Cart',
  '2. Contact',
  '3. Delivery',
  '4. Summary',
  '5. Payment',
  '6. Confirmation',
];

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user, isConfigured } = useAuth();
  const { items, itemCount, subtotal, hasStockIssues, isLoading: cartLoading, refreshCart } = useCart();
  const { showToast } = useToast();

  // Stable idempotency key per checkout attempt
  const [idempotencyKey] = useState<string>(() => createIdempotencyKey());

  // Customer info
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Saved addresses for registered customers
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [saveNewAddress, setSaveNewAddress] = useState(false);

  // Delivery details
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('Lagos');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  const [searchParams] = useSearchParams();
  const initialCoupon = searchParams.get('coupon')?.trim().toUpperCase() || '';

  // Coupon & server quote
  const [couponInput, setCouponInput] = useState(initialCoupon);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(initialCoupon || null);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Payment & submission
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('paystack');
  const [errors, setErrors] = useState<CheckoutFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  // Auto-populate registered user profile & saved addresses
  useEffect(() => {
    if (!isConfigured || !isAuthenticated || !user?.id) return;

    let active = true;
    const loadCustomerData = async () => {
      const [profileRes, addressesRes] = await Promise.all([
        checkoutService.getCustomerProfile(user.id),
        checkoutService.getSavedAddresses(user.id),
      ]);

      if (!active) return;

      if (profileRes.data) {
        setCustomerName((prev) => prev || profileRes.data!.full_name || '');
        setCustomerEmail((prev) => prev || profileRes.data!.email || user.email || '');
        setCustomerPhone((prev) => prev || profileRes.data!.phone || '');
      } else if (user.email) {
        setCustomerEmail((prev) => prev || user.email || '');
      }

      const addresses = addressesRes.data ?? [];
      setSavedAddresses(addresses);
      if (addresses.length > 0) {
        const defaultAddr = addresses.find((a) => a.is_default) ?? addresses[0];
        setSelectedAddressId(defaultAddr.id);
        setAddressLine(defaultAddr.address_line);
        setCity(defaultAddr.city);
        setState(defaultAddr.state);
        if (!customerPhone && defaultAddr.phone) {
          setCustomerPhone(defaultAddr.phone);
        }
        if (!customerName && defaultAddr.full_name) {
          setCustomerName(defaultAddr.full_name);
        }
      }
    };

    void loadCustomerData();
    return () => {
      active = false;
    };
  }, [isConfigured, isAuthenticated, user?.id, user?.email]);

  const handleSelectAddress = (addressId: string) => {
    setSelectedAddressId(addressId);
    if (addressId === 'new') {
      setAddressLine('');
      setCity('');
      return;
    }
    const found = savedAddresses.find((a) => a.id === addressId);
    if (found) {
      setAddressLine(found.address_line);
      setCity(found.city);
      setState(found.state);
      if (found.full_name && !customerName.trim()) setCustomerName(found.full_name);
      if (found.phone && !customerPhone.trim()) setCustomerPhone(found.phone);
    }
  };

  // Fetch live server-side checkout quote whenever state, coupon, or cart changes
  const fetchQuote = useCallback(
    async (targetState: string, coupon: string | null) => {
      if (!isConfigured || items.length === 0) {
        setQuote(null);
        return;
      }

      setQuoteLoading(true);
      setQuoteError(null);
      let guestHash: string | null = null;
      if (!isAuthenticated) {
        const raw = getExistingGuestToken();
        guestHash = raw ? await hashGuestToken(raw) : null;
      }

      const res = await checkoutService.getCheckoutQuote(targetState, coupon, guestHash);
      setQuoteLoading(false);

      if (res.error || !res.data) {
        setQuoteError(res.error ?? 'Unable to calculate order summary.');
        return;
      }

      setQuote(res.data);
      // Adjust selected payment method if currently disabled in store_settings
      if (!res.data.payment_methods.paystack && res.data.payment_methods.pay_on_delivery) {
        setPaymentMethod('pay_on_delivery');
      } else if (res.data.payment_methods.paystack && !res.data.payment_methods.pay_on_delivery) {
        setPaymentMethod('paystack');
      }
    },
    [isConfigured, items.length, isAuthenticated]
  );

  useEffect(() => {
    void fetchQuote(state, appliedCoupon);
  }, [fetchQuote, state, appliedCoupon]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = couponInput.trim().toUpperCase();
    if (!cleaned) {
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon(cleaned);
  };

  const handleClearCoupon = () => {
    setCouponInput('');
    setAppliedCoupon(null);
  };

  const noPaymentMethodsEnabled = useMemo(() => {
    if (!quote) return false;
    return !quote.payment_methods.paystack && !quote.payment_methods.pay_on_delivery;
  }, [quote]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (hasStockIssues || quote?.has_issues) {
      showToast({
        title: 'Stock attention required',
        message: 'Please resolve unavailable or over-stock items in your cart first.',
        variant: 'error',
      });
      return;
    }

    const nextErrors: CheckoutFormErrors = {
      customerName: validateRequired(customerName, 'Full name'),
      customerEmail:
        validateRequired(customerEmail, 'Email address') ||
        (!isValidEmail(customerEmail) ? 'Enter a valid email address.' : null),
      customerPhone:
        validateRequired(customerPhone, 'Phone number') ||
        (!isValidNigerianPhone(customerPhone)
          ? 'Enter a valid Nigerian phone number (e.g. 0803 123 4567).'
          : null),
      addressLine: validateRequired(addressLine, 'Delivery address'),
      city: validateRequired(city, 'City or town'),
      state: validateRequired(state, 'State'),
      paymentMethod: noPaymentMethodsEnabled
        ? 'No payment method is currently enabled.'
        : null,
    };

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      showToast({
        title: 'Check your checkout details',
        message: 'Please fix the highlighted fields before placing your order.',
        variant: 'warning',
      });
      return;
    }

    setErrors({});
    setSubmitting(true);

    if (isAuthenticated && user?.id && selectedAddressId === 'new' && saveNewAddress) {
      await checkoutService.saveAddress(user.id, {
        full_name: customerName,
        phone: customerPhone,
        address_line: addressLine,
        city,
        state,
        is_default: savedAddresses.length === 0,
      });
    }

    let guestHash: string | null = null;
    if (!isAuthenticated) {
      const raw = getExistingGuestToken();
      guestHash = raw ? await hashGuestToken(raw) : null;
    }

    const orderRes = await checkoutService.createCheckoutOrder(
      {
        customerName,
        customerEmail,
        customerPhone,
        addressLine,
        city,
        state,
        deliveryInstructions,
        paymentMethod,
        couponCode: quote?.coupon_valid ? quote.coupon_code ?? undefined : undefined,
        idempotencyKey,
      },
      guestHash
    );

    if (orderRes.error || !orderRes.data) {
      setSubmitting(false);
      showToast({
        title: 'Order could not be placed',
        message: orderRes.error ?? 'Unable to create order.',
        variant: 'error',
      });
      void refreshCart();
      void fetchQuote(state, appliedCoupon);
      return;
    }

    await refreshCart();
    const createdOrder = orderRes.data;
    const confirmationUrl = `${ROUTES.ORDER_CONFIRMATION}/${encodeURIComponent(createdOrder.order.order_number)}?email=${encodeURIComponent(createdOrder.order.customer_email)}`;

    if (createdOrder.order.payment_method === 'paystack') {
      paymentService.savePendingPaymentContext({
        orderNumber: createdOrder.order.order_number,
        customerEmail: createdOrder.order.customer_email,
      });

      const initRes = await paymentService.initializePaystackPayment({
        orderNumber: createdOrder.order.order_number,
        customerEmail: createdOrder.order.customer_email,
      });

      setSubmitting(false);

      if (initRes.error || !initRes.data) {
        showToast({
          title: 'Order reserved — Paystack initialization failed',
          message:
            initRes.error ??
            'Your order was created and stock reserved. Complete Paystack payment from the order confirmation page.',
          variant: 'warning',
        });
        navigate(confirmationUrl, { state: { confirmation: createdOrder } });
        return;
      }

      paymentService.savePendingPaymentContext({
        orderNumber: initRes.data.order_number,
        customerEmail: createdOrder.order.customer_email,
        reference: initRes.data.reference,
      });

      window.location.assign(initRes.data.authorization_url);
      return;
    }

    setSubmitting(false);
    showToast({
      title: 'Order placed',
      message: `Reference ${createdOrder.order.order_number} created successfully.`,
      variant: 'success',
    });

    navigate(confirmationUrl, { state: { confirmation: createdOrder } });
  };

  if (cartLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
        <div className="lg:col-span-5">
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={<CreditCard className="w-5 h-5" />}
          title="Your cart is empty"
          description="Add products to your shopping cart before proceeding to checkout."
          action={
            <Link to={ROUTES.SHOP}>
              <Button variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Browse Catalogue
              </Button>
            </Link>
          }
          secondaryAction={
            <Link to={ROUTES.ORDER_CONFIRMATION}>
              <Button variant="outline">Track an Existing Order</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Page Title & Step Indicator */}
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {isAuthenticated ? 'Registered Customer Checkout' : 'Guest Checkout · No Account Required'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Checkout
            </h1>
          </div>

          {!isAuthenticated && (
            <Link
              to={ROUTES.LOGIN}
              className="text-xs sm:text-sm font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Have an account? Sign in →
            </Link>
          )}
        </div>

        <ol className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500" aria-label="Checkout steps">
          {CHECKOUT_STEPS.map((step, index) => (
            <li
              key={step}
              className={cn(
                'font-medium',
                index < 5 ? 'text-slate-900' : 'text-slate-400'
              )}
            >
              {step}
            </li>
          ))}
        </ol>
      </div>

      {hasStockIssues && (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Cart items need review</p>
              <p className="text-xs text-amber-800 mt-0.5">
                One or more items exceed current stock or are unavailable. Please adjust quantities in your cart before placing the order.
              </p>
            </div>
          </div>
          <Link to={ROUTES.CART} className="shrink-0">
            <Button variant="outline" size="sm">
              Return to Cart
            </Button>
          </Link>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Steps 1, 2, 3 & 5 */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Review Cart */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                1. Review Cart ({itemCount} {itemCount === 1 ? 'item' : 'items'})
              </h2>
              <Link
                to={ROUTES.CART}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Edit Cart
              </Link>
            </div>

            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductImageFrame
                      src={item.primary_image_url}
                      alt={item.product_name}
                      aspectClassName="w-14 h-14 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{item.product_name}</p>
                      <p className="font-mono-tabular text-xs text-slate-500">
                        {item.quantity} × {formatNaira(item.unit_price)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-slate-900 shrink-0">
                    {formatNaira(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Step 2: Customer Information */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                2. Customer Information
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Used for order confirmation, delivery coordination, and guest order tracking.
              </p>
            </div>

            <div className="space-y-4">
              <Input
                label="Full name"
                autoComplete="name"
                placeholder="Adaeze Okafor"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                error={errors.customerName}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  error={errors.customerEmail}
                  required
                />
                <Input
                  label="Phone number"
                  type="tel"
                  autoComplete="tel"
                  placeholder="0803 123 4567"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  error={errors.customerPhone}
                  required
                />
              </div>
            </div>
          </section>

          {/* Step 3: Delivery Information */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                3. Delivery Information
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Delivery charges are calculated automatically based on your Nigerian destination state.
              </p>
            </div>

            {/* Registered Customer Saved Addresses */}
            {isAuthenticated && savedAddresses.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Saved Delivery Addresses
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedAddresses.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => handleSelectAddress(addr.id)}
                      className={cn(
                        'text-left rounded-lg border p-3.5 transition-colors cursor-pointer space-y-1',
                        selectedAddressId === addr.id
                          ? 'border-teal-600 bg-teal-50/40'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          {addr.state}
                        </span>
                        {addr.is_default && (
                          <span className="text-[11px] font-medium text-teal-700">Default</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 line-clamp-1">{addr.address_line}</p>
                      <p className="text-[11px] text-slate-500">{addr.city}</p>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => handleSelectAddress('new')}
                    className={cn(
                      'text-left rounded-lg border border-dashed p-3.5 transition-colors cursor-pointer flex items-center justify-center gap-2 text-xs font-medium',
                      selectedAddressId === 'new'
                        ? 'border-teal-600 bg-teal-50/40 text-teal-800'
                        : 'border-slate-300 text-slate-600 hover:border-slate-400'
                    )}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Enter a new address</span>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4">
              <Input
                label="Street delivery address"
                autoComplete="street-address"
                placeholder="14 Admiralty Way, Lekki Phase 1"
                value={addressLine}
                onChange={(e) => {
                  setAddressLine(e.target.value);
                  if (selectedAddressId !== 'new') setSelectedAddressId('new');
                }}
                error={errors.addressLine}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="State"
                  options={NIGERIAN_STATE_OPTIONS}
                  value={state}
                  onChange={(e) => {
                    setState(e.target.value);
                    if (selectedAddressId !== 'new') setSelectedAddressId('new');
                  }}
                  error={errors.state}
                  required
                />
                <Input
                  label="City or town"
                  autoComplete="address-level2"
                  placeholder="Lekki"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    if (selectedAddressId !== 'new') setSelectedAddressId('new');
                  }}
                  error={errors.city}
                  required
                />
              </div>

              <Textarea
                label="Additional delivery instructions (optional)"
                rows={3}
                placeholder="Landmark, estate gate code, or preferred delivery time..."
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
              />

              {isAuthenticated && selectedAddressId === 'new' && (
                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={saveNewAddress}
                    onChange={(e) => setSaveNewAddress(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <span>Save this delivery address to my account</span>
                </label>
              )}
            </div>
          </section>

          {/* Step 5: Payment Method Selection */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                5. Payment Method
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select how you would like to complete payment for this order.
              </p>
            </div>

            {noPaymentMethodsEnabled ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                No payment methods are currently enabled in store settings. Please contact support.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {quote?.payment_methods.paystack !== false && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('paystack')}
                    className={cn(
                      'text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-1.5',
                      paymentMethod === 'paystack'
                        ? 'border-teal-600 bg-teal-50/40'
                        : 'border-slate-200 hover:border-slate-300'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <CreditCard className="w-4 h-4 text-teal-600" />
                        Paystack Online
                      </span>
                      {paymentMethod === 'paystack' && (
                        <CheckCircle2 className="w-4 h-4 text-teal-600" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Pay securely via card, bank transfer, or USSD on Paystack. Inventory is reserved for 15 minutes during checkout.
                    </p>
                  </button>
                )}

                {quote?.payment_methods.pay_on_delivery !== false && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('pay_on_delivery')}
                    className={cn(
                      'text-left rounded-xl border p-4 transition-colors cursor-pointer space-y-1.5',
                      paymentMethod === 'pay_on_delivery'
                        ? 'border-teal-600 bg-teal-50/40'
                        : 'border-slate-200 hover:border-slate-300'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Banknote className="w-4 h-4 text-teal-600" />
                        Pay on Delivery
                      </span>
                      {paymentMethod === 'pay_on_delivery' && (
                        <CheckCircle2 className="w-4 h-4 text-teal-600" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Confirm your order now and pay via cash or POS upon delivery to your address.
                    </p>
                  </button>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Step 4 Server-Calculated Order Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-slate-900">
            4. Order Summary
          </h2>

          {/* Promo / Coupon Code */}
          <div className="space-y-2 border-t border-slate-200 pt-4">
            <label htmlFor="checkout-coupon" className="block text-xs font-medium text-slate-700">
              Discount / Coupon Code
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="checkout-coupon"
                placeholder="Enter promo code"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                leftIcon={<Tag className="w-4 h-4" />}
              />
              {appliedCoupon ? (
                <Button type="button" variant="outline" size="md" onClick={handleClearCoupon}>
                  Remove
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={(e) => void handleApplyCoupon(e)}
                >
                  Apply
                </Button>
              )}
            </div>
            {quote?.coupon_message && (
              <p
                className={cn(
                  'text-xs',
                  quote.coupon_valid ? 'text-emerald-700' : 'text-red-600'
                )}
              >
                {quote.coupon_message}
              </p>
            )}
          </div>

          {/* Totals Breakdown */}
          {quoteError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
              {quoteError}
            </div>
          ) : (
            <div className="space-y-3 border-t border-slate-200 pt-4 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Product Subtotal</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {formatNaira(quote?.subtotal ?? subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-slate-600">
                <span>Delivery Fee ({state})</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {quoteLoading
                    ? 'Calculating...'
                    : quote
                      ? quote.delivery_fee === 0
                        ? 'Free'
                        : formatNaira(quote.delivery_fee)
                      : '—'}
                </span>
              </div>

              {quote && quote.discount_amount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Discount ({quote.coupon_code})</span>
                  <span className="font-mono-tabular font-semibold">
                    -{formatNaira(quote.discount_amount)}
                  </span>
                </div>
              )}

              {quote && quote.tax_amount > 0 && (
                <div className="flex items-center justify-between text-slate-600">
                  <span>Applicable Tax</span>
                  <span className="font-mono-tabular font-semibold text-slate-900">
                    {formatNaira(quote.tax_amount)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="font-display text-base font-bold text-slate-900">
                  Final Payable Amount
                </span>
                <span className="font-mono-tabular text-xl font-bold text-slate-900">
                  {formatNaira(quote?.total_amount ?? subtotal)}
                </span>
              </div>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={submitting}
            disabled={hasStockIssues || Boolean(quote?.has_issues) || noPaymentMethodsEnabled || quoteLoading}
            leftIcon={<Lock className="w-4 h-4" />}
          >
            {paymentMethod === 'pay_on_delivery'
              ? 'Place Order (Pay on Delivery)'
              : 'Pay Now with Paystack'}
          </Button>

          <p className="text-[11px] text-slate-500 leading-relaxed text-center">
            All prices, stock quantities, discounts, and totals are verified securely by PostgreSQL at order creation.
          </p>
        </aside>
      </form>
    </div>
  );
};
