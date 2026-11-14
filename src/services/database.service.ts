import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult, PaginationParams } from '@/src/types/common.types';
import type { Category, ContactMessage, Product, StoreSetting } from '@/src/types/database.types';
import { executeRequest } from './api.service';

export interface ProductQueryFilters extends Partial<PaginationParams> {
  categoryId?: string;
  search?: string;
  featuredOnly?: boolean;
}

export const databaseService = {
  async getActiveCategories(): Promise<ApiResult<Category[]>> {
    if (!isSupabaseConfigured) {
      return {
        data: [],
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (error) throw error;
      return (data ?? []) as Category[];
    }, 'Unable to load product categories.');
  },

  async getActiveProducts(filters: ProductQueryFilters = {}): Promise<ApiResult<Product[]>> {
    if (!isSupabaseConfigured) {
      return {
        data: [],
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      const page = filters.page ?? 1;
      const pageSize = filters.pageSize ?? 12;
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      let query = supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .range(from, to)
        .order('created_at', { ascending: false });

      if (filters.categoryId) {
        query = query.eq('category_id', filters.categoryId);
      }
      if (filters.featuredOnly) {
        query = query.eq('is_featured', true);
      }
      if (filters.search?.trim()) {
        query = query.ilike('name', `%${filters.search.trim()}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Product[];
    }, 'Unable to load products.');
  },

  async getStoreSettings(): Promise<ApiResult<StoreSetting[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase.from('store_settings').select('*');
      if (error) throw error;
      return (data ?? []) as StoreSetting[];
    }, 'Unable to load store settings.');
  },

  async submitContactMessage(
    payload: Pick<ContactMessage, 'name' | 'email' | 'phone' | 'subject' | 'message'>
  ): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase is not configured yet. Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to submit enquiries.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { error } = await supabase.from('contact_messages').insert([
        {
          name: payload.name.trim(),
          email: payload.email.trim(),
          phone: payload.phone?.trim() || null,
          subject: payload.subject.trim(),
          message: payload.message.trim(),
        },
      ]);
      if (error) throw error;
      return true;
    }, 'Unable to send your message right now.');
  },
};
