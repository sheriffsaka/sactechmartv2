import React from 'react';
import { FolderTree } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminCategoriesPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 7 Implementation"
      title="Category Management"
      description="Create and organize product categories, upload category imagery, and control storefront category visibility."
      icon={<FolderTree className="w-5 h-5" />}
      plannedCapabilities={[
        'Create, edit, and deactivate categories',
        'URL slug validation & uniqueness',
        'Upload banners to category-images bucket',
        'Product count per category',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="Manage Products"
      secondaryCtaTo={ROUTES.ADMIN_PRODUCTS}
    />
  );
};
