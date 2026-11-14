import React from 'react';
import { Package } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminProductsPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 7 Implementation"
      title="Product Management"
      description="Create, edit, archive, and publish products with NGN pricing, SKUs, stock thresholds, and multi-image uploads to Supabase Storage."
      icon={<Package className="w-5 h-5" />}
      plannedCapabilities={[
        'Add & edit product records',
        'Upload images to product-images bucket',
        'Set regular and discount NGN prices',
        'Toggle featured and active visibility',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="Manage Categories"
      secondaryCtaTo={ROUTES.ADMIN_CATEGORIES}
    />
  );
};
