import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const CartPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Shopping Cart"
      phaseNote="Phase 3 Implementation"
      title="Your Shopping Cart"
      description="Persistent shopping cart supporting both anonymous guest cart tokens and authenticated customer accounts with automatic merge on login."
      icon={<ShoppingBag className="w-5 h-5" />}
      plannedCapabilities={[
        'Add, update, and remove cart items',
        'Live stock availability checks',
        'Automatic NGN subtotal calculation',
        'Guest-to-registered cart merge workflow',
      ]}
      primaryCtaLabel="Browse Products"
      primaryCtaTo={ROUTES.SHOP}
      secondaryCtaLabel="Proceed to Checkout"
      secondaryCtaTo={ROUTES.CHECKOUT}
    />
  );
};
