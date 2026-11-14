import React from 'react';
import { useParams } from 'react-router-dom';
import { Package } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const ProductDetailsPage: React.FC = () => {
  const { slug } = useParams<{ slug?: string }>();

  return (
    <PlaceholderFeatureView
      sectionLabel="Product Details"
      phaseNote="Phase 2 Implementation"
      title={slug ? `Product: ${slug}` : 'Product Details View'}
      description="Dedicated product detail template prepared for multi-image galleries, SKU metadata, live stock checks, customer reviews, and related items."
      icon={<Package className="w-5 h-5" />}
      plannedCapabilities={[
        'Multi-image gallery from product_images',
        'Regular vs discounted NGN pricing',
        'Stock-capped quantity selector',
        'Verified customer ratings and reviews',
      ]}
      primaryCtaLabel="Browse Shop"
      primaryCtaTo={ROUTES.SHOP}
      secondaryCtaLabel="View Cart"
      secondaryCtaTo={ROUTES.CART}
    />
  );
};
