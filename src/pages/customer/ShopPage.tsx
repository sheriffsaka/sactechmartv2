import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, ShoppingBag, X } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Select } from '@/src/components/common/Select';
import { ProductCard } from '@/src/components/customer/ProductCard';
import { ProductCardSkeleton } from '@/src/components/customer/ProductCardSkeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useAuth } from '@/src/hooks/useAuth';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import type {
  Category,
  ProductCatalogItem,
  ProductSortOption,
} from '@/src/types/database.types';
import { formatNaira } from '@/src/utils/currency';

const SORT_OPTIONS: Array<{ label: string; value: ProductSortOption }> = [
  { label: 'Newest Arrivals', value: 'newest' },
  { label: 'Price: Lowest to Highest', value: 'price_asc' },
  { label: 'Price: Highest to Lowest', value: 'price_desc' },
  { label: 'Popularity', value: 'popularity' },
  { label: 'Customer Rating', value: 'rating_desc' },
];

export const ShopPage: React.FC = () => {
  const { isConfigured } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const queryParam = searchParams.get('q') ?? '';
  const categoryParam = searchParams.get('category') ?? '';
  const minPriceParam = searchParams.get('minPrice') ?? '';
  const maxPriceParam = searchParams.get('maxPrice') ?? '';
  const inStockParam = searchParams.get('inStock') === 'true';
  const sortParam = (searchParams.get('sort') as ProductSortOption) || 'newest';
  const pageParam = Math.max(1, Number(searchParams.get('page') || '1') || 1);

  const [searchInput, setSearchInput] = useState(queryParam);
  const [minPriceInput, setMinPriceInput] = useState(minPriceParam);
  const [maxPriceInput, setMaxPriceInput] = useState(maxPriceParam);
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  const [suggestions, setSuggestions] = useState<ProductCatalogItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductCatalogItem[]>([]);
  const [alternatives, setAlternatives] = useState<ProductCatalogItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(queryParam);
    setMinPriceInput(minPriceParam);
    setMaxPriceInput(maxPriceParam);
  }, [queryParam, minPriceParam, maxPriceParam]);

  useEffect(() => {
    let active = true;
    void databaseService.getActiveCategories().then((res) => {
      if (active && res.data) {
        setCategories(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isConfigured || searchInput.trim().length < 2) {
      setSuggestions([]);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      const res = await databaseService.getSearchSuggestions(searchInput, 5);
      if (active && res.data) {
        setSuggestions(res.data);
      }
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchInput, isConfigured]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);

    const parsedMin = minPriceParam ? Number(minPriceParam) : undefined;
    const parsedMax = maxPriceParam ? Number(maxPriceParam) : undefined;

    const res = await databaseService.getCatalogProducts({
      search: queryParam || undefined,
      categorySlug: categoryParam || undefined,
      minPrice: typeof parsedMin === 'number' && !Number.isNaN(parsedMin) ? parsedMin : undefined,
      maxPrice: typeof parsedMax === 'number' && !Number.isNaN(parsedMax) ? parsedMax : undefined,
      inStockOnly: inStockParam,
      sortBy: sortParam,
      page: pageParam,
      pageSize: APP_CONFIG.defaultPageSize,
    });

    if (res.error || !res.data) {
      setError(res.error ?? 'Unable to load product catalogue.');
      setProducts([]);
      setTotalCount(0);
      setTotalPages(0);
      setLoading(false);
      return;
    }

    setProducts(res.data.items);
    setTotalCount(res.data.total);
    setTotalPages(res.data.totalPages);

    if (res.data.items.length === 0 && isConfigured) {
      const altRes = await databaseService.getSuggestedAlternativeProducts(4);
      setAlternatives(altRes.data ?? []);
    } else {
      setAlternatives([]);
    }

    setLoading(false);
  }, [queryParam, categoryParam, minPriceParam, maxPriceParam, inStockParam, sortParam, pageParam, isConfigured]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const updateParams = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === '') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    });
    if (resetPage) {
      next.delete('page');
    }
    setSearchParams(next);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    updateParams({ q: searchInput.trim() || null });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setSuggestions([]);
    setShowSuggestions(false);
    updateParams({ q: null });
  };

  const handleApplyPriceRange = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({
      minPrice: minPriceInput.trim() || null,
      maxPrice: maxPriceInput.trim() || null,
    });
  };

  const handleClearAllFilters = () => {
    setSearchInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setSearchParams({});
  };

  const hasActiveFilters = Boolean(
    queryParam || categoryParam || minPriceParam || maxPriceParam || inStockParam || sortParam !== 'newest'
  );

  const categoryOptions = [
    { label: 'All Categories', value: '' },
    ...categories.map((cat) => ({ label: cat.name, value: cat.slug })),
  ];

  const startIndex = totalCount === 0 ? 0 : (pageParam - 1) * APP_CONFIG.defaultPageSize + 1;
  const endIndex = Math.min(totalCount, pageParam * APP_CONFIG.defaultPageSize);

  return (
    <div className="space-y-8">
      {/* Header & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Customer Storefront</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Shop Catalogue
          </h1>
          <p className="text-sm text-slate-600">
            Filter by category, price range, or availability across active products.
          </p>
        </div>

        <div className="relative w-full lg:w-96">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <Input
              placeholder="Search name, SKU, or category..."
              value={searchInput}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setShowSuggestions(true);
              }}
              leftIcon={<Search className="w-4 h-4" />}
              rightElement={
                searchInput ? (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="rounded-md p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : null
              }
              aria-label="Search products"
            />
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>

          {showSuggestions && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100 overflow-hidden">
              {suggestions.map((item) => {
                const effPrice =
                  item.discount_price !== null && item.discount_price < item.price
                    ? item.discount_price
                    : item.price;

                return (
                  <Link
                    key={item.id}
                    to={`${ROUTES.PRODUCT}${encodeURIComponent(item.slug)}`}
                    className="flex items-center justify-between gap-3 p-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProductImageFrame
                        src={item.primary_image_url}
                        alt={item.name}
                        aspectClassName="w-10 h-10 rounded-md shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                        <p className="font-mono-tabular text-[11px] text-slate-500">{item.sku}</p>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-900 shrink-0">
                      {formatNaira(effPrice)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFiltersOpenMobile((prev) => !prev)}
            leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            className="lg:hidden"
          >
            {filtersOpenMobile ? 'Hide Filters' : 'Filters'}
          </Button>
          <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
            {totalCount === 0
              ? '0 products'
              : `Showing ${startIndex}–${endIndex} of ${totalCount} products`}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              Reset all
            </button>
          )}
        </div>

        <div className="w-full sm:w-56">
          <Select
            aria-label="Sort products"
            options={SORT_OPTIONS}
            value={sortParam}
            onChange={(e) => updateParams({ sort: e.target.value })}
          />
        </div>
      </div>

      {/* Main Content Split: Filters Sidebar + Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Filters Panel */}
        <aside
          className={`lg:col-span-3 rounded-xl border border-slate-200 bg-white p-5 space-y-6 ${
            filtersOpenMobile ? 'block' : 'hidden lg:block'
          }`}
          aria-label="Catalogue filters"
        >
          <Select
            label="Category"
            options={categoryOptions}
            value={categoryParam}
            onChange={(e) => updateParams({ category: e.target.value || null })}
          />

          <form onSubmit={handleApplyPriceRange} className="space-y-3 border-t border-slate-100 pt-5">
            <p className="text-sm font-medium text-slate-800">Price Range (NGN)</p>
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                type="number"
                min="0"
                placeholder="Min ₦"
                aria-label="Minimum price in Naira"
                value={minPriceInput}
                onChange={(e) => setMinPriceInput(e.target.value)}
              />
              <Input
                type="number"
                min="0"
                placeholder="Max ₦"
                aria-label="Maximum price in Naira"
                value={maxPriceInput}
                onChange={(e) => setMaxPriceInput(e.target.value)}
              />
            </div>
            <Button type="submit" variant="outline" size="sm" fullWidth>
              Apply Price Filter
            </Button>
          </form>

          <div className="border-t border-slate-100 pt-5">
            <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
              <span className="text-sm font-medium text-slate-800">In Stock Only</span>
              <input
                type="checkbox"
                checked={inStockParam}
                onChange={(e) =>
                  updateParams({ inStock: e.target.checked ? 'true' : null })
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
            </label>
          </div>
        </aside>

        {/* Product Grid & States */}
        <div className="lg:col-span-9 space-y-8">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <ProductCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <EmptyState
              title="Unable to load products"
              description={error}
              action={
                <Button variant="primary" onClick={() => void loadCatalog()}>
                  Retry
                </Button>
              }
            />
          ) : products.length === 0 ? (
            <div className="space-y-10">
              <EmptyState
                icon={<ShoppingBag className="w-5 h-5" />}
                title={
                  !isConfigured
                    ? 'Catalogue Awaits Supabase Connection'
                    : queryParam
                      ? `No products matched "${queryParam}"`
                      : 'No products matched your filters'
                }
                description={
                  !isConfigured
                    ? 'Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and run the schema migration to query live products, prices, and stock.'
                    : 'Try adjusting your search keywords, clearing price bounds, or browsing another category.'
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="primary" onClick={handleClearAllFilters}>
                      Clear Filters
                    </Button>
                  ) : (
                    <Link to={ROUTES.HOME}>
                      <Button variant="primary">Return Home</Button>
                    </Link>
                  )
                }
                secondaryAction={
                  <Link to={ROUTES.CATEGORIES}>
                    <Button variant="outline">Browse Categories</Button>
                  </Link>
                }
              />

              {alternatives.length > 0 && (
                <div className="space-y-4">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Suggested Alternative Products
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                    {alternatives.map((item) => (
                      <ProductCard key={item.id} product={item} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <nav
                  className="flex items-center justify-between border-t border-slate-200 pt-6"
                  aria-label="Catalogue pagination"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pageParam <= 1}
                    onClick={() => updateParams({ page: String(pageParam - 1) }, false)}
                    leftIcon={<ChevronLeft className="w-4 h-4" />}
                  >
                    Previous
                  </Button>

                  <span className="font-mono-tabular text-xs font-medium text-slate-600">
                    Page {pageParam} of {totalPages}
                  </span>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pageParam >= totalPages}
                    onClick={() => updateParams({ page: String(pageParam + 1) }, false)}
                    rightIcon={<ChevronRight className="w-4 h-4" />}
                  >
                    Next
                  </Button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
