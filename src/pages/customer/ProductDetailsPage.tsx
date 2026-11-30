import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Heart, Minus, Plus, ShoppingBag } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Skeleton } from '@/src/components/common/Skeleton';
import { ProductCard } from '@/src/components/customer/ProductCard';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { StarRating } from '@/src/components/customer/StarRating';
import { useAuth } from '@/src/hooks/useAuth';
import { useCart } from '@/src/hooks/useCart';
import { useToast } from '@/src/hooks/useToast';
import { useWishlist } from '@/src/hooks/useWishlist';
import { ROUTES } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import type { ProductCatalogItem, ProductDetailsData } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';

export const ProductDetailsPage: React.FC = () => {
  const { slug } = useParams<{ slug?: string }>();
  const { isConfigured } = useAuth();
  const { addToCart, getProductCartQuantity } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { showToast } = useToast();
  const [addingToCart, setAddingToCart] = useState(false);
  const [togglingWishlist, setTogglingWishlist] = useState(false);

  const [product, setProduct] = useState<ProductDetailsData | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<ProductCatalogItem[]>([]);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState<boolean>(Boolean(slug));
  const [error, setError] = useState<string | null>(null);

  const loadProduct = useCallback(async () => {
    if (!slug) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setSelectedImageIdx(0);
    setQuantity(1);

    const res = await databaseService.getProductBySlug(slug);
    if (res.error) {
      setError(res.error);
      setProduct(null);
      setLoading(false);
      return;
    }

    setProduct(res.data);

    if (res.data) {
      const relatedRes = await databaseService.getRelatedProducts(
        res.data.category_id,
        res.data.id,
        4
      );
      setRelatedProducts(relatedRes.data ?? []);
    } else {
      setRelatedProducts([]);
    }

    setLoading(false);
  }, [slug]);

  useEffect(() => {
    void loadProduct();
  }, [loadProduct]);

  if (!slug) {
    return (
      <EmptyState
        title="Select a product from the catalogue"
        description="Browse active SactechMart products to inspect detailed specifications, live stock counts, and verified customer reviews."
        action={
          <Link to={ROUTES.SHOP}>
            <Button variant="primary">Browse Shop</Button>
          </Link>
        }
      />
    );
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        <div className="lg:col-span-6 space-y-4">
          <Skeleton className="aspect-[4/3] w-full rounded-xl" />
          <div className="grid grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-lg" />
            ))}
          </div>
        </div>
        <div className="lg:col-span-6 space-y-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-10 w-44" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Unable to load product"
        description={error}
        action={
          <Button variant="primary" onClick={() => void loadProduct()}>
            Retry
          </Button>
        }
        secondaryAction={
          <Link to={ROUTES.SHOP}>
            <Button variant="outline">Back to Shop</Button>
          </Link>
        }
      />
    );
  }

  if (!product) {
    return (
      <EmptyState
        title={isConfigured ? 'Product not found' : 'Product Details Require Supabase Connection'}
        description={
          isConfigured
            ? 'This product may have been deactivated or removed from the catalogue.'
            : 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to load live product records.'
        }
        action={
          <Link to={ROUTES.SHOP}>
            <Button variant="primary" leftIcon={<ArrowLeft className="w-4 h-4" />}>
              Back to Catalogue
            </Button>
          </Link>
        }
      />
    );
  }

  const galleryImages =
    product.images.length > 0
      ? product.images
      : product.primary_image_url
        ? [{ id: 'primary', product_id: product.id, image_url: product.primary_image_url, display_order: 0, created_at: '' }]
        : [];

  const activeImageUrl = galleryImages[selectedImageIdx]?.image_url ?? null;
  const hasDiscount =
    product.discount_price !== null &&
    product.discount_price >= 0 &&
    product.discount_price < product.price;
  const effectivePrice = hasDiscount ? product.discount_price! : product.price;
  const discountPercent = hasDiscount
    ? Math.round(((product.price - effectivePrice) / product.price) * 100)
    : 0;

  const isOutOfStock = product.stock_quantity <= 0;
  const maxQuantity = Math.max(0, product.stock_quantity);
  const inCartQuantity = getProductCartQuantity(product.id);
  const remainingAvailable = Math.max(0, maxQuantity - inCartQuantity);

  const handleDecrement = () => {
    setQuantity((prev) => Math.max(1, prev - 1));
  };

  const handleIncrement = () => {
    if (quantity >= maxQuantity) {
      showToast({
        title: 'Stock limit reached',
        message: `Only ${maxQuantity} unit(s) currently available.`,
        variant: 'warning',
      });
      return;
    }
    setQuantity((prev) => Math.min(maxQuantity, prev + 1));
  };

  const handleAddToCart = async () => {
    if (isOutOfStock) {
      showToast({
        title: 'Product out of stock',
        message: 'This product is currently unavailable.',
        variant: 'error',
      });
      return;
    }

    if (quantity > remainingAvailable) {
      showToast({
        title: 'Stock limit exceeded',
        message:
          inCartQuantity > 0
            ? `You already have ${inCartQuantity} unit(s) in your cart. Only ${remainingAvailable} more can be added.`
            : `Only ${maxQuantity} unit(s) available.`,
        variant: 'warning',
      });
      return;
    }

    setAddingToCart(true);
    await addToCart(product.id, quantity, product.name);
    setAddingToCart(false);
  };

  return (
    <div className="space-y-16">
      {/* Breadcrumb */}
      <nav className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-500" aria-label="Breadcrumb">
        <Link to={ROUTES.HOME} className="hover:text-slate-900">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
        <Link to={ROUTES.SHOP} className="hover:text-slate-900">
          Shop
        </Link>
        {product.category && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <Link
              to={`${ROUTES.SHOP}?category=${encodeURIComponent(product.category.slug)}`}
              className="hover:text-slate-900"
            >
              {product.category.name}
            </Link>
          </>
        )}
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
        <span className="font-medium text-slate-900 truncate max-w-[220px] sm:max-w-md">
          {product.name}
        </span>
      </nav>

      {/* Main Side-by-Side Product Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Sticky Multi-Image Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
            <ProductImageFrame
              src={activeImageUrl}
              alt={product.name}
              fallbackLabel={product.name}
              aspectClassName="aspect-[4/3]"
              eager
            />
          </div>

          {galleryImages.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {galleryImages.map((img, index) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImageIdx(index)}
                  className={cn(
                    'rounded-lg border overflow-hidden transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600',
                    selectedImageIdx === index
                      ? 'border-teal-600 ring-2 ring-teal-600/20'
                      : 'border-slate-200 hover:border-slate-300'
                  )}
                  aria-label={`View image ${index + 1} of ${product.name}`}
                >
                  <ProductImageFrame
                    src={img.image_url}
                    alt={`${product.name} thumbnail ${index + 1}`}
                    aspectClassName="aspect-square"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3 border-b border-slate-200 pb-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {product.category ? (
                <Link
                  to={`${ROUTES.SHOP}?category=${encodeURIComponent(product.category.slug)}`}
                  className="font-medium uppercase tracking-wide text-teal-700 hover:text-teal-800"
                >
                  {product.category.name}
                </Link>
              ) : (
                <span className="uppercase tracking-wide font-medium">General</span>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">SKU: {product.sku}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {product.name}
            </h1>

            <div className="flex items-center gap-3">
              <StarRating rating={product.average_rating} reviewCount={product.review_count} size="md" />
              <a
                href="#customer-reviews"
                className="text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                Read reviews
              </a>
            </div>
          </div>

          {/* Price & Stock */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-mono-tabular text-3xl font-bold text-slate-900">
                {formatNaira(effectivePrice)}
              </span>
              {hasDiscount && (
                <>
                  <span className="font-mono-tabular text-base text-slate-400 line-through">
                    {formatNaira(product.price)}
                  </span>
                  {discountPercent > 0 && (
                    <span className="font-mono-tabular text-xs font-semibold text-teal-700">
                      Save {discountPercent}%
                    </span>
                  )}
                </>
              )}
            </div>

            <p
              className={cn(
                'text-sm font-medium',
                isOutOfStock
                  ? 'text-red-700'
                  : product.stock_quantity <= product.low_stock_threshold
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              )}
            >
              {isOutOfStock
                ? 'Currently out of stock (0 units available)'
                : `${product.stock_quantity} ${product.stock_quantity === 1 ? 'unit' : 'units'} available in stock`}
            </p>
          </div>

          {/* Quantity Selector + Add to Cart */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <div className="inline-flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2 h-11 sm:w-36">
              <button
                type="button"
                onClick={handleDecrement}
                disabled={isOutOfStock || quantity <= 1}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-mono-tabular text-sm font-semibold text-slate-900" aria-live="polite">
                {isOutOfStock ? 0 : quantity}
              </span>
              <button
                type="button"
                onClick={handleIncrement}
                disabled={isOutOfStock || quantity >= maxQuantity}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <Button
              variant={isOutOfStock ? 'outline' : 'primary'}
              size="lg"
              disabled={isOutOfStock}
              isLoading={addingToCart}
              onClick={() => void handleAddToCart()}
              leftIcon={<ShoppingBag className="w-4 h-4" />}
              className="flex-1"
            >
              {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
            </Button>

            <Button
              variant="outline"
              size="lg"
              isLoading={togglingWishlist}
              onClick={async () => {
                setTogglingWishlist(true);
                await toggleWishlist(product.id, product.name);
                setTogglingWishlist(false);
              }}
              aria-pressed={isWishlisted(product.id)}
              leftIcon={
                <Heart
                  className={cn(
                    'w-4 h-4',
                    isWishlisted(product.id) ? 'fill-red-600 text-red-600' : 'text-slate-600'
                  )}
                />
              }
            >
              {isWishlisted(product.id) ? 'Saved' : 'Save'}
            </Button>
          </div>
          {inCartQuantity > 0 && (
            <p className="text-xs text-slate-500">
              Currently <span className="font-mono-tabular font-semibold text-slate-800">{inCartQuantity}</span> in your{' '}
              <Link to={ROUTES.CART} className="font-medium text-teal-700 hover:underline">
                shopping cart
              </Link>
              .
            </p>
          )}

          {/* Description */}
          <div className="border-t border-slate-200 pt-6 space-y-2.5">
            <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-500">
              Product Description
            </h2>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
              {product.description?.trim() || 'No additional description provided for this product.'}
            </p>
          </div>
        </div>
      </div>

      {/* Customer Reviews */}
      <section id="customer-reviews" className="border-t border-slate-200 pt-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Customer Reviews
            </h2>
            <p className="text-sm text-slate-600">
              Approved reviews from verified SactechMart purchases.
            </p>
          </div>
          <StarRating rating={product.average_rating} reviewCount={product.review_count} size="md" />
        </div>

        {product.reviews.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
            No approved reviews have been published for this product yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {product.reviews.map((review) => (
              <article
                key={review.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <StarRating rating={review.rating} showNumeric={false} />
                  <span className="font-mono-tabular text-xs text-slate-400">
                    {new Date(review.created_at).toLocaleDateString('en-NG', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
                {review.review_title && (
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    {review.review_title}
                  </h3>
                )}
                <p className="text-sm text-slate-600 leading-relaxed">{review.review_text}</p>
                <p className="text-xs font-medium text-slate-500 pt-1">
                  — {review.reviewer_name}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="border-t border-slate-200 pt-12 space-y-6">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Related Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
