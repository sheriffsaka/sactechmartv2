import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult } from '@/src/types/common.types';
import type {
  AccountOverviewStats,
  Address,
  Category,
  CustomerOrderDetailData,
  CustomerOrderSummary,
  Order,
  OrderItem,
  OrderStatusHistory,
  Payment,
  Product,
  ProductCatalogItem,
  ProductImage,
  Profile,
  WishlistProductItem,
} from '@/src/types/database.types';
import { executeRequest } from './api.service';

export interface AddressInputPayload {
  full_name: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  postal_code?: string | null;
  is_default?: boolean;
}

const ACTIVE_ORDER_STATUSES = new Set([
  'pending_payment',
  'payment_confirmed',
  'processing',
  'ready_for_dispatch',
  'shipped',
  'out_for_delivery',
]);

export const accountService = {
  async getProfile(userId: string): Promise<ApiResult<Profile | null>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) throw error;
      return (data as Profile | null) ?? null;
    }, 'Unable to load your profile.');
  },

  async updateProfile(
    userId: string,
    fullName: string,
    phone: string
  ): Promise<ApiResult<Profile>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const cleanName = fullName.trim();
      const cleanPhone = phone.trim() || null;

      // Prefer hardened SECURITY DEFINER RPC when migration 006 is applied
      const { data: rpcData, error: rpcError } = await supabase.rpc('update_customer_profile', {
        p_full_name: cleanName,
        p_phone: cleanPhone,
      });

      if (!rpcError && rpcData) {
        await supabase.auth.updateUser({
          data: { full_name: cleanName, phone: cleanPhone },
        });
        return rpcData as Profile;
      }

      // Fallback to RLS-scoped direct update on allowed columns only
      const { data, error } = await supabase
        .from('profiles')
        .update({ full_name: cleanName, phone: cleanPhone })
        .eq('id', userId)
        .select('*')
        .single();

      if (error) throw error;

      await supabase.auth.updateUser({
        data: { full_name: cleanName, phone: cleanPhone },
      });

      return data as Profile;
    }, 'Unable to update your profile.');
  },

  async getAddresses(userId: string): Promise<ApiResult<Address[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', userId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data ?? []) as Address[];
    }, 'Unable to load your saved delivery addresses.');
  },

  async createAddress(userId: string, payload: AddressInputPayload): Promise<ApiResult<Address>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      if (payload.is_default) {
        await supabase.from('addresses').update({ is_default: false }).eq('user_id', userId);
      }

      const { data, error } = await supabase
        .from('addresses')
        .insert([
          {
            user_id: userId,
            full_name: payload.full_name.trim(),
            phone: payload.phone.trim(),
            address_line: payload.address_line.trim(),
            city: payload.city.trim(),
            state: payload.state.trim(),
            postal_code: payload.postal_code?.trim() || null,
            is_default: Boolean(payload.is_default),
          },
        ])
        .select('*')
        .single();

      if (error) throw error;
      return data as Address;
    }, 'Unable to save delivery address.');
  },

  async updateAddress(
    userId: string,
    addressId: string,
    payload: AddressInputPayload
  ): Promise<ApiResult<Address>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      if (payload.is_default) {
        await supabase.from('addresses').update({ is_default: false }).eq('user_id', userId);
      }

      const { data, error } = await supabase
        .from('addresses')
        .update({
          full_name: payload.full_name.trim(),
          phone: payload.phone.trim(),
          address_line: payload.address_line.trim(),
          city: payload.city.trim(),
          state: payload.state.trim(),
          postal_code: payload.postal_code?.trim() || null,
          is_default: Boolean(payload.is_default),
        })
        .eq('id', addressId)
        .eq('user_id', userId)
        .select('*')
        .single();

      if (error) throw error;
      return data as Address;
    }, 'Unable to update delivery address.');
  },

  async deleteAddress(userId: string, addressId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error } = await supabase
        .from('addresses')
        .delete()
        .eq('id', addressId)
        .eq('user_id', userId);

      if (error) throw error;
      return true;
    }, 'Unable to remove delivery address.');
  },

  async setDefaultAddress(userId: string, addressId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error: rpcError } = await supabase.rpc('set_default_address', {
        p_address_id: addressId,
      });

      if (!rpcError) {
        return true;
      }

      await supabase.from('addresses').update({ is_default: false }).eq('user_id', userId);
      const { error } = await supabase
        .from('addresses')
        .update({ is_default: true })
        .eq('id', addressId)
        .eq('user_id', userId);

      if (error) throw error;
      return true;
    }, 'Unable to set default delivery address.');
  },

  async getCustomerOrders(userId: string): Promise<ApiResult<CustomerOrderSummary[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data: ordersData, error: ordersErr } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (ordersErr) throw ordersErr;

      const orders = (ordersData ?? []) as Order[];
      if (orders.length === 0) return [];

      const orderIds = orders.map((o) => o.id);
      const { data: itemsData, error: itemsErr } = await supabase
        .from('order_items')
        .select('order_id, product_name, product_image, quantity')
        .in('order_id', orderIds);

      if (itemsErr) throw itemsErr;

      const itemMetaMap = new Map<
        string,
        { count: number; previewName: string | null; previewImage: string | null }
      >();

      for (const row of (itemsData ?? []) as Array<{
        order_id: string;
        product_name: string;
        product_image: string | null;
        quantity: number;
      }>) {
        const current = itemMetaMap.get(row.order_id) ?? {
          count: 0,
          previewName: row.product_name,
          previewImage: row.product_image,
        };
        current.count += Number(row.quantity) || 0;
        if (!current.previewImage && row.product_image) {
          current.previewImage = row.product_image;
        }
        itemMetaMap.set(row.order_id, current);
      }

      return orders.map((order) => {
        const meta = itemMetaMap.get(order.id);
        return {
          ...order,
          subtotal: Number(order.subtotal) || 0,
          delivery_fee: Number(order.delivery_fee) || 0,
          discount_amount: Number(order.discount_amount) || 0,
          tax_amount: Number(order.tax_amount) || 0,
          total_amount: Number(order.total_amount) || 0,
          item_count: meta?.count ?? 0,
          preview_item_name: meta?.previewName ?? null,
          preview_item_image: meta?.previewImage ?? null,
        };
      });
    }, 'Unable to load your order history.');
  },

  async getCustomerOrderDetail(
    userId: string,
    orderNumber: string
  ): Promise<ApiResult<CustomerOrderDetailData | null>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data: orderData, error: orderErr } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', userId)
        .eq('order_number', orderNumber.trim())
        .maybeSingle();

      if (orderErr) throw orderErr;
      if (!orderData) return null;

      const order = orderData as Order;

      const [itemsRes, paymentsRes, historyRes, confirmationRes] = await Promise.all([
        supabase.from('order_items').select('*').eq('order_id', order.id),
        supabase
          .from('payments')
          .select('*')
          .eq('order_id', order.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('order_status_history')
          .select('*')
          .eq('order_id', order.id)
          .order('created_at', { ascending: true }),
        supabase.rpc('get_order_confirmation', {
          p_order_number: order.order_number,
          p_email: null,
        }),
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (historyRes.error) throw historyRes.error;

      const rawItems = (itemsRes.data ?? []) as OrderItem[];
      const productIds = Array.from(
        new Set(rawItems.map((item) => item.product_id).filter((id): id is string => Boolean(id)))
      );
      const slugMap = new Map<string, string>();

      if (productIds.length > 0) {
        const { data: productsData } = await supabase
          .from('products')
          .select('id, slug')
          .in('id', productIds)
          .eq('is_active', true);

        for (const prod of (productsData ?? []) as Array<{ id: string; slug: string }>) {
          slugMap.set(prod.id, prod.slug);
        }
      }

      const confPayload = confirmationRes.data as {
        reservation_expires_at?: string | null;
      } | null;

      return {
        order: {
          ...order,
          subtotal: Number(order.subtotal) || 0,
          delivery_fee: Number(order.delivery_fee) || 0,
          discount_amount: Number(order.discount_amount) || 0,
          tax_amount: Number(order.tax_amount) || 0,
          total_amount: Number(order.total_amount) || 0,
        },
        items: rawItems.map((item) => ({
          ...item,
          product_slug: item.product_id ? slugMap.get(item.product_id) ?? null : null,
          unit_price: Number(item.unit_price) || 0,
          quantity: Number(item.quantity) || 0,
          subtotal: Number(item.subtotal) || 0,
        })),
        payments: ((paymentsRes.data ?? []) as Payment[]).map((payment) => ({
          ...payment,
          amount: Number(payment.amount) || 0,
        })),
        status_history: (historyRes.data ?? []) as OrderStatusHistory[],
        reservation_expires_at: confPayload?.reservation_expires_at ?? null,
      };
    }, 'Unable to load order details.');
  },

  async getAccountOverviewStats(userId: string): Promise<ApiResult<AccountOverviewStats>> {
    if (!isSupabaseConfigured) {
      return {
        data: {
          totalOrders: 0,
          activeOrders: 0,
          completedOrders: 0,
          savedAddresses: 0,
          wishlistCount: 0,
        },
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      const [ordersRes, addressesRes, wishlistRes] = await Promise.all([
        supabase.from('orders').select('order_status').eq('user_id', userId),
        supabase.from('addresses').select('id', { count: 'exact', head: true }).eq('user_id', userId),
        supabase.from('wishlists').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      ]);

      const orderRows = (ordersRes.data ?? []) as Array<{ order_status: string }>;
      const totalOrders = orderRows.length;
      const activeOrders = orderRows.filter((r) => ACTIVE_ORDER_STATUSES.has(r.order_status)).length;
      const completedOrders = orderRows.filter((r) => r.order_status === 'delivered').length;

      return {
        totalOrders,
        activeOrders,
        completedOrders,
        savedAddresses: addressesRes.count ?? 0,
        wishlistCount: wishlistRes.count ?? 0,
      };
    }, 'Unable to load account summary.');
  },

  async getWishlistProductIds(userId: string): Promise<ApiResult<string[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('wishlists')
        .select('product_id')
        .eq('user_id', userId);

      if (error) throw error;
      return ((data ?? []) as Array<{ product_id: string }>).map((row) => row.product_id);
    }, 'Unable to load saved wishlist items.');
  },

  async getWishlistItems(userId: string): Promise<ApiResult<WishlistProductItem[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data: rows, error } = await supabase
        .from('wishlists')
        .select('id, product_id, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const wishlistRows = (rows ?? []) as Array<{
        id: string;
        product_id: string;
        created_at: string;
      }>;
      if (wishlistRows.length === 0) return [];

      const productIds = wishlistRows.map((r) => r.product_id);
      const [productsRes, imagesRes, reviewsRes] = await Promise.all([
        supabase.from('products').select('*').in('id', productIds).eq('is_active', true),
        supabase
          .from('product_images')
          .select('*')
          .in('product_id', productIds)
          .order('display_order', { ascending: true }),
        supabase
          .from('reviews')
          .select('product_id, rating')
          .in('product_id', productIds)
          .eq('is_approved', true),
      ]);

      if (productsRes.error) throw productsRes.error;

      const rawProducts = (productsRes.data ?? []) as Product[];
      const categoryIds = Array.from(
        new Set(rawProducts.map((p) => p.category_id).filter((id): id is string => Boolean(id)))
      );

      const categoriesRes =
        categoryIds.length > 0
          ? await supabase
              .from('categories')
              .select('id, name, slug')
              .in('id', categoryIds)
              .eq('is_active', true)
          : { data: [], error: null };

      const categoryMap = new Map<string, Pick<Category, 'id' | 'name' | 'slug'>>();
      for (const c of (categoriesRes.data ?? []) as Array<Pick<Category, 'id' | 'name' | 'slug'>>) {
        categoryMap.set(c.id, c);
      }

      const imagesByProduct = new Map<string, ProductImage[]>();
      for (const img of (imagesRes.data ?? []) as ProductImage[]) {
        const list = imagesByProduct.get(img.product_id) ?? [];
        list.push(img);
        imagesByProduct.set(img.product_id, list);
      }

      const ratingStats = new Map<string, { sum: number; count: number }>();
      for (const rev of (reviewsRes.data ?? []) as Array<{ product_id: string; rating: number }>) {
        const current = ratingStats.get(rev.product_id) ?? { sum: 0, count: 0 };
        current.sum += Number(rev.rating) || 0;
        current.count += 1;
        ratingStats.set(rev.product_id, current);
      }

      const productMap = new Map<string, ProductCatalogItem>();
      for (const product of rawProducts) {
        const images = imagesByProduct.get(product.id) ?? [];
        const stats = ratingStats.get(product.id);
        const reviewCount = stats?.count ?? 0;
        const averageRating =
          reviewCount > 0 ? Number((stats!.sum / reviewCount).toFixed(1)) : 0;

        productMap.set(product.id, {
          ...product,
          price: Number(product.price),
          discount_price:
            product.discount_price !== null ? Number(product.discount_price) : null,
          category: product.category_id ? categoryMap.get(product.category_id) ?? null : null,
          primary_image_url: images[0]?.image_url ?? null,
          images,
          average_rating: averageRating,
          review_count: reviewCount,
        });
      }

      const items: WishlistProductItem[] = [];
      for (const row of wishlistRows) {
        const product = productMap.get(row.product_id);
        if (product) {
          items.push({
            wishlist_id: row.id,
            product_id: row.product_id,
            saved_at: row.created_at,
            product,
          });
        }
      }

      return items;
    }, 'Unable to load your wishlist.');
  },

  async addToWishlist(userId: string, productId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error } = await supabase
        .from('wishlists')
        .upsert([{ user_id: userId, product_id: productId }], {
          onConflict: 'user_id,product_id',
          ignoreDuplicates: true,
        });

      if (error) throw error;
      return true;
    }, 'Unable to save product to wishlist.');
  },

  async removeFromWishlist(userId: string, productId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error } = await supabase
        .from('wishlists')
        .delete()
        .eq('user_id', userId)
        .eq('product_id', productId);

      if (error) throw error;
      return true;
    }, 'Unable to remove product from wishlist.');
  },
};
