import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, Printer, Search, ShieldCheck } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Select } from '@/src/components/common/Select';
import { Skeleton } from '@/src/components/common/Skeleton';
import { Textarea } from '@/src/components/common/Textarea';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useToast } from '@/src/hooks/useToast';
import { adminService } from '@/src/services/admin.service';
import type {
  AdminOrderDetailData,
  AdminOrderSummary,
  OrderStatus,
} from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';

const ORDER_STATUS_OPTIONS: Array<{ label: string; value: OrderStatus }> = [
  { label: 'Pending Payment', value: 'pending_payment' },
  { label: 'Payment Confirmed', value: 'payment_confirmed' },
  { label: 'Processing', value: 'processing' },
  { label: 'Ready for Dispatch', value: 'ready_for_dispatch' },
  { label: 'Shipped', value: 'shipped' },
  { label: 'Out for Delivery', value: 'out_for_delivery' },
  { label: 'Delivered', value: 'delivered' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Refunded', value: 'refunded' },
];

function formatStatusLabel(raw: string): string {
  return raw
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getStatusColorClass(status: string): string {
  if (status === 'delivered' || status === 'paid' || status === 'payment_confirmed') {
    return 'text-emerald-700';
  }
  if (status === 'cancelled' || status === 'failed') {
    return 'text-red-700';
  }
  if (status === 'refunded') {
    return 'text-slate-600';
  }
  return 'text-teal-700';
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export const AdminOrdersPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [orders, setOrders] = useState<AdminOrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<AdminOrderDetailData | null>(null);

  const [nextStatus, setNextStatus] = useState<OrderStatus>('processing');
  const [statusNotes, setStatusNotes] = useState('');
  const [restoreStock, setRestoreStock] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminService.getOrders({
      search,
      status: statusFilter,
      paymentStatus: paymentFilter,
      dateFrom,
      dateTo,
    });

    if (res.error) {
      setError(res.error);
    } else {
      setOrders(res.data ?? []);
    }
    setLoading(false);
  }, [search, statusFilter, paymentFilter, dateFrom, dateTo]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOrders();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadOrders]);

  const openOrderDetail = async (orderId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    const res = await adminService.getOrderDetail(orderId);
    setDetailLoading(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Unable to load order',
        message: res.error ?? 'Order could not be found.',
        variant: 'error',
      });
      setDetailOpen(false);
      return;
    }

    setDetail(res.data);
    setNextStatus(res.data.order.order_status);
    setStatusNotes('');
    setRestoreStock(true);
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;

    setUpdatingStatus(true);
    const res = await adminService.updateOrderStatus(
      detail.order.id,
      nextStatus,
      statusNotes,
      restoreStock
    );
    setUpdatingStatus(false);

    if (res.error) {
      showToast({
        title: 'Status update failed',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    const restored = res.data?.restored_units ?? 0;
    showToast({
      title: 'Order status updated',
      message:
        restored > 0
          ? `Updated to ${formatStatusLabel(nextStatus)} and restored ${restored} unit(s) to inventory.`
          : `Order ${detail.order.order_number} updated to ${formatStatusLabel(nextStatus)}.`,
      variant: 'success',
    });

    await openOrderDetail(detail.order.id);
    await loadOrders();
  };

  const handleExportCsv = () => {
    if (orders.length === 0) return;

    const headers = [
      'Order Number',
      'Date',
      'Customer Name',
      'Customer Email',
      'Customer Phone',
      'Account Type',
      'Items',
      'Payment Method',
      'Payment Status',
      'Order Status',
      'Subtotal (NGN)',
      'Delivery Fee (NGN)',
      'Discount (NGN)',
      'Total Amount (NGN)',
    ];

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...orders.map((o) =>
        [
          o.order_number,
          new Date(o.created_at).toISOString(),
          o.customer_name,
          o.customer_email,
          o.customer_phone,
          o.user_id ? 'Registered' : 'Guest',
          o.item_count,
          o.payment_method === 'paystack' ? 'Paystack' : 'Pay on Delivery',
          o.payment_status,
          o.order_status,
          o.subtotal,
          o.delivery_fee,
          o.discount_amount,
          o.total_amount,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sactechmart-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setPaymentFilter('all');
    setDateFrom('');
    setDateTo('');
    if (searchParams.has('search')) {
      setSearchParams({});
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Order Administration
          </h1>
          <p className="text-sm text-slate-600">
            Inspect guest and registered orders, manage fulfillment stages, and export order summaries.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          leftIcon={<Download className="w-4 h-4" />}
          onClick={handleExportCsv}
          disabled={orders.length === 0}
          className="shrink-0"
        >
          Download CSV ({orders.length})
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
        <div className="lg:col-span-2">
          <Input
            label="Search Orders"
            placeholder="Order ref (STM-...), name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <Select
          label="Fulfillment Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { label: 'All Statuses', value: 'all' },
            ...ORDER_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
          ]}
        />

        <Select
          label="Payment Status"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          options={[
            { label: 'All Payments', value: 'all' },
            { label: 'Pending', value: 'pending' },
            { label: 'Paid', value: 'paid' },
            { label: 'Failed', value: 'failed' },
            { label: 'Refunded', value: 'refunded' },
          ]}
        />

        <div className="grid grid-cols-2 gap-2">
          <Input
            label="From"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            label="To"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
      </div>

      {/* Orders Table */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load orders"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadOrders()}>
              Retry
            </Button>
          }
        />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders match these filters"
          description="Try clearing search criteria or expanding the date range."
          action={
            <Button variant="outline" onClick={clearFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Order Ref</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Fulfillment</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-mono-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {order.order_number}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 truncate max-w-[180px]">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {order.user_id ? 'Registered' : 'Guest'} · {order.customer_email}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-700">
                      {order.item_count}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span className={cn('font-semibold', getStatusColorClass(order.payment_status))}>
                        {formatStatusLabel(order.payment_status)}
                      </span>
                      <span className="block text-slate-500">
                        {order.payment_method === 'paystack' ? 'Paystack' : 'Pay on Delivery'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span className={cn('font-semibold', getStatusColorClass(order.order_status))}>
                        {formatStatusLabel(order.order_status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                      {new Date(order.created_at).toLocaleDateString('en-NG', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {formatNaira(order.total_amount)}
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="w-3.5 h-3.5" />}
                        onClick={() => void openOrderDetail(order.id)}
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Order Inspection & Fulfillment Modal */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? `Order ${detail.order.order_number}` : 'Order Details'}
        description={
          detail
            ? `Placed ${new Date(detail.order.created_at).toLocaleString('en-NG')} · ${
                detail.order.user_id ? 'Registered Customer' : 'Guest Checkout'
              }`
            : undefined
        }
        size="lg"
      >
        {detailLoading || !detail ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-36 w-full rounded-lg" />
          </div>
        ) : (
          <div className="space-y-6 max-h-[76vh] overflow-y-auto pr-1">
            {/* Customer & Delivery Info + Payment Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg border border-slate-200 p-4 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Customer & Delivery
                </p>
                <p className="font-semibold text-slate-900">{detail.order.customer_name}</p>
                <p className="text-xs text-slate-600">{detail.order.customer_email}</p>
                <p className="font-mono-tabular text-xs text-slate-600">
                  {detail.order.customer_phone}
                </p>
                <p className="text-xs text-slate-700 pt-1 leading-relaxed">
                  {detail.order.delivery_address}
                </p>
                {detail.order.delivery_instructions && (
                  <p className="text-xs text-slate-500">
                    Note: {detail.order.delivery_instructions}
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                <p className="font-semibold uppercase tracking-wider text-slate-500">
                  Financial Summary
                </p>
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular font-medium text-slate-900">
                    {formatNaira(detail.order.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee</span>
                  <span className="font-mono-tabular font-medium text-slate-900">
                    {formatNaira(detail.order.delivery_fee)}
                  </span>
                </div>
                {detail.order.discount_amount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono-tabular font-medium">
                      -{formatNaira(detail.order.discount_amount)}
                    </span>
                  </div>
                )}
                {detail.order.tax_amount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax</span>
                    <span className="font-mono-tabular font-medium text-slate-900">
                      {formatNaira(detail.order.tax_amount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                  <span>Total</span>
                  <span className="font-mono-tabular">{formatNaira(detail.order.total_amount)}</span>
                </div>
                <div className="flex justify-between pt-1 text-slate-600">
                  <span>
                    {detail.order.payment_method === 'paystack'
                      ? 'Paystack Online'
                      : 'Pay on Delivery'}
                  </span>
                  <span
                    className={cn(
                      'font-semibold',
                      getStatusColorClass(detail.order.payment_status)
                    )}
                  >
                    Payment: {formatStatusLabel(detail.order.payment_status)}
                  </span>
                </div>
              </div>
            </div>

            {/* Purchased Items */}
            <div className="rounded-lg border border-slate-200 p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Purchased Items ({detail.items.reduce((sum, i) => sum + i.quantity, 0)})
              </p>
              <div className="divide-y divide-slate-100">
                {detail.items.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImageFrame
                        src={item.product_image}
                        alt={item.product_name}
                        aspectClassName="w-11 h-11 rounded-md shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.product_name}
                        </p>
                        <p className="font-mono-tabular text-xs text-slate-500">
                          {item.product_sku} · {item.quantity} × {formatNaira(item.unit_price)}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-sm font-semibold text-slate-900 shrink-0">
                      {formatNaira(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Transaction Log */}
            {detail.payments.length > 0 && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                  <span>Payment Attempts</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {detail.payments.map((pay) => (
                    <div key={pay.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono-tabular font-medium text-slate-900">
                          {pay.payment_reference}
                        </p>
                        <p className="text-slate-500">
                          {pay.payment_provider.toUpperCase()}
                          {pay.channel ? ` · ${pay.channel.replace(/_/g, ' ')}` : ''}
                          {pay.gateway_response ? ` · ${pay.gateway_response}` : ''}
                        </p>
                      </div>
                      <span className={cn('font-semibold shrink-0', getStatusColorClass(pay.status))}>
                        {formatStatusLabel(pay.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Update Fulfillment Status Form */}
            <form
              onSubmit={handleUpdateStatus}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Update Order Fulfillment Status
                </p>
                {detail.order.stock_restored && (
                  <span className="text-xs font-medium text-emerald-700">
                    Inventory already restored
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="New Status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                  options={ORDER_STATUS_OPTIONS.map((opt) => ({
                    label: opt.label,
                    value: opt.value,
                  }))}
                />
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="outline"
                    fullWidth
                    onClick={() => window.print()}
                    leftIcon={<Printer className="w-4 h-4" />}
                  >
                    Print Order Summary
                  </Button>
                </div>
              </div>

              <Textarea
                label="Status Note (Optional)"
                rows={2}
                placeholder="Courier dispatch code, rider contact, or cancellation note..."
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
              />

              {(nextStatus === 'cancelled' || nextStatus === 'refunded') &&
                !detail.order.stock_restored && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={restoreStock}
                      onChange={(e) => setRestoreStock(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                    />
                    <span>Restore order quantities back to available product inventory (one-time)</span>
                  </label>
                )}

              <div className="flex justify-end pt-1">
                <Button type="submit" variant="primary" isLoading={updatingStatus}>
                  Save Status Update
                </Button>
              </div>
            </form>

            {/* Status History Timeline */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Order Status History
              </p>
              {detail.status_history.length === 0 ? (
                <p className="text-xs text-slate-500">No status transitions logged yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-4">
                  {detail.status_history.map((entry) => (
                    <div
                      key={entry.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">
                          {formatStatusLabel(entry.new_status)}
                        </span>
                        {entry.previous_status && (
                          <span className="text-slate-500">
                            {' '}
                            from {formatStatusLabel(entry.previous_status)}
                          </span>
                        )}
                        <span className="text-slate-500"> · {entry.changed_by_name}</span>
                        {entry.notes && (
                          <p className="text-slate-600 mt-0.5">{entry.notes}</p>
                        )}
                      </div>
                      <span className="font-mono-tabular text-slate-500 shrink-0">
                        {new Date(entry.created_at).toLocaleString('en-NG', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
