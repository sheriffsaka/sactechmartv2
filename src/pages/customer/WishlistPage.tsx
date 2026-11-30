import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { StarRating } from '@/src/components/customer/StarRating';
import { useAuth } from '@/src/hooks/useAuth';
import { useCart } from '@/src/hooks/useCart';
import { useToast } from '@/src/hooks/useToast';
import { useWishlist } from '@/src/hooks/useWishlist';
import { ROUTES } from '@/src/lib/config';
import { accountService } from '@/src/services/account.service';
import type { WishlistProductItem } from '@/src/types/database.types';
import { formatNaira } from '@/src/utils/currency';

export const WishlistPage: React.FC = () => {
  const { user, isAuthenticated, isLoading: authLoading, isConfigured } = useAuth();
  const { addToCart, getProductCartQuantity } = useCart();
  const { removeFromWishlist } = useWishlist();
  const { showToast } = useToast();

  const [items, setItems] = useState<WishlistProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [movingProductId, setMovingProductId] = useState<string | null>(null);
  const [removingProductId, setRemovingProductId] = useState<string | null>(null);

  const userId = user?.id ?? null;

  const loadWishlist = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const res = await accountService.getWishlistItems(userId);
    if (res.error) {
      setError(res.error);
      setItems([]);
    } else {
      setItems(res.data ?? []);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    if (!authLoading) {
      void loadWishlist();
    }
  }, [authLoading, loadWishlist]);

  const handleMoveToCart = async (item: WishlistProductItem) => {
    const product = item.product;
    if (product.stock_quantity <= 0) {
      showToast({
        title: 'Product out of stock',
        message: `${product.name} is currently out of stock.`,
        variant: 'warning',
      });
      return;
    }

    const inCartQty = getProductCartQuantity(product.id);
    if (inCartQty >= product.stock_quantity) {
      showToast({
        title: 'Stock limit reached',
        message: `You already have all ${product.stock_quantity} available unit(s) in your cart.`,
        variant: 'warning',
      });
      return;
    }

    setMovingProductId(product.id);
    const added = await addToCart(product.id, 1, product.name);
    if (added) {
      await removeFromWishlist(product.id, product.name);
      setItems((prev) => prev.filter((row) => row.product_id !== product.id));
    }
    setMovingProductId(null);
  };

  const handleRemoveItem = async (item: WishlistProductItem) => {
    setRemovingProductId(item.product_id);
    const removed = await removeFromWishlist(item.product_id, item.product.name);
    if (removed) {
      setItems((prev) => prev.filter((row) => row.product_id !== item.product_id));
    }
    setRemovingProductId(null);
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <Skeleton className="h-10 w-56" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-80 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <EmptyState
        title="Sign in to save items to your wishlist"
        description={
          isConfigured
            ? 'Keep track of electronics and accessories you want to buy later, monitor NGN price drops, and move items straight into your cart.'
            : 'Configure Supabase environment variables and sign in to save items to your personal wishlist.'
        }
        icon={<Heart className="w-6 h-6" />}
        action={
          <Link to={`${ROUTES.LOGIN}?redirect=${encodeURIComponent(ROUTES.WISHLIST)}`}>
            <Button variant="primary">Sign In</Button>
          </Link>
        }
        secondaryAction={
          <Link to={ROUTES.REGISTER}>
            <Button variant="outline">Create Account</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">Customer Account</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Saved Wishlist
          </h1>
          <p className="text-sm text-slate-600">
            Live Nigerian Naira pricing and real-time inventory availability for your saved products.
          </p>
        </div>

        <Link to={ROUTES.SHOP}>
          <Button variant="outline" size="sm">
            Continue Shopping
          </Button>
        </Link>
      </div>

      {error ? (
        <EmptyState
          title="Unable to load wishlist"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadWishlist()}>
              Retry
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any product in the SactechMart catalogue to save it here for quick access."
          icon={<Heart className="w-6 h-6" />}
          action={
            <Link to={ROUTES.SHOP}>
              <Button variant="primary">Explore Catalogue</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => {
            const { product } = item;
            const hasDiscount =
              product.discount_price !== null &&
              product.discount_price >= 0 &&
              product.discount_price < product.price;
            const effectivePrice = hasDiscount ? product.discount_price! : product.price;
            const isOutOfStock = product.stock_quantity <= 0;
            const isLowStock =
              !isOutOfStock && product.stock_quantity <= product.low_stock_threshold;
            const productUrl = `${ROUTES.PRODUCT}${encodeURIComponent(product.slug)}`;

            return (
              <article
                key={item.wishlist_id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
              >
                <Link to={productUrl} className="block overflow-hidden">
                  <ProductImageFrame
                    src={product.primary_image_url}
                    alt={product.name}
                    fallbackLabel={product.name}
                  />
                </Link>

                <div className="flex flex-1 flex-col justify-between p-5 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                      <span className="uppercase tracking-wide font-medium truncate">
                        {product.category?.name ?? 'General'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-slate-400 shrink-0">
                        {product.sku}
                      </span>
                    </div>

                    <h2 className="font-display text-base font-semibold text-slate-900 leading-snug line-clamp-2">
                      <Link to={productUrl} className="hover:text-teal-700 transition-colors">
                        {product.name}
                      </Link>
                    </h2>

                    <StarRating rating={product.average_rating} reviewCount={product.review_count} />
                  </div>

                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="font-mono-tabular text-base font-bold text-slate-900">
                          {formatNaira(effectivePrice)}
                        </span>
                        {hasDiscount && (
                          <span className="font-mono-tabular text-xs text-slate-400 line-through">
                            {formatNaira(product.price)}
                          </span>
                        )}
                      </div>

                      <span
                        className={
                          isOutOfStock
                            ? 'text-xs font-medium text-red-700'
                            : isLowStock
                              ? 'text-xs font-medium text-amber-700'
                              : 'text-xs font-medium text-emerald-700'
                        }
                      >
                        {isOutOfStock
                          ? 'Out of stock'
                          : isLowStock
                            ? `Low stock (${product.stock_quantity})`
                            : 'In stock'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant={isOutOfStock ? 'outline' : 'primary'}
                        size="sm"
                        disabled={isOutOfStock}
                        isLoading={movingProductId === product.id}
                        onClick={() => void handleMoveToCart(item)}
                        leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
                        className="flex-1"
                      >
                        {isOutOfStock ? 'Out of Stock' : 'Move to Cart'}
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        isLoading={removingProductId === item.product_id}
                        onClick={() => void handleRemoveItem(item)}
                        aria-label={`Remove ${product.name} from wishlist`}
                      >
                        <Trash2 className="w-4 h-4 text-slate-500 hover:text-red-600" />
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
