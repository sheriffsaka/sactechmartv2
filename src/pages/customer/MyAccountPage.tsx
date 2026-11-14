import React from 'react';
import { User } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const MyAccountPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Customer Dashboard"
      phaseNote="Phase 6 Implementation"
      title="My Account"
      description="Registered customer dashboard for managing profile information, saved Nigerian delivery addresses, and account security settings."
      icon={<User className="w-5 h-5" />}
      plannedCapabilities={[
        'Profile overview and personal details',
        'Saved delivery address management',
        'Session and password management',
        'Quick links to orders and wishlist',
      ]}
      primaryCtaLabel="View My Orders"
      primaryCtaTo={ROUTES.MY_ORDERS}
      secondaryCtaLabel="Customer Sign In"
      secondaryCtaTo={ROUTES.LOGIN}
    />
  );
};
