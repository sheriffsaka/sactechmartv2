import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useAuth } from '@/src/hooks/useAuth';
import { useCart } from '@/src/hooks/useCart';
import { ROUTES } from '@/src/lib/config';
import { checkoutService } from '@/src/services/checkout.service';
import type { CartItemDetail, CheckoutQuote } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';
import { getExistingGuestToken, hashGuestToken } from '@/src/utils/guestToken';

function renderAvailabilityLabel(item: CartItemDetail): { text: string; className: string } {
  switch (item.availability_status) {
    case 'unavailable':
      return { text: 'Product no longer available', className: 'text-red-700' };
    case 'out_of_stock':
      return { text: 'Out of stock (0 available)', className: 'text-red-700' };
    case 'exceeds_stock':
      return {
        text: `Only ${item.stock_quantity} available — please reduce quantity`,
        className: 'text-amber-700',
      };
    case 'low_stock':
      return {
        text: `Low stock (${item.stock_quantity} left)`,
        className: 'text-amber-700',
      };
    case 'in_stock':
    default:
      return {
        text: `In stock (${item.stock_quantity} available)`,
        className: 'text-emerald-700',
      };
  }
}

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const { isConfigured, isAuthenticated } = useAuth();
  const {
    items,
    itemCount,
    subtotal,
    hasStockIssues,
    isLoading,
    isMutating,
    error,
    refreshCart,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [promoQuote, setPromoQuote] = useState<CheckoutQuote | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  const handleConfirmClear = async () => {
    const ok = await clearCart();
    if (ok) {
      setClearModalOpen(false);
    }
  };

  const handleCheckPromo = async () => {
    const cleaned = promoInput.trim().toUpperCase();
    if (!cleaned || !isConfigured) {
      setAppliedCoupon(null);
      setPromoQuote(null);
      return;
    }

    setCheckingPromo(true);
    let guestHash: string | null = null;
    if (!isAuthenticated) {
      const raw = getExistingGuestToken();
      guestHash = raw ? await hashGuestToken(raw) : null;
    }
    const res = await checkoutService.getCheckoutQuote('', cleaned, guestHash);
    setCheckingPromo(false);

    if (res.data) {
      setPromoQuote(res.data);
      setAppliedCoupon(res.data.coupon_valid ? res.data.coupon_code : null);
    }
  };

  const handleClearPromo = () => {
    setPromoInput('');
    setAppliedCoupon(null);
    setPromoQuote(null);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {isAuthenticated ? 'Account Shopping Cart' : 'Guest Shopping Cart'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Shopping Cart
          </h1>
          <p className="text-sm text-slate-600">
            Review item quantities, live stock availability, and subtotals before proceeding to checkout.
          </p>
        </div>

        {items.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={isMutating}
            onClick={() => setClearModalOpen(true)}
            leftIcon={<Trash2 className="w-3.5 h-3.5" />}
          >
            Clear Cart
          </Button>
        )}
      </div>

      {/* Stock / Availability Issue Warning */}
      {!isLoading && hasStockIssues && (
        <div
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="alert"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Cart attention required</p>
            <p className="text-xs text-amber-800 leading-relaxed">
              One or more items in your cart are out of stock, unavailable, or exceed current inventory. Please remove or adjust those items before proceeding to checkout.
            </p>
          </div>
        </div>
      )}

      {/* States */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-white p-4 flex gap-4">
                <Skeleton className="h-24 w-28 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2.5">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3.5 w-1/3" />
                  <Skeleton className="h-8 w-32" />
                </div>
              </div>
            ))}
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load shopping cart"
          description={error}
          action={
            <Button variant="primary" onClick={() => void refreshCart()}>
              Retry
            </Button>
          }
          secondaryAction={
            <Link to={ROUTES.SHOP}>
              <Button variant="outline">Browse Shop</Button>
            </Link>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="w-5 h-5" />}
          title={isConfigured ? 'Your shopping cart is empty' : 'Shopping Cart Awaits Supabase Env'}
          description={
            isConfigured
              ? 'Looks like you have not added any products yet. Explore our catalogue to find items ready for immediate delivery.'
              : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env or Secrets panel to persist guest and customer carts.'
          }
          action={
            <Link to={ROUTES.SHOP}>
              <Button variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Browse Catalogue
              </Button>
            </Link>
          }
          secondaryAction={
            !isAuthenticated ? (
              <Link to={ROUTES.LOGIN}>
                <Button variant="outline">Sign In to Sync Cart</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Cart Items List */}
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => {
              const availability = renderAvailabilityLabel(item);
              const productUrl = `${ROUTES.PRODUCT}${encodeURIComponent(item.product_slug)}`;
              const hasDiscount =
                item.discount_price !== null && item.discount_price < item.regular_price;
              const isUnavailable =
                item.availability_status === 'unavailable' ||
                item.availability_status === 'out_of_stock';

              return (
                <article
                  key={item.id}
                  className={cn(
                    'rounded-xl border bg-white p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 transition-colors',
                    isUnavailable
                      ? 'border-red-200 bg-red-50/20'
                      : item.availability_status === 'exceeds_stock'
                        ? 'border-amber-200 bg-amber-50/20'
                        : 'border-slate-200'
                  )}
                >
                  <Link
                    to={productUrl}
                    className="w-full sm:w-28 shrink-0 rounded-lg overflow-hidden border border-slate-100"
                  >
                    <ProductImageFrame
                      src={item.primary_image_url}
                      alt={item.product_name}
                      fallbackLabel={item.product_name}
                      aspectClassName="aspect-[4/3] sm:aspect-square"
                    />
                  </Link>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="uppercase tracking-wide font-medium">
                            {item.category_name ?? 'General'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-slate-400">
                            {item.product_sku}
                          </span>
                        </div>
                        <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                          <Link to={productUrl} className="hover:text-teal-700 transition-colors">
                            {item.product_name}
                          </Link>
                        </h2>
                        <p className={cn('text-xs font-medium', availability.className)}>
                          {availability.text}
                        </p>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="font-mono-tabular text-base font-bold text-slate-900">
                          {formatNaira(item.subtotal)}
                        </p>
                        <p className="font-mono-tabular text-xs text-slate-500">
                          {formatNaira(item.unit_price)} each
                          {hasDiscount && (
                            <span className="ml-1.5 line-through text-slate-400">
                              {formatNaira(item.regular_price)}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      {/* Quantity Stepper */}
                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center justify-between rounded-lg border border-slate-200 bg-white px-1.5 h-10 w-32">
                          <button
                            type="button"
                            disabled={isMutating || item.quantity <= 1}
                            onClick={() =>
                              void updateQuantity(item.product_id, Math.max(1, item.quantity - 1))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            aria-label={`Decrease quantity of ${item.product_name}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <span
                            className="font-mono-tabular text-sm font-semibold text-slate-900"
                            aria-live="polite"
                          >
                            {item.quantity}
                          </span>

                          <button
                            type="button"
                            disabled={
                              isMutating ||
                              isUnavailable ||
                              item.quantity >= item.stock_quantity
                            }
                            onClick={() =>
                              void updateQuantity(item.product_id, item.quantity + 1)
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            aria-label={`Increase quantity of ${item.product_name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {item.availability_status === 'exceeds_stock' && item.stock_quantity > 0 && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isMutating}
                            onClick={() => void updateQuantity(item.product_id, item.stock_quantity)}
                          >
                            Set to {item.stock_quantity}
                          </Button>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => void removeItem(item.product_id, item.product_name)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Order Summary Sidebar */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-slate-900">Cart Summary</h2>

            {/* Server-Validated Promo Code Preview */}
            <div className="space-y-2 border-t border-slate-200 pt-4">
              <label htmlFor="cart-promo-code" className="block text-xs font-medium text-slate-700">
                Promo / Coupon Code
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id="cart-promo-code"
                  placeholder="Enter code"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCheckPromo();
                    }
                  }}
                  leftIcon={<Tag className="w-4 h-4" />}
                />
                {appliedCoupon ? (
                  <Button type="button" variant="outline" size="md" onClick={handleClearPromo}>
                    Remove
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    isLoading={checkingPromo}
                    onClick={() => void handleCheckPromo()}
                  >
                    Apply
                  </Button>
                )}
              </div>
              {promoQuote?.coupon_message && (
                <p
                  className={cn(
                    'text-xs',
                    promoQuote.coupon_valid ? 'text-emerald-700' : 'text-red-600'
                  )}
                >
                  {promoQuote.coupon_message}
                </p>
              )}
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Total Items</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {itemCount}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono-tabular font-semibold text-slate-900">
                  {formatNaira(subtotal)}
                </span>
              </div>
              {promoQuote?.coupon_valid && promoQuote.discount_amount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Promo Discount ({promoQuote.coupon_code})</span>
                  <span className="font-mono-tabular font-semibold">
                    -{formatNaira(promoQuote.discount_amount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                <span className="font-display font-semibold text-slate-900">Estimated Total</span>
                <span className="font-mono-tabular text-lg font-bold text-slate-900">
                  {formatNaira(
                    Math.max(
                      0,
                      subtotal -
                        (promoQuote?.coupon_valid ? promoQuote.discount_amount : 0)
                    )
                  )}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed border-t border-slate-200 pt-4">
              Delivery fees by Nigerian state and final stock/price checks are verified on the server at checkout.
            </p>

            <div className="space-y-2.5 pt-1">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={hasStockIssues || isMutating}
                onClick={() =>
                  navigate(
                    appliedCoupon
                      ? `${ROUTES.CHECKOUT}?coupon=${encodeURIComponent(appliedCoupon)}`
                      : ROUTES.CHECKOUT
                  )
                }
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Proceed to Checkout
              </Button>

              <Link to={ROUTES.SHOP} className="block w-full">
                <Button variant="outline" size="md" fullWidth>
                  Continue Shopping
                </Button>
              </Link>
            </div>
          </aside>
        </div>
      )}

      {/* Clear Cart Confirmation Modal */}
      <Modal
        isOpen={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="Clear shopping cart?"
        description="This will remove all products currently saved in your cart."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setClearModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={isMutating}
              onClick={() => void handleConfirmClear()}
            >
              Clear All Items
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          You currently have <span className="font-mono-tabular font-semibold text-slate-900">{itemCount}</span> item(s) totaling{' '}
          <span className="font-mono-tabular font-semibold text-slate-900">{formatNaira(subtotal)}</span>. Are you sure you want to empty your cart?
        </p>
      </Modal>
    </div>
  );
};
