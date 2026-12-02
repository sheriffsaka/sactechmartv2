import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  MessageSquareQuote,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Select } from '@/src/components/common/Select';
import { Skeleton } from '@/src/components/common/Skeleton';
import { StarRating } from '@/src/components/customer/StarRating';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { adminService } from '@/src/services/admin.service';
import type { AdminReviewRecord } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';

type ReviewStatusFilter = 'all' | 'pending' | 'approved';

const RATING_FILTER_OPTIONS = [
  { label: 'All Ratings', value: 'all' },
  { label: '5 Stars', value: '5' },
  { label: '4 Stars', value: '4' },
  { label: '3 Stars', value: '3' },
  { label: '2 Stars', value: '2' },
  { label: '1 Star', value: '1' },
];

export const AdminReviewsPage: React.FC = () => {
  const { showToast } = useToast();

  const [reviews, setReviews] = useState<AdminReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminReviewRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminService.getReviews('all');
    if (res.error) {
      setError(res.error);
    } else {
      setReviews(res.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const summary = useMemo(() => {
    const total = reviews.length;
    const approved = reviews.filter((r) => r.is_approved);
    const pending = reviews.length - approved.length;
    const avgApproved =
      approved.length > 0
        ? approved.reduce((sum, r) => sum + Number(r.rating || 0), 0) / approved.length
        : 0;

    return {
      total,
      pending,
      published: approved.length,
      avgApproved,
    };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    const numericRating = ratingFilter === 'all' ? null : Number(ratingFilter);

    return reviews.filter((review) => {
      if (statusFilter === 'pending' && review.is_approved) return false;
      if (statusFilter === 'approved' && !review.is_approved) return false;
      if (numericRating !== null && Math.round(review.rating) !== numericRating) return false;

      if (!q) return true;
      return (
        review.product_name.toLowerCase().includes(q) ||
        review.product_sku.toLowerCase().includes(q) ||
        review.reviewer_name.toLowerCase().includes(q) ||
        review.reviewer_email.toLowerCase().includes(q) ||
        (review.review_title ?? '').toLowerCase().includes(q) ||
        review.review_text.toLowerCase().includes(q)
      );
    });
  }, [reviews, statusFilter, ratingFilter, search]);

  const handleToggleApproval = async (review: AdminReviewRecord) => {
    const nextApproved = !review.is_approved;
    setBusyId(review.id);
    const res = await adminService.moderateReview(review.id, nextApproved);
    setBusyId(null);

    if (res.error) {
      showToast({
        title: 'Moderation update failed',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    setReviews((prev) =>
      prev.map((item) =>
        item.id === review.id ? { ...item, is_approved: nextApproved } : item
      )
    );
    showToast({
      title: nextApproved ? 'Review published' : 'Review hidden',
      message: nextApproved
        ? 'This review now contributes to the product rating.'
        : 'This review has been hidden from the storefront.',
      variant: 'success',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await adminService.deleteReview(deleteTarget.id);
    setDeleting(false);

    if (res.error) {
      showToast({
        title: 'Unable to delete review',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    setReviews((prev) => prev.filter((r) => r.id !== deleteTarget.id));
    setDeleteTarget(null);
    showToast({ title: 'Review deleted', variant: 'success' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Review Moderation
          </h1>
          <p className="text-sm text-slate-600">
            Approve, hide, or remove verified customer reviews and maintain accurate product ratings.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadReviews()}
          leftIcon={<RefreshCw className="w-4 h-4" />}
          className="shrink-0"
        >
          Refresh
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Reviews</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">{summary.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Pending Approval</p>
          <p
            className={cn(
              'font-mono-tabular text-2xl font-bold',
              summary.pending > 0 ? 'text-amber-700' : 'text-slate-900'
            )}
          >
            {summary.pending}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Published Reviews</p>
          <p className="font-mono-tabular text-2xl font-bold text-emerald-700">
            {summary.published}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Avg Published Rating</p>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900">
            {summary.published > 0 ? summary.avgApproved.toFixed(1) : '0.0'}
            <span className="text-sm font-normal text-slate-400"> / 5</span>
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="w-full lg:max-w-sm">
          <Input
            placeholder="Search by product, SKU, reviewer, or comment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(
              [
                { key: 'all', label: `All (${summary.total})` },
                { key: 'pending', label: `Pending (${summary.pending})` },
                { key: 'approved', label: `Published (${summary.published})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                  statusFilter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="w-36">
            <Select
              aria-label="Filter by star rating"
              options={RATING_FILTER_OPTIONS}
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Reviews List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load customer reviews"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadReviews()}>
              Retry
            </Button>
          }
        />
      ) : filteredReviews.length === 0 ? (
        <EmptyState
          icon={<MessageSquareQuote className="w-5 h-5" />}
          title="No reviews match your filter"
          description={
            reviews.length === 0
              ? 'Customer reviews submitted by verified buyers will appear here for moderation.'
              : 'Adjust your search query, status tab, or star rating filter.'
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {filteredReviews.map((review) => {
            const isBusy = busyId === review.id;

            return (
              <article key={review.id} className="p-5 sm:p-6 space-y-4 hover:bg-slate-50/50">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      {review.product_slug ? (
                        <Link
                          to={`${ROUTES.PRODUCT}${encodeURIComponent(review.product_slug)}`}
                          className="inline-flex items-center gap-1 font-display font-semibold text-sm text-slate-900 hover:text-teal-700"
                        >
                          <span>{review.product_name}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="font-display font-semibold text-sm text-slate-900">
                          {review.product_name}
                        </span>
                      )}
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-mono-tabular text-slate-500">SKU: {review.product_sku}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <StarRating rating={review.rating} showNumeric={false} size="sm" />
                      <span className="font-medium text-slate-700">{review.reviewer_name}</span>
                      <span className="text-slate-400">{review.reviewer_email}</span>
                      {review.verified_purchase && (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Verified Purchase
                        </span>
                      )}
                      <span className="font-mono-tabular text-slate-400">
                        {new Date(review.created_at).toLocaleDateString('en-NG', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'text-xs font-semibold mr-2',
                        review.is_approved ? 'text-emerald-700' : 'text-amber-700'
                      )}
                    >
                      {review.is_approved ? 'Published' : 'Pending Approval'}
                    </span>

                    <Button
                      variant={review.is_approved ? 'outline' : 'primary'}
                      size="sm"
                      disabled={isBusy}
                      isLoading={isBusy}
                      onClick={() => void handleToggleApproval(review)}
                      leftIcon={
                        review.is_approved ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {review.is_approved ? 'Hide' : 'Approve'}
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(review)}
                      className="text-red-700 hover:bg-red-50 hover:text-red-800"
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  {review.review_title && (
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      {review.review_title}
                    </h2>
                  )}
                  <p className="text-sm text-slate-700 leading-relaxed">{review.review_text}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Product Review"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" isLoading={deleting} onClick={() => void handleConfirmDelete()}>
              Delete Review
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Permanently delete the review by{' '}
          <span className="font-semibold text-slate-900">{deleteTarget?.reviewer_name}</span> for{' '}
          <span className="font-semibold text-slate-900">{deleteTarget?.product_name}</span>? This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
};
