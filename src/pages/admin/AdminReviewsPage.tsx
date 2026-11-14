import React from 'react';
import { MessageSquareQuote } from 'lucide-react';
import { PlaceholderFeatureView } from '@/src/components/common/PlaceholderFeatureView';
import { ROUTES } from '@/src/lib/config';

export const AdminReviewsPage: React.FC = () => {
  return (
    <PlaceholderFeatureView
      sectionLabel="Admin Operations"
      phaseNote="Phase 8 Implementation"
      title="Review Moderation"
      description="Approve, hide, or remove verified-purchase customer product reviews and maintain accurate aggregate product ratings."
      icon={<MessageSquareQuote className="w-5 h-5" />}
      plannedCapabilities={[
        'Approve or unapprove submitted reviews',
        'Verified purchase badge verification',
        'Automatic product rating recalculation',
        'Filter pending vs published reviews',
      ]}
      primaryCtaLabel="Back to Dashboard"
      primaryCtaTo={ROUTES.ADMIN_DASHBOARD}
      secondaryCtaLabel="Store Settings"
      secondaryCtaTo={ROUTES.ADMIN_SETTINGS}
    />
  );
};
