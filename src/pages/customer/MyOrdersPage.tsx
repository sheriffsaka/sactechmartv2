import React from 'react';
import { Package } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const MyOrdersPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Customer Orders"
      phaseNote="Phase 6 Implementation"
      title="My Orders & Tracking"
      description="View order references, NGN payment status, itemized receipts, and real-time fulfillment status history."
      icon={<Package className="w-5 h-5" />}
      plannedCapabilities={[
        'Unique order reference tracking',
        'Full 9-stage order status timeline',
        'Payment verification details',
        'Verified-purchase review submission',
      ]}
      primaryCtaLabel="Browse Shop"
      primaryCtaTo={ROUTES.SHOP}
      secondaryCtaLabel="My Account"
      secondaryCtaTo={ROUTES.MY_ACCOUNT}
    />
  );
};
