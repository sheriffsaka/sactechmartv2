import React from 'react';
import { Settings } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminSettingsPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 7 & 8 Implementation"
      title="Store Settings"
      description="Configure store branding, Paystack & Pay on Delivery availability, Nigerian state delivery fees, tax policies, and administrative roles."
      icon={<Settings className="w-5 h-5" />}
      plannedCapabilities={[
        'General store name & branding asset upload',
        'Delivery fee rules by Nigerian state',
        'Payment method toggles (Paystack / POD)',
        'Coupon & promotional campaign defaults',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="View Storefront"
      secondaryCtaTo={ROUTES.HOME}
    />
  );
};
