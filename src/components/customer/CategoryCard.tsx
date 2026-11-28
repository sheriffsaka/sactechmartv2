import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ROUTES } from '@/src/lib/config';
import type { CategoryWithCount } from '@/src/types/database.types';
import { ProductImageFrame } from './ProductImageFrame';

interface CategoryCardProps {
  category: CategoryWithCount;
}

export const CategoryCard: React.FC<CategoryCardProps> = ({ category }) => {
  const targetUrl = `${ROUTES.SHOP}?category=${encodeURIComponent(category.slug)}`;

  return (
    <Link
      to={targetUrl}
      className="group flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
    >
      <ProductImageFrame
        src={category.image_url}
        alt={category.name}
        fallbackLabel={category.name}
        aspectClassName="aspect-[16/10]"
        imgClassName="group-hover:scale-[1.03]"
      />
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 gap-3">
        <div className="space-y-1">
          <h3 className="font-display text-base font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">
            {category.name}
          </h3>
          {category.description && (
            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
              {category.description}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <span className="font-mono-tabular font-medium text-slate-500">
            {category.product_count} {category.product_count === 1 ? 'product' : 'products'}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-teal-700 group-hover:translate-x-0.5 transition-transform">
            Browse
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
};
