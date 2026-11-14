import React from 'react';
import { CreditCard } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const CheckoutPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Checkout & Payment"
      phaseNote="Phase 4 & 5 Implementation"
      title="Checkout"
      description="Streamlined guest and registered customer checkout featuring server-side price validation, concurrency-safe stock reservation, and Paystack verification."
      icon={<CreditCard className="w-5 h-5" />}
      plannedCapabilities={[
        'Mandatory guest checkout without registration',
        'Saved address selection for signed-in users',
        'Backend-calculated totals, delivery, and coupons',
        'Paystack & Pay on Delivery payment workflows',
      ]}
      primaryCtaLabel="Review Cart"
      primaryCtaTo={ROUTES.CART}
      secondaryCtaLabel="Continue Shopping"
      secondaryCtaTo={ROUTES.SHOP}
    />
  );
};
