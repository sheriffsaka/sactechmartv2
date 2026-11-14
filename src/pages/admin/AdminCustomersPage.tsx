import React from 'react';
import { Users } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminCustomersPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 7 Implementation"
      title="Customer Management"
      description="Inspect registered customer profiles, review customer order history, and manage account status."
      icon={<Users className="w-5 h-5" />}
      plannedCapabilities={[
        'Search registered customer directory',
        'View contact details and saved addresses',
        'Inspect customer order history',
        'Activate or deactivate accounts',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="View Orders"
      secondaryCtaTo={ROUTES.ADMIN_ORDERS}
    />
  );
};
