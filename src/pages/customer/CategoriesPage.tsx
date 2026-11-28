import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderTree } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Skeleton } from '@/src/components/common/Skeleton';
import { CategoryCard } from '@/src/components/customer/CategoryCard';
import { useAuth } from '@/src/hooks/useAuth';
import { ROUTES } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import type { CategoryWithCount } from '@/src/types/database.types';

export const CategoriesPage: React.FC = () => {
  const { isConfigured } = useAuth();
  const [categories, setCategories] = useState<CategoryWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await databaseService.getActiveCategoriesWithCounts();
    if (res.error) {
      setError(res.error);
    } else {
      setCategories(res.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">Storefront Taxonomy</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Product Categories
          </h1>
          <p className="text-sm text-slate-600">
            Select a category to filter available products and compare stock across the store.
          </p>
        </div>

        <Link to={ROUTES.SHOP}>
          <Button variant="outline">View All Products</Button>
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <Skeleton className="aspect-[16/10] w-full rounded-none" />
              <div className="p-5 space-y-2.5">
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3.5 w-1/3 mt-2" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load categories"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadCategories()}>
              Retry
            </Button>
          }
        />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<FolderTree className="w-5 h-5" />}
          title={isConfigured ? 'No active categories available' : 'Supabase Configuration Needed'}
          description={
            isConfigured
              ? 'Active product categories will appear here once added by a store administrator.'
              : 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and run the database migration to display active categories.'
          }
          action={
            <Link to={ROUTES.SHOP}>
              <Button variant="primary">Go to Shop</Button>
            </Link>
          }
          secondaryAction={
            <Link to={ROUTES.HOME}>
              <Button variant="outline">Return Home</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((category) => (
            <CategoryCard key={category.id} category={category} />
          ))}
        </div>
      )}
    </div>
  );
};
