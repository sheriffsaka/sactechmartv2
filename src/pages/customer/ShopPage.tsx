import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ShoppingBag } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Skeleton } from '@/src/components/common/Skeleton';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { ROUTES } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import type { Product } from '@/src/types/database.types';

export const ShopPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(searchParams.get('q') ?? '');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!isSupabaseConfigured) return;
      setLoading(true);
      setError(null);
      const res = await databaseService.getActiveProducts({ search: initialQuery });
      if (!active) return;
      if (res.error) {
        setError(res.error);
      } else {
        setProducts(res.data ?? []);
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, [initialQuery]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Customer Storefront · Phase 2 Catalogue</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Product Catalogue
          </h1>
          <p className="text-sm text-slate-600">
            Browse active SactechMart products with real-time stock visibility and NGN pricing.
          </p>
        </div>

        <form onSubmit={handleSearch} className="flex w-full md:w-80 items-center gap-2">
          <Input
            placeholder="Search products..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            aria-label="Search products"
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="rounded-xl border border-slate-200 p-4 space-y-3">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load catalogue"
          description={error}
          action={
            <Button variant="primary" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="w-5 h-5" />}
          title={
            isSupabaseConfigured
              ? 'No active products found'
              : 'Product Catalogue Awaits Phase 2 & Supabase Setup'
          }
          description={
            isSupabaseConfigured
              ? 'No products matched your current filter. Try clearing your search query or check back soon.'
              : 'In Phase 1, the catalogue layout, search routing, and Supabase service layer are prepared. Live product cards and filtering will connect here in Phase 2.'
          }
          action={
            <Link to={ROUTES.HOME}>
              <Button variant="primary">Return Home</Button>
            </Link>
          }
          secondaryAction={
            <Link to={ROUTES.CATEGORIES}>
              <Button variant="outline">View Categories</Button>
            </Link>
          }
        />
      ) : null}
    </div>
  );
};
