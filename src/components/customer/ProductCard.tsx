import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, ShoppingBag } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { useCart } from '@/src/hooks/useCart';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import type { ProductCatalogItem } from '@/src/types/database.types';
import { formatNaira } from '@/src/utils/currency';
import { ProductImageFrame } from './ProductImageFrame';
import { StarRating } from './StarRating';

interface ProductCardProps {
  product: ProductCatalogItem;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { showToast } = useToast();
  const { addToCart, getProductCartQuantity } = useCart();
  const [adding, setAdding] = useState(false);

  const hasDiscount =
    product.discount_price !== null &&
    product.discount_price >= 0 &&
    product.discount_price < product.price;

  const effectivePrice = hasDiscount ? product.discount_price! : product.price;
  const isOutOfStock = product.stock_quantity <= 0;
  const isLowStock = !isOutOfStock && product.stock_quantity <= product.low_stock_threshold;
  const productUrl = `${ROUTES.PRODUCT}${encodeURIComponent(product.slug)}`;
  const inCartQty = getProductCartQuantity(product.id);

  const handleAddToCart = async () => {
    if (isOutOfStock) {
      showToast({
        title: 'Product unavailable',
        message: `${product.name} is currently out of stock.`,
        variant: 'warning',
      });
      return;
    }

    if (inCartQty >= product.stock_quantity) {
      showToast({
        title: 'Stock limit reached',
        message: `You already have all ${product.stock_quantity} available unit(s) in your cart.`,
        variant: 'warning',
      });
      return;
    }

    setAdding(true);
    await addToCart(product.id, 1, product.name);
    setAdding(false);
  };

  return (
    <article className="group flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={productUrl}
        className="block overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
      >
        <ProductImageFrame
          src={product.primary_image_url}
          alt={product.name}
          fallbackLabel={product.name}
          imgClassName="group-hover:scale-[1.02]"
        />
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 gap-4">
        <div className="space-y-2">
          {/* Unboxed metadata line — zero pill spam */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
            <span className="uppercase tracking-wide font-medium text-slate-500 truncate">
              {product.category?.name ?? 'General'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-slate-400 shrink-0">{product.sku}</span>
          </div>

          <h3 className="font-display text-base font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[2.75rem]">
            <Link
              to={productUrl}
              className="hover:text-teal-700 transition-colors focus-visible:outline-none focus-visible:underline"
            >
              {product.name}
            </Link>
          </h3>

          <StarRating
            rating={product.average_rating}
            reviewCount={product.review_count}
          />
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100">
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
                : `${product.stock_quantity} in stock`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={isOutOfStock ? 'outline' : 'primary'}
              size="sm"
              disabled={isOutOfStock}
              isLoading={adding}
              onClick={() => void handleAddToCart()}
              leftIcon={<ShoppingBag className="w-3.5 h-3.5" />}
            >
              {isOutOfStock ? 'Unavailable' : 'Add to Cart'}
            </Button>

            <Link to={productUrl} className="w-full">
              <Button
                variant="outline"
                size="sm"
                fullWidth
                leftIcon={<Eye className="w-3.5 h-3.5" />}
              >
                Details
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
};
