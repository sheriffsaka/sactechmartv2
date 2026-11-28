import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult } from '@/src/types/common.types';
import type {
  CartAvailabilityStatus,
  CartItemDetail,
  CartMergeResult,
  CartSummary,
} from '@/src/types/database.types';
import { executeRequest } from './api.service';

interface RawRpcCartItem {
  id: string;
  cart_id: string;
  product_id: string;
  quantity: number;
  product_name: string;
  product_slug: string;
  product_sku: string;
  regular_price: number;
  discount_price: number | null;
  unit_price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  is_active: boolean;
  category_name: string | null;
  category_slug: string | null;
  primary_image_url: string | null;
  updated_at: string;
}

interface RawRpcCartPayload {
  cart_id: string | null;
  items: RawRpcCartItem[];
}

function resolveAvailability(
  isActive: boolean,
  stockQuantity: number,
  lowStockThreshold: number,
  quantity: number
): CartAvailabilityStatus {
  if (!isActive) return 'unavailable';
  if (stockQuantity <= 0) return 'out_of_stock';
  if (quantity > stockQuantity) return 'exceeds_stock';
  if (stockQuantity <= lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

function normalizeCartPayload(payload: RawRpcCartPayload | null | undefined): CartSummary {
  const rawItems = Array.isArray(payload?.items) ? payload.items : [];

  const items: CartItemDetail[] = rawItems.map((raw) => {
    const regularPrice = Number(raw.regular_price) || 0;
    const discountPrice = raw.discount_price !== null ? Number(raw.discount_price) : null;
    const unitPrice = Number(raw.unit_price) || 0;
    const quantity = Math.max(1, Number(raw.quantity) || 1);
    const stockQuantity = Math.max(0, Number(raw.stock_quantity) || 0);
    const lowStockThreshold = Math.max(0, Number(raw.low_stock_threshold) || 5);
    const isActive = Boolean(raw.is_active);
    const availabilityStatus = resolveAvailability(isActive, stockQuantity, lowStockThreshold, quantity);

    return {
      ...raw,
      regular_price: regularPrice,
      discount_price: discountPrice,
      unit_price: unitPrice,
      quantity,
      subtotal: Number((unitPrice * quantity).toFixed(2)),
      stock_quantity: stockQuantity,
      low_stock_threshold: lowStockThreshold,
      is_active: isActive,
      availability_status: availabilityStatus,
    };
  });

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = Number(items.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2));
  const hasUnavailableItems = items.some(
    (item) =>
      item.availability_status === 'unavailable' || item.availability_status === 'out_of_stock'
  );
  const hasStockIssues =
    hasUnavailableItems || items.some((item) => item.availability_status === 'exceeds_stock');

  return {
    cartId: payload?.cart_id ?? null,
    items,
    itemCount,
    subtotal,
    hasUnavailableItems,
    hasStockIssues,
  };
}

const EMPTY_CART: CartSummary = {
  cartId: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
  hasUnavailableItems: false,
  hasStockIssues: false,
};

export const cartService = {
  async getCart(guestTokenHash: string | null): Promise<ApiResult<CartSummary>> {
    if (!isSupabaseConfigured) {
      return { data: EMPTY_CART, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('get_cart_details', {
        p_guest_token_hash: guestTokenHash,
      });
      if (error) throw error;
      return normalizeCartPayload(data as RawRpcCartPayload);
    }, 'Unable to load your shopping cart.');
  },

  async addItem(
    productId: string,
    quantity: number,
    guestTokenHash: string | null
  ): Promise<ApiResult<CartSummary>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet. Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to use the shopping cart.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('upsert_cart_item', {
        p_product_id: productId,
        p_quantity: quantity,
        p_mode: 'add',
        p_guest_token_hash: guestTokenHash,
      });
      if (error) throw error;
      return normalizeCartPayload(data as RawRpcCartPayload);
    }, 'Unable to add item to cart.');
  },

  async setItemQuantity(
    productId: string,
    quantity: number,
    guestTokenHash: string | null
  ): Promise<ApiResult<CartSummary>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('upsert_cart_item', {
        p_product_id: productId,
        p_quantity: quantity,
        p_mode: 'set',
        p_guest_token_hash: guestTokenHash,
      });
      if (error) throw error;
      return normalizeCartPayload(data as RawRpcCartPayload);
    }, 'Unable to update item quantity.');
  },

  async removeItem(
    productId: string,
    guestTokenHash: string | null
  ): Promise<ApiResult<CartSummary>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('remove_cart_item', {
        p_product_id: productId,
        p_guest_token_hash: guestTokenHash,
      });
      if (error) throw error;
      return normalizeCartPayload(data as RawRpcCartPayload);
    }, 'Unable to remove item from cart.');
  },

  async clearCart(guestTokenHash: string | null): Promise<ApiResult<CartSummary>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('clear_cart', {
        p_guest_token_hash: guestTokenHash,
      });
      if (error) throw error;
      return normalizeCartPayload(data as RawRpcCartPayload);
    }, 'Unable to clear shopping cart.');
  },

  async mergeGuestCartToUser(guestTokenHash: string): Promise<ApiResult<CartMergeResult>> {
    if (!isSupabaseConfigured) {
      return {
        data: { merged_count: 0, adjusted_count: 0, removed_count: 0 },
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('merge_guest_cart_to_user', {
        p_guest_token_hash: guestTokenHash,
      });
      if (error) throw error;
      return (data as CartMergeResult) ?? { merged_count: 0, adjusted_count: 0, removed_count: 0 };
    }, 'Unable to merge guest cart items.');
  },
};
