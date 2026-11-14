import React from 'react';
import { Boxes } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminInventoryPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 7 Implementation"
      title="Inventory Management"
      description="Monitor stock quantities, filter low-stock or out-of-stock SKUs, and record auditable stock movements via PostgreSQL transactions."
      icon={<Boxes className="w-5 h-5" />}
      plannedCapabilities={[
        'Increase or reduce stock via RPC functions',
        'Audit trail in inventory_logs table',
        'Low-stock & out-of-stock filter views',
        'Reason & administrator attribution',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="View Orders"
      secondaryCtaTo={ROUTES.ADMIN_ORDERS}
    />
  );
};
