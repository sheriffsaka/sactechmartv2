import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownUp, History, Minus, Plus, Search } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Skeleton } from '@/src/components/common/Skeleton';
import { Textarea } from '@/src/components/common/Textarea';
import { useToast } from '@/src/hooks/useToast';
import { adminService } from '@/src/services/admin.service';
import type { AdminInventoryLogDetail, AdminProductRecord } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { validateRequired } from '@/src/utils/validation';

const PRESET_REASONS = [
  'Supplier restock received',
  'Physical stock count correction',
  'Damaged or defective units',
  'Returned customer item',
];

export const AdminInventoryPage: React.FC = () => {
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'levels' | 'logs'>('levels');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [search, setSearch] = useState('');

  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [logs, setLogs] = useState<AdminInventoryLogDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [adjustTarget, setAdjustTarget] = useState<AdminProductRecord | null>(null);
  const [direction, setDirection] = useState<'increase' | 'decrease'>('increase');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadInventoryData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [productsRes, logsRes] = await Promise.all([
      adminService.getAllProducts(),
      adminService.getInventoryLogs(120),
    ]);

    if (productsRes.error) {
      setError(productsRes.error);
    } else {
      setProducts(productsRes.data ?? []);
    }
    if (!logsRes.error) {
      setLogs(logsRes.data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadInventoryData();
  }, [loadInventoryData]);

  const stats = useMemo(() => {
    const outOfStock = products.filter((p) => p.stock_quantity <= 0).length;
    const lowStock = products.filter(
      (p) => p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold
    ).length;
    const totalUnits = products.reduce((sum, p) => sum + p.stock_quantity, 0);
    return {
      totalSkus: products.length,
      lowStock,
      outOfStock,
      totalUnits,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === 'out' && p.stock_quantity > 0) return false;
      if (
        stockFilter === 'low' &&
        (p.stock_quantity <= 0 || p.stock_quantity > p.low_stock_threshold)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.category?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, search, stockFilter]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.product_name.toLowerCase().includes(q) ||
        l.product_sku.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q) ||
        (l.adjusted_by_name ?? '').toLowerCase().includes(q)
    );
  }, [logs, search]);

  const openAdjustModal = (product: AdminProductRecord) => {
    setAdjustTarget(product);
    setDirection('increase');
    setQuantity('1');
    setReason('');
    setAdjustError(null);
  };

  const parsedQty = Math.floor(Number(quantity) || 0);
  const delta = direction === 'increase' ? parsedQty : -parsedQty;
  const projectedStock = adjustTarget ? adjustTarget.stock_quantity + delta : 0;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setAdjustError('Enter a positive whole-number adjustment quantity.');
      return;
    }

    if (projectedStock < 0) {
      setAdjustError(
        `Cannot deduct ${parsedQty} units when current stock is ${adjustTarget.stock_quantity}.`
      );
      return;
    }

    const reasonErr = validateRequired(reason, 'Adjustment reason');
    if (reasonErr) {
      setAdjustError(reasonErr);
      return;
    }

    setAdjustError(null);
    setSubmitting(true);
    const res = await adminService.adjustProductStock(adjustTarget.id, delta, reason);
    setSubmitting(false);

    if (res.error) {
      setAdjustError(res.error);
      showToast({ title: 'Adjustment failed', message: res.error, variant: 'error' });
      return;
    }

    showToast({
      title: 'Inventory updated',
      message: `${adjustTarget.name} stock updated to ${projectedStock} units.`,
      variant: 'success',
    });
    setAdjustTarget(null);
    await loadInventoryData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Inventory Management
          </h1>
          <p className="text-sm text-slate-600">
            Monitor stock thresholds, record auditable stock movements, and review inventory history.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('levels')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'levels'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <ArrowDownUp className="w-3.5 h-3.5" />
            <span>Stock Levels</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'logs'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <History className="w-3.5 h-3.5" />
            <span>Movement History ({logs.length})</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total SKUs</p>
          <p className="font-mono-tabular text-xl font-bold text-slate-900">{stats.totalSkus}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Units Available</p>
          <p className="font-mono-tabular text-xl font-bold text-slate-900">{stats.totalUnits}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Low-Stock SKUs</p>
          <p className="font-mono-tabular text-xl font-bold text-amber-700">{stats.lowStock}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Out-of-Stock SKUs</p>
          <p className="font-mono-tabular text-xl font-bold text-red-700">{stats.outOfStock}</p>
        </div>
      </div>

      {/* Search & Stock Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:max-w-sm">
          <Input
            placeholder={
              activeTab === 'levels'
                ? 'Search SKU or product name...'
                : 'Search logs by product, SKU, reason, or admin...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        {activeTab === 'levels' && (
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 self-start">
            {(
              [
                { id: 'all', label: 'All SKUs' },
                { id: 'low', label: 'Low Stock' },
                { id: 'out', label: 'Out of Stock' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStockFilter(opt.id)}
                className={cn(
                  'px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                  stockFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          title="Unable to load inventory"
          description={error}
          action={
            <Button variant="primary" onClick={() => void loadInventoryData()}>
              Retry
            </Button>
          }
        />
      ) : activeTab === 'levels' ? (
        filteredProducts.length === 0 ? (
          <EmptyState
            title="No matching stock records"
            description="No products matched the selected stock threshold or search query."
          />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Product</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3 text-right">Threshold</th>
                    <th className="px-4 py-3 text-right">Available Stock</th>
                    <th className="px-4 py-3">Condition</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.map((product) => {
                    const isOut = product.stock_quantity <= 0;
                    const isLow =
                      !isOut && product.stock_quantity <= product.low_stock_threshold;
                    return (
                      <tr key={product.id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3">
                          <p className="font-medium text-slate-900 truncate max-w-[260px]">
                            {product.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {product.category?.name ?? 'Uncategorized'}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-xs text-slate-600">
                          {product.sku}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-xs text-slate-600">
                          {product.low_stock_threshold}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900">
                          {product.stock_quantity}
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span
                            className={cn(
                              'font-semibold',
                              isOut
                                ? 'text-red-700'
                                : isLow
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            )}
                          >
                            {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'Healthy'}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right whitespace-nowrap">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openAdjustModal(product)}
                          >
                            Adjust Stock
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          title="No inventory movements recorded"
          description="Stock adjustments, order deductions, and cancellations appear here chronologically."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Date & Time</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Prev</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">New</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-6 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-3 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString('en-NG', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 truncate max-w-[200px]">
                        {log.product_name}
                      </p>
                      <p className="font-mono-tabular text-xs text-slate-500">
                        {log.product_sku}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-xs text-slate-600">
                      {log.previous_quantity}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-right font-mono-tabular text-xs font-semibold',
                        log.adjustment_quantity > 0 ? 'text-emerald-700' : 'text-red-700'
                      )}
                    >
                      {log.adjustment_quantity > 0
                        ? `+${log.adjustment_quantity}`
                        : log.adjustment_quantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-xs font-semibold text-slate-900">
                      {log.new_quantity}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                      {log.reason}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {log.adjusted_by_name}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      <Modal
        isOpen={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title="Adjust Product Stock"
        description={
          adjustTarget
            ? `${adjustTarget.name} (${adjustTarget.sku}) · Current stock: ${adjustTarget.stock_quantity}`
            : undefined
        }
        size="md"
      >
        <form onSubmit={handleAdjustSubmit} noValidate className="space-y-4">
          {adjustError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800" role="alert">
              {adjustError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDirection('increase')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                direction === 'increase'
                  ? 'border-teal-600 bg-teal-50 text-teal-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              <Plus className="w-4 h-4" />
              <span>Add Stock</span>
            </button>

            <button
              type="button"
              onClick={() => setDirection('decrease')}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer',
                direction === 'decrease'
                  ? 'border-red-600 bg-red-50 text-red-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              <Minus className="w-4 h-4" />
              <span>Reduce Stock</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <Input
              label="Quantity"
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs space-y-0.5">
              <span className="text-slate-500">Resulting Stock</span>
              <p
                className={cn(
                  'font-mono-tabular text-sm font-bold',
                  projectedStock < 0 ? 'text-red-700' : 'text-slate-900'
                )}
              >
                {adjustTarget?.stock_quantity ?? 0} → {projectedStock} units
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Textarea
              label="Reason for Adjustment"
              rows={3}
              placeholder="Specify why inventory is being adjusted..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={submitting}>
              Record Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
