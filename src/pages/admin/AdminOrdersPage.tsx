import React from 'react';
import { ShoppingCart } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminOrdersPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 7 Implementation"
      title="Order Administration"
      description="Search orders by reference, inspect purchased items and delivery details, update fulfillment status, and manage cancellations or refunds."
      icon={<ShoppingCart className="w-5 h-5" />}
      plannedCapabilities={[
        'Search by order reference & status filter',
        'Guest and registered order management',
        'Audit log in order_status_history',
        'Safe stock restoration on cancellation',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="View Customers"
      secondaryCtaTo={ROUTES.ADMIN_CUSTOMERS}
    />
  );
};
