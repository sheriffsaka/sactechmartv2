import { APP_CONFIG } from '@/src/lib/config';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult } from '@/src/types/common.types';
import type {
  Address,
  AdminCustomerDetailData,
  AdminCustomerSummary,
  AdminDashboardOverview,
  AdminInventoryLogDetail,
  AdminOrderDetailData,
  AdminOrderStatusHistoryEntry,
  AdminOrderSummary,
  AdminProductRecord,
  AdminReviewRecord,
  AdminSaveCategoryInput,
  AdminSaveCouponInput,
  AdminSaveProductInput,
  Category,
  CategoryWithCount,
  Coupon,
  InventoryLog,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusHistory,
  Payment,
  Product,
  ProductImage,
  Profile,
  Review,
  StoreSetting,
  StoreSettingsBundle,
} from '@/src/types/database.types';
import { executeRequest } from './api.service';
import { DEFAULT_STORE_SETTINGS, parseStoreSettingsBundle } from './database.service';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export function slugifyText(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function isValidImagePathOrUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[,()%*\\]/g, ' ').trim();
}

export const adminService = {
  async uploadImage(
    bucket: 'product-images' | 'category-images' | 'store-assets',
    file: File,
    folder = 'uploads'
  ): Promise<ApiResult<string>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet.',
        statusCode: 503,
      };
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      return {
        data: null,
        error: 'Only JPG, PNG, and WebP images are supported.',
        statusCode: 400,
      };
    }

    if (file.size > MAX_IMAGE_FILE_BYTES) {
      return {
        data: null,
        error: 'Image file size must be 5 MB or less.',
        statusCode: 400,
      };
    }

    return executeRequest(async () => {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const baseName = slugifyText(file.name.replace(/\.[^/.]+$/, '')) || 'asset';
      const randomToken =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().slice(0, 8)
          : Math.random().toString(36).slice(2, 10);
      const storagePath = `${folder}/${Date.now()}-${randomToken}-${baseName}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(storagePath, file, {
          contentType: file.type,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage.from(bucket).getPublicUrl(storagePath);
      if (!publicUrlData?.publicUrl) {
        throw new Error('Image uploaded, but public URL could not be resolved.');
      }

      return publicUrlData.publicUrl;
    }, 'Unable to upload image to Supabase Storage.');
  },

  async getDashboardOverview(days = 14): Promise<ApiResult<AdminDashboardOverview>> {
    if (!isSupabaseConfigured) {
      return {
        data: {
          summary: {
            total_products: 0,
            active_products: 0,
            out_of_stock_products: 0,
            low_stock_products: 0,
            total_orders: 0,
            pending_orders: 0,
            completed_orders: 0,
            cancelled_orders: 0,
            guest_orders: 0,
            registered_orders: 0,
            total_customers: 0,
            total_sales: 0,
            average_order_value: 0,
          },
          sales_series: [],
          order_distribution: [],
          best_selling_products: [],
          recent_orders: [],
          low_stock_items: [],
        },
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_get_dashboard_overview', {
        p_days: days,
      });
      if (error) throw error;
      return data as AdminDashboardOverview;
    }, 'Unable to load administrative dashboard overview.');
  },

  async getAllProducts(): Promise<ApiResult<AdminProductRecord[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const [productsRes, categoriesRes, imagesRes] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('categories').select('id, name, slug').order('name', { ascending: true }),
        supabase.from('product_images').select('*').order('display_order', { ascending: true }),
      ]);

      if (productsRes.error) throw productsRes.error;
      if (categoriesRes.error) throw categoriesRes.error;
      if (imagesRes.error) throw imagesRes.error;

      const catMap = new Map<string, Pick<Category, 'id' | 'name' | 'slug'>>();
      for (const cat of (categoriesRes.data ?? []) as Array<Pick<Category, 'id' | 'name' | 'slug'>>) {
        catMap.set(cat.id, cat);
      }

      const imagesByProduct = new Map<string, ProductImage[]>();
      for (const img of (imagesRes.data ?? []) as ProductImage[]) {
        const list = imagesByProduct.get(img.product_id) ?? [];
        list.push(img);
        imagesByProduct.set(img.product_id, list);
      }

      return ((productsRes.data ?? []) as Product[]).map((product) => {
        const imgs = imagesByProduct.get(product.id) ?? [];
        return {
          ...product,
          price: Number(product.price),
          discount_price: product.discount_price !== null ? Number(product.discount_price) : null,
          category: product.category_id ? catMap.get(product.category_id) ?? null : null,
          images: imgs,
          primary_image_url: imgs[0]?.image_url ?? null,
        };
      });
    }, 'Unable to load product catalogue.');
  },

  async saveProduct(input: AdminSaveProductInput): Promise<ApiResult<Product>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const cleanUrls = input.image_urls.map((url) => url.trim()).filter(isValidImagePathOrUrl);
      const { data, error } = await supabase.rpc('admin_save_product', {
        p_product_id: input.id ?? null,
        p_category_id: input.category_id || null,
        p_name: input.name.trim(),
        p_slug: slugifyText(input.slug || input.name),
        p_sku: input.sku.trim().toUpperCase(),
        p_description: input.description?.trim() || null,
        p_price: Number(input.price),
        p_discount_price:
          input.discount_price !== null && input.discount_price !== undefined
            ? Number(input.discount_price)
            : null,
        p_stock_quantity: Math.max(0, Math.floor(Number(input.stock_quantity))),
        p_low_stock_threshold: Math.max(0, Math.floor(Number(input.low_stock_threshold))),
        p_is_featured: Boolean(input.is_featured),
        p_is_active: Boolean(input.is_active),
        p_image_urls: cleanUrls,
      });

      if (error) throw error;
      return data as Product;
    }, 'Unable to save product.');
  },

  async toggleProductFlags(
    productId: string,
    patch: { is_active?: boolean; is_featured?: boolean }
  ): Promise<ApiResult<Product>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('products')
        .update(patch)
        .eq('id', productId)
        .select('*')
        .single();

      if (error) throw error;
      return data as Product;
    }, 'Unable to update product status.');
  },

  async deleteProduct(productId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) throw error;
      return true;
    }, 'Unable to delete product.');
  },

  async getAllCategories(): Promise<ApiResult<CategoryWithCount[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const [catsRes, productsRes] = await Promise.all([
        supabase.from('categories').select('*').order('name', { ascending: true }),
        supabase.from('products').select('category_id'),
      ]);

      if (catsRes.error) throw catsRes.error;
      if (productsRes.error) throw productsRes.error;

      const countMap = new Map<string, number>();
      for (const row of (productsRes.data ?? []) as Array<{ category_id: string | null }>) {
        if (row.category_id) {
          countMap.set(row.category_id, (countMap.get(row.category_id) ?? 0) + 1);
        }
      }

      return ((catsRes.data ?? []) as Category[]).map((cat) => ({
        ...cat,
        product_count: countMap.get(cat.id) ?? 0,
      }));
    }, 'Unable to load categories.');
  },

  async saveCategory(input: AdminSaveCategoryInput): Promise<ApiResult<Category>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const cleanName = input.name.trim();
      const cleanSlug = slugifyText(input.slug || cleanName);
      if (!cleanName) throw new Error('Category name is required.');
      if (!cleanSlug) throw new Error('Category slug is required.');

      const payload = {
        name: cleanName,
        slug: cleanSlug,
        description: input.description?.trim() || null,
        image_url:
          input.image_url && isValidImagePathOrUrl(input.image_url)
            ? input.image_url.trim()
            : null,
        is_active: Boolean(input.is_active),
      };

      if (input.id) {
        const { data, error } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', input.id)
          .select('*')
          .single();
        if (error) throw error;
        return data as Category;
      }

      const { data, error } = await supabase
        .from('categories')
        .insert([payload])
        .select('*')
        .single();
      if (error) throw error;
      return data as Category;
    }, 'Unable to save category.');
  },

  async deleteCategory(categoryId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { count, error: countError } = await supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('category_id', categoryId);

      if (countError) throw countError;
      if ((count ?? 0) > 0) {
        throw new Error(
          `Cannot delete this category while ${count} product(s) are assigned to it. Reassign those products or deactivate the category instead.`
        );
      }

      const { error } = await supabase.from('categories').delete().eq('id', categoryId);
      if (error) throw error;
      return true;
    }, 'Unable to delete category.');
  },

  async adjustProductStock(
    productId: string,
    adjustment: number,
    reason: string
  ): Promise<ApiResult<{ product: Product; log: InventoryLog }>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_adjust_product_stock', {
        p_product_id: productId,
        p_adjustment: Math.trunc(adjustment),
        p_reason: reason.trim(),
      });

      if (error) throw error;
      return data as { product: Product; log: InventoryLog };
    }, 'Unable to record inventory adjustment.');
  },

  async getInventoryLogs(limit = 100): Promise<ApiResult<AdminInventoryLogDetail[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data: logsData, error: logsError } = await supabase
        .from('inventory_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (logsError) throw logsError;
      const logs = (logsData ?? []) as InventoryLog[];
      if (logs.length === 0) return [];

      const productIds = Array.from(new Set(logs.map((l) => l.product_id)));
      const actorIds = Array.from(
        new Set(logs.map((l) => l.adjusted_by).filter((id): id is string => Boolean(id)))
      );

      const [productsRes, profilesRes] = await Promise.all([
        supabase.from('products').select('id, name, sku').in('id', productIds),
        actorIds.length > 0
          ? supabase.from('profiles').select('id, full_name').in('id', actorIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const productMap = new Map<string, { name: string; sku: string }>();
      for (const p of (productsRes.data ?? []) as Array<{ id: string; name: string; sku: string }>) {
        productMap.set(p.id, { name: p.name, sku: p.sku });
      }

      const actorMap = new Map<string, string>();
      for (const pr of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
        actorMap.set(pr.id, pr.full_name);
      }

      return logs.map((log) => {
        const prod = productMap.get(log.product_id);
        return {
          ...log,
          product_name: prod?.name ?? 'Deleted Product',
          product_sku: prod?.sku ?? '—',
          adjusted_by_name: log.adjusted_by ? actorMap.get(log.adjusted_by) ?? 'Administrator' : 'System',
        };
      });
    }, 'Unable to load inventory movement logs.');
  },

  async getOrders(filters: {
    search?: string;
    status?: string;
    paymentStatus?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {}): Promise<ApiResult<AdminOrderSummary[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      let query = supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);

      if (filters.status && filters.status !== 'all') {
        query = query.eq('order_status', filters.status);
      }
      if (filters.paymentStatus && filters.paymentStatus !== 'all') {
        query = query.eq('payment_status', filters.paymentStatus);
      }
      if (filters.dateFrom) {
        query = query.gte('created_at', `${filters.dateFrom}T00:00:00.000Z`);
      }
      if (filters.dateTo) {
        query = query.lte('created_at', `${filters.dateTo}T23:59:59.999Z`);
      }
      if (filters.search?.trim()) {
        const clean = sanitizeSearchTerm(filters.search);
        if (clean) {
          query = query.or(
            `order_number.ilike.%${clean}%,customer_name.ilike.%${clean}%,customer_email.ilike.%${clean}%,customer_phone.ilike.%${clean}%`
          );
        }
      }

      const { data: ordersData, error } = await query;
      if (error) throw error;

      const orders = (ordersData ?? []) as Order[];
      if (orders.length === 0) return [];

      const orderIds = orders.map((o) => o.id);
      const { data: itemsData } = await supabase
        .from('order_items')
        .select('order_id, quantity')
        .in('order_id', orderIds);

      const countMap = new Map<string, number>();
      for (const item of (itemsData ?? []) as Array<{ order_id: string; quantity: number }>) {
        countMap.set(item.order_id, (countMap.get(item.order_id) ?? 0) + Number(item.quantity));
      }

      return orders.map((o) => ({
        ...o,
        subtotal: Number(o.subtotal),
        delivery_fee: Number(o.delivery_fee),
        discount_amount: Number(o.discount_amount),
        tax_amount: Number(o.tax_amount),
        total_amount: Number(o.total_amount),
        item_count: countMap.get(o.id) ?? 0,
      }));
    }, 'Unable to load store orders.');
  },

  async getOrderDetail(orderId: string): Promise<ApiResult<AdminOrderDetailData | null>> {
    if (!isSupabaseConfigured || !orderId) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const [orderRes, itemsRes, paymentsRes, historyRes, reservationRes] = await Promise.all([
        supabase.from('orders').select('*').eq('id', orderId).maybeSingle(),
        supabase.from('order_items').select('*').eq('order_id', orderId),
        supabase
          .from('payments')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
        supabase
          .from('order_status_history')
          .select('*')
          .eq('order_id', orderId)
          .order('created_at', { ascending: false }),
        supabase
          .from('inventory_reservations')
          .select('expires_at')
          .eq('order_id', orderId)
          .eq('status', 'reserved')
          .order('expires_at', { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);

      if (orderRes.error) throw orderRes.error;
      if (!orderRes.data) return null;
      if (itemsRes.error) throw itemsRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (historyRes.error) throw historyRes.error;

      const historyRows = (historyRes.data ?? []) as OrderStatusHistory[];
      const actorIds = Array.from(
        new Set(historyRows.map((h) => h.changed_by).filter((id): id is string => Boolean(id)))
      );

      const actorMap = new Map<string, string>();
      if (actorIds.length > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', actorIds);

        for (const p of (profilesData ?? []) as Array<{ id: string; full_name: string }>) {
          actorMap.set(p.id, p.full_name);
        }
      }

      const enrichedHistory: AdminOrderStatusHistoryEntry[] = historyRows.map((entry) => ({
        ...entry,
        changed_by_name: entry.changed_by
          ? actorMap.get(entry.changed_by) ?? 'Administrator'
          : 'System',
      }));

      const orderRow = orderRes.data as AdminOrderDetailData['order'];

      return {
        order: {
          ...orderRow,
          subtotal: Number(orderRow.subtotal),
          delivery_fee: Number(orderRow.delivery_fee),
          discount_amount: Number(orderRow.discount_amount),
          tax_amount: Number(orderRow.tax_amount),
          total_amount: Number(orderRow.total_amount),
        },
        items: ((itemsRes.data ?? []) as OrderItem[]).map((item) => ({
          ...item,
          unit_price: Number(item.unit_price),
          subtotal: Number(item.subtotal),
        })),
        payments: ((paymentsRes.data ?? []) as Payment[]).map((payment) => ({
          ...payment,
          amount: Number(payment.amount),
        })),
        status_history: enrichedHistory,
        reservation_expires_at: reservationRes.data?.expires_at ?? null,
      };
    }, 'Unable to load order details.');
  },

  async updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    notes?: string,
    restoreStock = true
  ): Promise<ApiResult<{ order: Order; restored_units: number }>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_update_order_status', {
        p_order_id: orderId,
        p_new_status: newStatus,
        p_notes: notes?.trim() || null,
        p_restore_stock: restoreStock,
      });

      if (error) throw error;
      return data as { order: Order; restored_units: number };
    }, 'Unable to update order status.');
  },

  async getCustomers(search?: string): Promise<ApiResult<AdminCustomerSummary[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_get_customers', {
        p_search: search?.trim() || null,
      });
      if (error) throw error;
      return ((data ?? []) as AdminCustomerSummary[]).map((c) => ({
        ...c,
        total_spent: Number(c.total_spent),
      }));
    }, 'Unable to load registered customers.');
  },

  async getCustomerDetail(customerId: string): Promise<ApiResult<AdminCustomerDetailData | null>> {
    if (!isSupabaseConfigured || !customerId) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const [profileRes, addressesRes, ordersRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', customerId).maybeSingle(),
        supabase
          .from('addresses')
          .select('*')
          .eq('user_id', customerId)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('orders')
          .select('*')
          .eq('user_id', customerId)
          .order('created_at', { ascending: false }),
      ]);

      if (profileRes.error) throw profileRes.error;
      if (!profileRes.data) return null;
      if (addressesRes.error) throw addressesRes.error;
      if (ordersRes.error) throw ordersRes.error;

      const orders = (ordersRes.data ?? []) as Order[];
      const orderIds = orders.map((o) => o.id);
      const countMap = new Map<string, number>();

      if (orderIds.length > 0) {
        const { data: itemsData } = await supabase
          .from('order_items')
          .select('order_id, quantity')
          .in('order_id', orderIds);

        for (const item of (itemsData ?? []) as Array<{ order_id: string; quantity: number }>) {
          countMap.set(item.order_id, (countMap.get(item.order_id) ?? 0) + Number(item.quantity));
        }
      }

      return {
        profile: profileRes.data as Profile,
        addresses: (addressesRes.data ?? []) as Address[],
        orders: orders.map((o) => ({
          ...o,
          subtotal: Number(o.subtotal),
          delivery_fee: Number(o.delivery_fee),
          discount_amount: Number(o.discount_amount),
          tax_amount: Number(o.tax_amount),
          total_amount: Number(o.total_amount),
          item_count: countMap.get(o.id) ?? 0,
        })),
      };
    }, 'Unable to load customer account details.');
  },

  async toggleCustomerActive(customerId: string, isActive: boolean): Promise<ApiResult<Profile>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_toggle_customer_active', {
        p_customer_id: customerId,
        p_is_active: isActive,
      });

      if (error) throw error;
      return data as Profile;
    }, 'Unable to update customer account status.');
  },

  async getReviews(
    status: 'all' | 'pending' | 'approved' = 'all',
    search?: string
  ): Promise<ApiResult<AdminReviewRecord[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_get_reviews', {
        p_status: status,
        p_search: search?.trim() || null,
      });
      if (error) throw error;
      return (data ?? []) as AdminReviewRecord[];
    }, 'Unable to load product reviews.');
  },

  async moderateReview(reviewId: string, isApproved: boolean): Promise<ApiResult<Review>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_moderate_review', {
        p_review_id: reviewId,
        p_is_approved: isApproved,
      });
      if (error) throw error;
      return data as Review;
    }, 'Unable to update review moderation status.');
  },

  async deleteReview(reviewId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error } = await supabase.rpc('admin_delete_review', {
        p_review_id: reviewId,
      });
      if (error) throw error;
      return true;
    }, 'Unable to delete review.');
  },

  async getCoupons(): Promise<ApiResult<Coupon[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .order('is_active', { ascending: false })
        .order('code', { ascending: true });

      if (error) throw error;
      return ((data ?? []) as Coupon[]).map((coupon) => ({
        ...coupon,
        discount_value: Number(coupon.discount_value) || 0,
        minimum_order_amount: Number(coupon.minimum_order_amount) || 0,
        usage_limit: coupon.usage_limit !== null ? Number(coupon.usage_limit) : null,
        used_count: Number(coupon.used_count) || 0,
      }));
    }, 'Unable to load promotional coupons.');
  },

  async saveCoupon(input: AdminSaveCouponInput): Promise<ApiResult<Coupon>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_save_coupon', {
        p_coupon_id: input.id ?? null,
        p_code: input.code.trim().toUpperCase(),
        p_discount_type: input.discount_type,
        p_discount_value: Number(input.discount_value),
        p_minimum_order_amount: Number(input.minimum_order_amount) || 0,
        p_usage_limit: input.usage_limit !== null && input.usage_limit > 0 ? Math.floor(input.usage_limit) : null,
        p_start_date: input.start_date || null,
        p_expiry_date: input.expiry_date || null,
        p_is_active: Boolean(input.is_active),
      });

      if (error) throw error;
      const saved = data as Coupon;
      return {
        ...saved,
        discount_value: Number(saved.discount_value) || 0,
        minimum_order_amount: Number(saved.minimum_order_amount) || 0,
        usage_limit: saved.usage_limit !== null ? Number(saved.usage_limit) : null,
        used_count: Number(saved.used_count) || 0,
      };
    }, 'Unable to save promotional coupon.');
  },

  async deleteCoupon(couponId: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { error } = await supabase.rpc('admin_delete_coupon', {
        p_coupon_id: couponId,
      });
      if (error) throw error;
      return true;
    }, 'Unable to delete coupon.');
  },

  async getSettingsBundle(): Promise<ApiResult<StoreSettingsBundle>> {
    if (!isSupabaseConfigured) {
      return { data: DEFAULT_STORE_SETTINGS, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.from('store_settings').select('*');
      if (error) throw error;
      return parseStoreSettingsBundle((data ?? []) as StoreSetting[]);
    }, 'Unable to load store settings.');
  },

  async upsertStoreSetting<K extends keyof StoreSettingsBundle>(
    settingKey: K,
    settingValue: StoreSettingsBundle[K]
  ): Promise<ApiResult<StoreSetting>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: 'Supabase is not configured.', statusCode: 503 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.rpc('admin_upsert_store_setting', {
        p_setting_key: settingKey,
        p_setting_value: settingValue,
      });
      if (error) throw error;
      return data as StoreSetting;
    }, 'Unable to save store configuration.');
  },

  storageBuckets: APP_CONFIG.storageBuckets,
};
