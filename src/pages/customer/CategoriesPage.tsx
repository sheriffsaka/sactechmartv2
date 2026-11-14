import React from 'react';
import { FolderTree } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const CategoriesPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Customer Storefront"
      phaseNote="Phase 2 Implementation"
      title="Product Categories"
      description="Organized storefront category navigation backed by the Supabase categories table and category-images storage bucket."
      icon={<FolderTree className="w-5 h-5" />}
      plannedCapabilities={[
        'Public read access for active categories',
        'Category image thumbnails and descriptions',
        'Direct filtering into the Shop catalogue',
        'Responsive multi-column category grid',
      ]}
      primaryCtaLabel="Go to Shop"
      primaryCtaTo={ROUTES.SHOP}
      secondaryCtaLabel="Back to Home"
      secondaryCtaTo={ROUTES.HOME}
    />
  );
};
