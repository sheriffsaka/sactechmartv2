import { APP_CONFIG, ROUTES } from '@/src/lib/config';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult, PaginatedResult, PaginationParams } from '@/src/types/common.types';
import type {
  CatalogFilterParams,
  Category,
  CategoryWithCount,
  ContactMessage,
  HeroBannerConfig,
  HomepageStorefrontData,
  Product,
  ProductCatalogItem,
  ProductDetailsData,
  ProductImage,
  PublicReview,
  StoreSetting,
} from '@/src/types/database.types';
import { executeRequest } from './api.service';

export interface ProductQueryFilters extends Partial<PaginationParams> {
  categoryId?: string;
  search?: string;
  featuredOnly?: boolean;
}

const DEFAULT_HERO_CONFIG: HeroBannerConfig = {
  eyebrow: 'SactechMart Storefront · Nigerian Naira (NGN)',
  headline: 'Everyday essentials, delivered with clarity and speed.',
  subheadline:
    'Browse verified stock, compare transparent Naira pricing, and check out seamlessly as a guest or registered customer.',
  ctaLabel: 'Browse Catalogue',
  ctaTo: ROUTES.SHOP,
  imageUrl: null,
};

function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[,()%*\\]/g, ' ').trim();
}

async function enrichProducts(rawProducts: Product[]): Promise<ProductCatalogItem[]> {
  if (rawProducts.length === 0) return [];

  const productIds = rawProducts.map((p) => p.id);
  const categoryIds = Array.from(
    new Set(rawProducts.map((p) => p.category_id).filter((id): id is string => Boolean(id)))
  );

  const [imagesRes, categoriesRes, reviewsRes] = await Promise.all([
    supabase
      .from('product_images')
      .select('*')
      .in('product_id', productIds)
      .order('display_order', { ascending: true }),
    categoryIds.length > 0
      ? supabase
          .from('categories')
          .select('id, name, slug')
          .in('id', categoryIds)
          .eq('is_active', true)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from('reviews')
      .select('product_id, rating')
      .in('product_id', productIds)
      .eq('is_approved', true),
  ]);

  const imagesByProduct = new Map<string, ProductImage[]>();
  for (const img of (imagesRes.data ?? []) as ProductImage[]) {
    const list = imagesByProduct.get(img.product_id) ?? [];
    list.push(img);
    imagesByProduct.set(img.product_id, list);
  }

  const categoryMap = new Map<string, Pick<Category, 'id' | 'name' | 'slug'>>();
  for (const cat of (categoriesRes.data ?? []) as Array<Pick<Category, 'id' | 'name' | 'slug'>>) {
    categoryMap.set(cat.id, cat);
  }

  const ratingStats = new Map<string, { sum: number; count: number }>();
  for (const rev of (reviewsRes.data ?? []) as Array<{ product_id: string; rating: number }>) {
    const current = ratingStats.get(rev.product_id) ?? { sum: 0, count: 0 };
    current.sum += Number(rev.rating) || 0;
    current.count += 1;
    ratingStats.set(rev.product_id, current);
  }

  return rawProducts.map((product) => {
    const images = imagesByProduct.get(product.id) ?? [];
    const stats = ratingStats.get(product.id);
    const reviewCount = stats?.count ?? 0;
    const averageRating = reviewCount > 0 ? Number((stats!.sum / reviewCount).toFixed(1)) : 0;

    return {
      ...product,
      price: Number(product.price),
      discount_price: product.discount_price !== null ? Number(product.discount_price) : null,
      category: product.category_id ? categoryMap.get(product.category_id) ?? null : null,
      primary_image_url: images[0]?.image_url ?? null,
      images,
      average_rating: averageRating,
      review_count: reviewCount,
    };
  });
}

export const databaseService = {
  async getActiveCategories(): Promise<ApiResult<Category[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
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

  async getActiveCategoriesWithCounts(): Promise<ApiResult<CategoryWithCount[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const [catsRes, productsRes] = await Promise.all([
        supabase
          .from('categories')
          .select('*')
          .eq('is_active', true)
          .order('name', { ascending: true }),
        supabase
          .from('products')
          .select('category_id')
          .eq('is_active', true),
      ]);

      if (catsRes.error) throw catsRes.error;
      if (productsRes.error) throw productsRes.error;

      const countMap = new Map<string, number>();
      for (const row of (productsRes.data ?? []) as Array<{ category_id: string | null }>) {
        if (row.category_id) {
          countMap.set(row.category_id, (countMap.get(row.category_id) ?? 0) + 1);
        }
      }

      return ((catsRes.data ?? []) as Category[]).map((category) => ({
        ...category,
        product_count: countMap.get(category.id) ?? 0,
      }));
    }, 'Unable to load categories.');
  },

  async getActiveProducts(filters: ProductQueryFilters = {}): Promise<ApiResult<Product[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const page = filters.page ?? 1;
      const pageSize = filters.pageSize ?? APP_CONFIG.defaultPageSize;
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
        const clean = sanitizeSearchTerm(filters.search);
        if (clean) {
          query = query.ilike('name', `%${clean}%`);
        }
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Product[];
    }, 'Unable to load products.');
  },

  async getCatalogProducts(
    params: CatalogFilterParams = {}
  ): Promise<ApiResult<PaginatedResult<ProductCatalogItem>>> {
    const page = Math.max(1, params.page ?? 1);
    const pageSize = params.pageSize ?? APP_CONFIG.defaultPageSize;

    if (!isSupabaseConfigured) {
      return {
        data: { items: [], total: 0, page, pageSize, totalPages: 0 },
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      let categoryIdFilter: string | null = null;
      if (params.categorySlug?.trim()) {
        const { data: catData } = await supabase
          .from('categories')
          .select('id')
          .eq('slug', params.categorySlug.trim())
          .eq('is_active', true)
          .maybeSingle();

        if (!catData) {
          return { items: [], total: 0, page, pageSize, totalPages: 0 };
        }
        categoryIdFilter = catData.id as string;
      }

      let matchingCategoryIds: string[] = [];
      const cleanSearch = params.search ? sanitizeSearchTerm(params.search) : '';
      if (cleanSearch) {
        const { data: matchedCats } = await supabase
          .from('categories')
          .select('id')
          .eq('is_active', true)
          .ilike('name', `%${cleanSearch}%`);
        matchingCategoryIds = ((matchedCats ?? []) as Array<{ id: string }>).map((c) => c.id);
      }

      let query = supabase
        .from('products')
        .select('*', { count: 'exact' })
        .eq('is_active', true);

      if (categoryIdFilter) {
        query = query.eq('category_id', categoryIdFilter);
      }

      if (params.inStockOnly) {
        query = query.gt('stock_quantity', 0);
      }

      if (typeof params.minPrice === 'number' && Number.isFinite(params.minPrice) && params.minPrice >= 0) {
        query = query.gte('price', params.minPrice);
      }

      if (typeof params.maxPrice === 'number' && Number.isFinite(params.maxPrice) && params.maxPrice > 0) {
        query = query.lte('price', params.maxPrice);
      }

      if (cleanSearch) {
        const orClauses = [
          `name.ilike.%${cleanSearch}%`,
          `description.ilike.%${cleanSearch}%`,
          `sku.ilike.%${cleanSearch}%`,
        ];
        if (matchingCategoryIds.length > 0) {
          orClauses.push(`category_id.in.(${matchingCategoryIds.join(',')})`);
        }
        query = query.or(orClauses.join(','));
      }

      const sortBy = params.sortBy ?? 'newest';
      if (sortBy === 'price_asc') {
        query = query.order('price', { ascending: true });
      } else if (sortBy === 'price_desc') {
        query = query.order('price', { ascending: false });
      } else if (sortBy === 'popularity') {
        query = query
          .order('is_featured', { ascending: false })
          .order('created_at', { ascending: false });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;
      if (error) throw error;

      let enriched = await enrichProducts((data ?? []) as Product[]);

      if (sortBy === 'rating_desc') {
        enriched = [...enriched].sort((a, b) => {
          if (b.average_rating !== a.average_rating) {
            return b.average_rating - a.average_rating;
          }
          return b.review_count - a.review_count;
        });
      }

      const total = count ?? enriched.length;
      const totalPages = total > 0 ? Math.ceil(total / pageSize) : 0;

      return {
        items: enriched,
        total,
        page,
        pageSize,
        totalPages,
      };
    }, 'Unable to load product catalogue.');
  },

  async getSearchSuggestions(queryText: string, limit = 5): Promise<ApiResult<ProductCatalogItem[]>> {
    const clean = sanitizeSearchTerm(queryText);
    if (!isSupabaseConfigured || clean.length < 2) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .or(`name.ilike.%${clean}%,sku.ilike.%${clean}%,description.ilike.%${clean}%`)
        .limit(limit);

      if (error) throw error;
      return enrichProducts((data ?? []) as Product[]);
    }, 'Unable to fetch search suggestions.');
  },

  async getSuggestedAlternativeProducts(limit = 4): Promise<ApiResult<ProductCatalogItem[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .gt('stock_quantity', 0)
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return enrichProducts((data ?? []) as Product[]);
    }, 'Unable to load suggested products.');
  },

  async getProductBySlug(slug: string): Promise<ApiResult<ProductDetailsData | null>> {
    if (!isSupabaseConfigured || !slug.trim()) {
      return { data: null, error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      const { data: product, error } = await supabase
        .from('products')
        .select('*')
        .eq('slug', slug.trim())
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;
      if (!product) return null;

      const [enrichedList, reviewsRes] = await Promise.all([
        enrichProducts([product as Product]),
        supabase
          .from('public_product_reviews')
          .select('*')
          .eq('product_id', product.id)
          .order('created_at', { ascending: false }),
      ]);

      const enriched = enrichedList[0];
      let reviews: PublicReview[] = [];

      if (!reviewsRes.error && reviewsRes.data) {
        reviews = reviewsRes.data as PublicReview[];
      } else {
        // Fallback if public_product_reviews view has not been created yet
        const fallbackReviews = await supabase
          .from('reviews')
          .select('id, product_id, rating, review_title, review_text, created_at')
          .eq('product_id', product.id)
          .eq('is_approved', true)
          .order('created_at', { ascending: false });

        reviews = ((fallbackReviews.data ?? []) as Array<Omit<PublicReview, 'reviewer_name'>>).map(
          (rev) => ({
            ...rev,
            reviewer_name: 'Verified Customer',
          })
        );
      }

      return {
        ...enriched,
        reviews,
      };
    }, 'Unable to load product details.');
  },

  async getRelatedProducts(
    categoryId: string | null,
    excludeProductId: string,
    limit = 4
  ): Promise<ApiResult<ProductCatalogItem[]>> {
    if (!isSupabaseConfigured) {
      return { data: [], error: null, statusCode: 200 };
    }

    return executeRequest(async () => {
      let query = supabase
        .from('products')
        .select('*')
        .eq('is_active', true)
        .neq('id', excludeProductId)
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit);

      if (categoryId) {
        query = query.eq('category_id', categoryId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return enrichProducts((data ?? []) as Product[]);
    }, 'Unable to load related products.');
  },

  async getHomepageData(): Promise<ApiResult<HomepageStorefrontData>> {
    if (!isSupabaseConfigured) {
      return {
        data: {
          hero: DEFAULT_HERO_CONFIG,
          featuredCategories: [],
          featuredProducts: [],
          newArrivals: [],
          specialOffers: [],
          bestSelling: [],
          testimonials: [],
        },
        error: null,
        statusCode: 200,
      };
    }

    return executeRequest(async () => {
      const [categoriesRes, activeProductsRes, settingsRes, reviewsRes] = await Promise.all([
        this.getActiveCategoriesWithCounts(),
        supabase
          .from('products')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(32),
        supabase.from('store_settings').select('*').eq('setting_key', 'hero_banner').maybeSingle(),
        supabase
          .from('public_product_reviews')
          .select('*')
          .gte('rating', 4)
          .order('created_at', { ascending: false })
          .limit(3),
      ]);

      if (activeProductsRes.error) throw activeProductsRes.error;

      const enrichedProducts = await enrichProducts((activeProductsRes.data ?? []) as Product[]);

      const featuredProducts = enrichedProducts.filter((p) => p.is_featured).slice(0, 8);
      const newArrivals = enrichedProducts.slice(0, 8);
      const specialOffers = enrichedProducts
        .filter((p) => p.discount_price !== null && p.discount_price < p.price)
        .slice(0, 8);
      const bestSelling = [...enrichedProducts]
        .sort((a, b) => {
          if (b.review_count !== a.review_count) return b.review_count - a.review_count;
          if (b.average_rating !== a.average_rating) return b.average_rating - a.average_rating;
          return Number(b.is_featured) - Number(a.is_featured);
        })
        .slice(0, 8);

      let hero = DEFAULT_HERO_CONFIG;
      if (settingsRes.data?.setting_value && typeof settingsRes.data.setting_value === 'object') {
        const val = settingsRes.data.setting_value as Partial<HeroBannerConfig>;
        hero = {
          eyebrow: val.eyebrow || DEFAULT_HERO_CONFIG.eyebrow,
          headline: val.headline || DEFAULT_HERO_CONFIG.headline,
          subheadline: val.subheadline || DEFAULT_HERO_CONFIG.subheadline,
          ctaLabel: val.ctaLabel || DEFAULT_HERO_CONFIG.ctaLabel,
          ctaTo: val.ctaTo || DEFAULT_HERO_CONFIG.ctaTo,
          imageUrl: val.imageUrl ?? null,
        };
      }

      const testimonials = !reviewsRes.error && reviewsRes.data
        ? (reviewsRes.data as PublicReview[])
        : [];

      return {
        hero,
        featuredCategories: (categoriesRes.data ?? []).slice(0, 6),
        featuredProducts: featuredProducts.length > 0 ? featuredProducts : newArrivals.slice(0, 4),
        newArrivals,
        specialOffers,
        bestSelling,
        testimonials,
      };
    }, 'Unable to load storefront homepage data.');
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
        error:
          'Supabase is not configured yet. Connect VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to submit enquiries.',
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

  async subscribeNewsletter(email: string): Promise<ApiResult<{ alreadySubscribed: boolean }>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error:
          'Supabase is not configured yet. Newsletter subscriptions activate once live environment keys are configured.',
        statusCode: 503,
      };
    }

    return executeRequest(async () => {
      const { error } = await supabase
        .from('newsletter_subscribers')
        .insert([{ email: email.trim().toLowerCase() }]);

      if (error) {
        if (error.code === '23505') {
          return { alreadySubscribed: true };
        }
        throw error;
      }

      return { alreadySubscribed: false };
    }, 'Unable to subscribe to the newsletter right now.');
  },
};
