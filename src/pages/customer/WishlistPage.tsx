import React from 'react';
import { Heart } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const WishlistPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Saved Items"
      phaseNote="Phase 6 Implementation"
      title="Saved Wishlist"
      description="Save products for future purchase, monitor live stock availability and NGN price updates, and move items directly into your cart."
      icon={<Heart className="w-5 h-5" />}
      plannedCapabilities={[
        'Add and remove saved products',
        'Live price and stock availability display',
        'One-click move to shopping cart',
        'Synced with registered customer account',
      ]}
      primaryCtaLabel="Explore Shop"
      primaryCtaTo={ROUTES.SHOP}
      secondaryCtaLabel="Sign In"
      secondaryCtaTo={ROUTES.LOGIN}
    />
  );
};
