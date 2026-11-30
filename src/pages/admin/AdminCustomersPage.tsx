import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Search, UserCheck, UserX } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Skeleton } from '@/src/components/common/Skeleton';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { adminService } from '@/src/services/admin.service';
import type { AdminCustomerDetailData, AdminCustomerSummary } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';

function formatStatusLabel(raw: string): string {
  return raw
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const AdminCustomersPage: React.FC = () => {
  const { showToast } = useToast();

  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<AdminCustomerDetailData | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await adminService.getCustomers(search);
    if (res.error) {
      setError(res.error);
    } else {
      setCustomers(res.data ?? []);
    }
    setLoading(false);
  }, [search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCustomers();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadCustomers]);

  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      if (statusFilter === 'active' && !c.is_active) return false;
      if (statusFilter === 'inactive' && c.is_active) return false;
      return true;
    });
  }, [customers, statusFilter]);

  const metrics = useMemo(() => {
    const active = customers.filter((c) => c.is_active).length;
    const deactivated = customers.length - active;
    const buyers = customers.filter((c) => c.order_count > 0).length;
    return { total: customers.length, active, deactivated, buyers };
  }, [customers]);

  const openCustomerDetail = async (customerId: string) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    const res = await adminService.getCustomerDetail(customerId);
    setDetailLoading(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Unable to load customer',
        message: res.error ?? 'Customer profile not found.',
        variant: 'error',
      });
      setDetailOpen(false);
      return;
    }

    setDetail(res.data);
  };

  const handleToggleActive = async (customerId: string, nextActive: boolean) => {
    setToggling(true);
    const res = await adminService.toggleCustomerActive(customerId, nextActive);
    setToggling(false);

    if (res.error) {
      showToast({
        title: 'Action failed',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    showToast({
      title: nextActive ? 'Customer account activated' : 'Customer account deactivated',
      variant: 'success',
    });

    setCustomers((prev) =>
      prev.map((c) => (c.id === customerId ? { ...c, is_active: nextActive } : c))
    );
    if (detail && detail.profile.id === customerId) {
      setDetail({
        ...detail,
        profile: { ...detail.profile, is_active: nextActive },
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-6 space-y-1">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Customer Management
        </h1>
        <p className="text-sm text-slate-600">
          Search registered shoppers, inspect saved delivery addresses and order histories, and manage account status.
        </p>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Registered Customers</p>
          <p className="font-mono-tabular text-xl font-bold text-slate-900">{metrics.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Accounts</p>
          <p className="font-mono-tabular text-xl font-bold text-emerald-700">{metrics.active}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Deactivated Accounts</p>
          <p className="font-mono-tabular text-xl font-bold text-slate-700">
            {metrics.deactivated}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Customers with Orders</p>
          <p className="font-mono-tabular text-xl font-bold text-teal-700">{metrics.buyers}</p>
        </div>
      </div>

      {/* Search & Status Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:max-w-sm">
          <Input
            placeholder="Search customers by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 self-start">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'inactive', label: 'Deactivated' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load customers"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadCustomers()}>
              Retry
            </Button>
          }
        />
      ) : filteredCustomers.length === 0 ? (
        <EmptyState
          title="No customers found"
          description="Registered customers will appear here once accounts are created."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Total Spent</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3">
                      <p className="font-medium text-slate-900">{customer.full_name}</p>
                      <p className="text-xs text-slate-500">{customer.email}</p>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                      {customer.phone || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-slate-800">
                      {customer.order_count}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {formatNaira(customer.total_spent)}
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      <span
                        className={cn(
                          'font-semibold',
                          customer.is_active ? 'text-emerald-700' : 'text-red-700'
                        )}
                      >
                        {customer.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                      {new Date(customer.created_at).toLocaleDateString('en-NG', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="w-3.5 h-3.5" />}
                        onClick={() => void openCustomerDetail(customer.id)}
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

      {/* Customer Detail Modal */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? detail.profile.full_name : 'Customer Account'}
        description={detail ? detail.profile.email : undefined}
        size="lg"
      >
        {detailLoading || !detail ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-36 w-full rounded-lg" />
          </div>
        ) : (
          <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1 text-sm">
            {/* Profile & Account Status Control */}
            <div className="rounded-lg border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{detail.profile.full_name}</p>
                <p className="text-xs text-slate-600">
                  {detail.profile.email} · {detail.profile.phone || 'No phone on file'}
                </p>
                <p className="text-xs text-slate-500">
                  Account status:{' '}
                  <span
                    className={cn(
                      'font-semibold',
                      detail.profile.is_active !== false ? 'text-emerald-700' : 'text-red-700'
                    )}
                  >
                    {detail.profile.is_active !== false ? 'Active' : 'Deactivated'}
                  </span>
                </p>
              </div>

              {detail.profile.is_active !== false ? (
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={toggling}
                  leftIcon={<UserX className="w-4 h-4" />}
                  onClick={() => void handleToggleActive(detail.profile.id, false)}
                >
                  Deactivate Account
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={toggling}
                  leftIcon={<UserCheck className="w-4 h-4" />}
                  onClick={() => void handleToggleActive(detail.profile.id, true)}
                >
                  Activate Account
                </Button>
              )}
            </div>

            {/* Saved Addresses */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Saved Delivery Addresses ({detail.addresses.length})
              </p>
              {detail.addresses.length === 0 ? (
                <p className="text-xs text-slate-500">No saved delivery addresses yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detail.addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">{addr.full_name}</span>
                        {addr.is_default && (
                          <span className="font-semibold text-teal-700">Default</span>
                        )}
                      </div>
                      <p className="text-slate-600">{addr.address_line}</p>
                      <p className="text-slate-600">
                        {addr.city}, {addr.state}
                      </p>
                      <p className="font-mono-tabular text-slate-500">{addr.phone}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Customer Order History */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Order History ({detail.orders.length})
              </p>
              {detail.orders.length === 0 ? (
                <p className="text-xs text-slate-500">This customer has not placed any orders yet.</p>
              ) : (
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Order Ref</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.orders.map((order) => (
                        <tr key={order.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-2.5 font-mono-tabular font-semibold">
                            <Link
                              to={`${ROUTES.ADMIN_ORDERS}?search=${encodeURIComponent(
                                order.order_number
                              )}`}
                              onClick={() => setDetailOpen(false)}
                              className="text-teal-700 hover:underline"
                            >
                              {order.order_number}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {formatStatusLabel(order.order_status)}
                          </td>
                          <td className="px-3 py-2.5 font-mono-tabular text-slate-500">
                            {new Date(order.created_at).toLocaleDateString('en-NG')}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                            {formatNaira(order.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
