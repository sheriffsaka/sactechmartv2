import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  ExternalLink,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Logo } from '@/src/components/common/Logo';
import { Modal } from '@/src/components/common/Modal';
import { Select } from '@/src/components/common/Select';
import { Skeleton } from '@/src/components/common/Skeleton';
import { Textarea } from '@/src/components/common/Textarea';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { useToast } from '@/src/hooks/useToast';
import { ROUTES } from '@/src/lib/config';
import { adminService, isValidImagePathOrUrl } from '@/src/services/admin.service';
import { DEFAULT_STORE_SETTINGS } from '@/src/services/database.service';
import type { Coupon, DiscountType, StoreSettingsBundle } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';
import { NIGERIAN_STATE_OPTIONS } from '@/src/utils/nigerianStates';

type SettingsTab = 'promotions' | 'merchandising' | 'delivery' | 'operations';

const SETTINGS_TABS: Array<{ key: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'promotions', label: 'Promotions & Coupons', icon: Tag },
  { key: 'merchandising', label: 'Banners & Merchandising', icon: Megaphone },
  { key: 'delivery', label: 'Delivery & Tax', icon: Truck },
  { key: 'operations', label: 'Payments, Reviews & Branding', icon: CreditCard },
];

interface CouponFormState {
  id: string | null;
  code: string;
  discountType: DiscountType;
  discountValue: string;
  minimumOrderAmount: string;
  usageLimit: string;
  startDate: string;
  expiryDate: string;
  isActive: boolean;
}

const EMPTY_COUPON_FORM: CouponFormState = {
  id: null,
  code: '',
  discountType: 'percentage',
  discountValue: '',
  minimumOrderAmount: '0',
  usageLimit: '',
  startDate: '',
  expiryDate: '',
  isActive: true,
};

function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const tzOffsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
}

function getCouponLifecycleStatus(coupon: Coupon): { label: string; className: string } {
  const now = Date.now();
  if (!coupon.is_active) {
    return { label: 'Paused', className: 'text-slate-500' };
  }
  if (coupon.start_date && new Date(coupon.start_date).getTime() > now) {
    return { label: 'Scheduled', className: 'text-amber-700' };
  }
  if (coupon.expiry_date && new Date(coupon.expiry_date).getTime() < now) {
    return { label: 'Expired', className: 'text-red-700' };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { label: 'Limit Reached', className: 'text-red-700' };
  }
  return { label: 'Active', className: 'text-emerald-700' };
}

function isSafeDestinationUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const AdminSettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const { refreshStoreConfig } = useStoreConfig();

  const [activeTab, setActiveTab] = useState<SettingsTab>('promotions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Loaded State
  const [settings, setSettings] = useState<StoreSettingsBundle>(DEFAULT_STORE_SETTINGS);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponSearch, setCouponSearch] = useState('');

  // Coupon Modal State
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponForm, setCouponForm] = useState<CouponFormState>(EMPTY_COUPON_FORM);
  const [couponFormError, setCouponFormError] = useState<string | null>(null);
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [deleteCouponTarget, setDeleteCouponTarget] = useState<Coupon | null>(null);
  const [deletingCoupon, setDeletingCoupon] = useState(false);
  const [togglingCouponId, setTogglingCouponId] = useState<string | null>(null);

  // Delivery Override Add Row State
  const [newOverrideState, setNewOverrideState] = useState<string>('Lagos');
  const [newOverrideFee, setNewOverrideFee] = useState<string>('');

  // Tax Rate % input string
  const [taxRatePercentInput, setTaxRatePercentInput] = useState<string>('0');

  // Upload & Save busy states
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingSection, setSavingSection] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [bundleRes, couponsRes] = await Promise.all([
      adminService.getSettingsBundle(),
      adminService.getCoupons(),
    ]);

    if (bundleRes.error) {
      setError(bundleRes.error);
      setLoading(false);
      return;
    }

    const loadedSettings = bundleRes.data ?? DEFAULT_STORE_SETTINGS;
    setSettings(loadedSettings);
    setTaxRatePercentInput(String(Number((loadedSettings.tax_config.rate * 100).toFixed(2))));

    if (couponsRes.error) {
      showToast({
        title: 'Coupons load notice',
        message: couponsRes.error,
        variant: 'warning',
      });
    }
    setCoupons(couponsRes.data ?? []);
    setLoading(false);
  }, [showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredCoupons = useMemo(() => {
    const q = couponSearch.trim().toLowerCase();
    if (!q) return coupons;
    return coupons.filter((c) => c.code.toLowerCase().includes(q));
  }, [coupons, couponSearch]);

  const saveSettingSection = async <K extends keyof StoreSettingsBundle>(
    key: K,
    value: StoreSettingsBundle[K],
    successTitle: string
  ) => {
    setSavingSection(key);
    const res = await adminService.upsertStoreSetting(key, value);
    setSavingSection(null);

    if (res.error) {
      showToast({
        title: 'Unable to save settings',
        message: res.error,
        variant: 'error',
      });
      return false;
    }

    await refreshStoreConfig();
    showToast({ title: successTitle, variant: 'success' });
    return true;
  };

  // Coupon handlers
  const openCreateCoupon = () => {
    setCouponForm(EMPTY_COUPON_FORM);
    setCouponFormError(null);
    setCouponModalOpen(true);
  };

  const openEditCoupon = (coupon: Coupon) => {
    setCouponForm({
      id: coupon.id,
      code: coupon.code,
      discountType: coupon.discount_type,
      discountValue: String(coupon.discount_value),
      minimumOrderAmount: String(coupon.minimum_order_amount),
      usageLimit: coupon.usage_limit !== null ? String(coupon.usage_limit) : '',
      startDate: toDateTimeLocalValue(coupon.start_date),
      expiryDate: toDateTimeLocalValue(coupon.expiry_date),
      isActive: coupon.is_active,
    });
    setCouponFormError(null);
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponFormError(null);

    const cleanCode = couponForm.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(cleanCode)) {
      setCouponFormError('Coupon code must be 3-32 characters (letters, numbers, _ or -).');
      return;
    }

    const numericValue = Number(couponForm.discountValue);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      setCouponFormError('Enter a discount value greater than 0.');
      return;
    }
    if (couponForm.discountType === 'percentage' && numericValue > 100) {
      setCouponFormError('Percentage discounts cannot exceed 100%.');
      return;
    }

    const minOrder = Number(couponForm.minimumOrderAmount || '0');
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      setCouponFormError('Minimum order amount must be 0 or greater.');
      return;
    }

    const parsedLimit = couponForm.usageLimit.trim()
      ? Math.floor(Number(couponForm.usageLimit))
      : null;
    if (parsedLimit !== null && (!Number.isFinite(parsedLimit) || parsedLimit <= 0)) {
      setCouponFormError('Usage limit must be empty (unlimited) or a positive whole number.');
      return;
    }

    const startIso = couponForm.startDate ? new Date(couponForm.startDate).toISOString() : null;
    const expiryIso = couponForm.expiryDate ? new Date(couponForm.expiryDate).toISOString() : null;
    if (startIso && expiryIso && new Date(expiryIso).getTime() <= new Date(startIso).getTime()) {
      setCouponFormError('Expiry date must be later than the start date.');
      return;
    }

    setSavingCoupon(true);
    const res = await adminService.saveCoupon({
      id: couponForm.id,
      code: cleanCode,
      discount_type: couponForm.discountType,
      discount_value: numericValue,
      minimum_order_amount: minOrder,
      usage_limit: parsedLimit,
      start_date: startIso,
      expiry_date: expiryIso,
      is_active: couponForm.isActive,
    });
    setSavingCoupon(false);

    if (res.error || !res.data) {
      setCouponFormError(res.error ?? 'Unable to save coupon.');
      return;
    }

    const savedCoupon = res.data;
    setCoupons((prev) => {
      const exists = prev.some((c) => c.id === savedCoupon.id);
      if (exists) {
        return prev.map((c) => (c.id === savedCoupon.id ? savedCoupon : c));
      }
      return [savedCoupon, ...prev];
    });
    setCouponModalOpen(false);
    showToast({
      title: couponForm.id ? 'Coupon updated' : 'Coupon created',
      message: `${savedCoupon.code} is ready for checkout validation.`,
      variant: 'success',
    });
  };

  const handleToggleCouponActive = async (coupon: Coupon) => {
    setTogglingCouponId(coupon.id);
    const res = await adminService.saveCoupon({
      id: coupon.id,
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      minimum_order_amount: coupon.minimum_order_amount,
      usage_limit: coupon.usage_limit,
      start_date: coupon.start_date,
      expiry_date: coupon.expiry_date,
      is_active: !coupon.is_active,
    });
    setTogglingCouponId(null);

    if (res.error || !res.data) {
      showToast({
        title: 'Unable to update coupon',
        message: res.error ?? 'Action failed.',
        variant: 'error',
      });
      return;
    }

    setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? res.data! : c)));
    showToast({
      title: res.data.is_active ? 'Coupon activated' : 'Coupon paused',
      variant: 'success',
    });
  };

  const handleConfirmDeleteCoupon = async () => {
    if (!deleteCouponTarget) return;
    setDeletingCoupon(true);
    const res = await adminService.deleteCoupon(deleteCouponTarget.id);
    setDeletingCoupon(false);

    if (res.error) {
      showToast({
        title: 'Unable to delete coupon',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    setCoupons((prev) => prev.filter((c) => c.id !== deleteCouponTarget.id));
    setDeleteCouponTarget(null);
    showToast({ title: 'Coupon deleted', variant: 'success' });
  };

  // Image Uploads (`store-assets`)
  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingHero(true);
    const res = await adminService.uploadImage('store-assets', file, 'hero');
    setUploadingHero(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Hero upload failed',
        message: res.error ?? 'Unable to upload banner image.',
        variant: 'error',
      });
      return;
    }

    setSettings((prev) => ({
      ...prev,
      hero_banner: { ...prev.hero_banner, imageUrl: res.data },
    }));
    showToast({ title: 'Banner image uploaded', variant: 'success' });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingLogo(true);
    const res = await adminService.uploadImage('store-assets', file, 'branding');
    setUploadingLogo(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Logo upload failed',
        message: res.error ?? 'Unable to upload brand logo.',
        variant: 'error',
      });
      return;
    }

    setSettings((prev) => ({
      ...prev,
      store_branding: { ...prev.store_branding, logo_url: res.data! },
    }));
    showToast({ title: 'Logo image uploaded', variant: 'success' });
  };

  // Delivery Override Handlers
  const handleAddStateOverride = () => {
    const fee = Number(newOverrideFee);
    if (!newOverrideState || !Number.isFinite(fee) || fee < 0) {
      showToast({
        title: 'Invalid state delivery fee',
        message: 'Enter a valid NGN amount (0 or higher).',
        variant: 'warning',
      });
      return;
    }

    setSettings((prev) => ({
      ...prev,
      delivery_config: {
        ...prev.delivery_config,
        state_fees: {
          ...prev.delivery_config.state_fees,
          [newOverrideState]: Math.round(fee),
        },
      },
    }));
    setNewOverrideFee('');
  };

  const handleRemoveStateOverride = (stateName: string) => {
    setSettings((prev) => {
      const nextFees = { ...prev.delivery_config.state_fees };
      delete nextFees[stateName];
      return {
        ...prev,
        delivery_config: {
          ...prev.delivery_config,
          state_fees: nextFees,
        },
      };
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<Settings className="w-5 h-5" />}
        title="Unable to load store settings"
        description={error}
        action={
          <Button variant="primary" onClick={() => void loadAll()}>
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Promotions & Store Settings
          </h1>
          <p className="text-sm text-slate-600">
            Configure discount coupons, homepage banners, delivery fees, tax rules, payment toggles, and store branding.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadAll()}
          leftIcon={<RefreshCw className="w-4 h-4" />}
          className="shrink-0"
        >
          Reload Config
        </Button>
      </div>

      {/* Navigation Tabs */}
      <div
        className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5"
        role="tablist"
        aria-label="Store configuration sections"
      >
        {SETTINGS_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
                isActive
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              <Icon className={cn('w-4 h-4', isActive ? 'text-teal-600' : 'text-slate-400')} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROMOTIONS & COUPONS */}
      {activeTab === 'promotions' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="w-full sm:max-w-sm">
              <Input
                placeholder="Search coupon codes..."
                value={couponSearch}
                onChange={(e) => setCouponSearch(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
              />
            </div>

            <Button
              variant="primary"
              size="md"
              onClick={openCreateCoupon}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              New Coupon
            </Button>
          </div>

          {filteredCoupons.length === 0 ? (
            <EmptyState
              icon={<Tag className="w-5 h-5" />}
              title="No promotional coupons found"
              description="Create percentage or fixed Naira discount codes validated server-side at checkout."
              action={
                <Button variant="primary" onClick={openCreateCoupon}>
                  Create First Coupon
                </Button>
              }
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Code</th>
                      <th className="px-4 py-3">Discount</th>
                      <th className="px-4 py-3">Min. Order</th>
                      <th className="px-4 py-3">Usage</th>
                      <th className="px-4 py-3">Schedule</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCoupons.map((coupon) => {
                      const status = getCouponLifecycleStatus(coupon);
                      return (
                        <tr key={coupon.id} className="hover:bg-slate-50/60">
                          <td className="px-6 py-3.5 font-mono-tabular font-bold text-slate-900">
                            {coupon.code}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular text-slate-800">
                            {coupon.discount_type === 'percentage'
                              ? `${coupon.discount_value}%`
                              : formatNaira(coupon.discount_value)}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular text-xs text-slate-600">
                            {coupon.minimum_order_amount > 0
                              ? formatNaira(coupon.minimum_order_amount)
                              : 'None'}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular text-xs text-slate-700">
                            {coupon.used_count} / {coupon.usage_limit ?? '∞'}
                          </td>
                          <td className="px-4 py-3.5 font-mono-tabular text-xs text-slate-500">
                            {coupon.expiry_date
                              ? `Ends ${new Date(coupon.expiry_date).toLocaleDateString('en-NG')}`
                              : 'No expiry'}
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <span className={cn('font-semibold', status.className)}>
                              {status.label}
                            </span>
                          </td>
                          <td className="px-6 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="ghost"
                                size="sm"
                                isLoading={togglingCouponId === coupon.id}
                                onClick={() => void handleToggleCouponActive(coupon)}
                              >
                                {coupon.is_active ? 'Pause' : 'Activate'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditCoupon(coupon)}
                                leftIcon={<Pencil className="w-3.5 h-3.5" />}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteCouponTarget(coupon)}
                                className="text-red-700 hover:bg-red-50 hover:text-red-800"
                                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: BANNERS & MERCHANDISING */}
      {activeTab === 'merchandising' && (
        <div className="space-y-6">
          {/* Top Announcement Bar */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const promo = settings.promo_announcement;
              if (promo.enabled && !promo.text.trim()) {
                showToast({
                  title: 'Announcement text required',
                  message: 'Enter announcement text or disable the banner.',
                  variant: 'warning',
                });
                return;
              }
              if (promo.cta_to.trim() && !isSafeDestinationUrl(promo.cta_to)) {
                showToast({
                  title: 'Invalid CTA destination',
                  message: 'Use a relative path (/shop) or https:// URL.',
                  variant: 'warning',
                });
                return;
              }
              await saveSettingSection(
                'promo_announcement',
                {
                  ...promo,
                  text: promo.text.trim(),
                  coupon_code: promo.coupon_code.trim().toUpperCase(),
                  cta_label: promo.cta_label.trim(),
                  cta_to: promo.cta_to.trim() || ROUTES.SHOP,
                },
                'Promotional announcement saved'
              );
            }}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Top Promotional Announcement Bar
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Displays a slim, dismissible banner at the top of the storefront with an optional promo code.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.promo_announcement.enabled}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      promo_announcement: { ...prev.promo_announcement, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>Enable announcement bar</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Announcement message"
                  placeholder="Free delivery in Lagos on orders above ₦150,000"
                  value={settings.promo_announcement.text}
                  maxLength={180}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      promo_announcement: { ...prev.promo_announcement, text: e.target.value },
                    }))
                  }
                />
              </div>

              <Input
                label="Highlighted coupon code (optional)"
                placeholder="WELCOME10"
                value={settings.promo_announcement.coupon_code}
                maxLength={32}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    promo_announcement: {
                      ...prev.promo_announcement,
                      coupon_code: e.target.value.toUpperCase(),
                    },
                  }))
                }
              />

              <Input
                label="Call-to-action link label"
                placeholder="Shop Offers"
                value={settings.promo_announcement.cta_label}
                maxLength={40}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    promo_announcement: { ...prev.promo_announcement, cta_label: e.target.value },
                  }))
                }
              />

              <div className="sm:col-span-2">
                <Input
                  label="Destination route or URL"
                  placeholder="/shop"
                  value={settings.promo_announcement.cta_to}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      promo_announcement: { ...prev.promo_announcement, cta_to: e.target.value },
                    }))
                  }
                />
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button
                type="submit"
                variant="primary"
                isLoading={savingSection === 'promo_announcement'}
              >
                Save Announcement Bar
              </Button>
            </div>
          </form>

          {/* Homepage Hero Banner */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const hero = settings.hero_banner;
              if (!hero.headline.trim()) {
                showToast({ title: 'Hero headline is required', variant: 'warning' });
                return;
              }
              if (hero.ctaTo.trim() && !isSafeDestinationUrl(hero.ctaTo)) {
                showToast({
                  title: 'Invalid CTA destination',
                  message: 'Use a relative path (/shop) or https:// URL.',
                  variant: 'warning',
                });
                return;
              }
              if (hero.imageUrl && !isValidImagePathOrUrl(hero.imageUrl)) {
                showToast({
                  title: 'Invalid hero image URL',
                  message: 'Enter a valid https:// URL or relative /images/... path.',
                  variant: 'warning',
                });
                return;
              }

              await saveSettingSection(
                'hero_banner',
                {
                  eyebrow: hero.eyebrow.trim() || DEFAULT_STORE_SETTINGS.hero_banner.eyebrow,
                  headline: hero.headline.trim(),
                  subheadline: hero.subheadline.trim(),
                  ctaLabel: hero.ctaLabel.trim() || 'Browse Catalogue',
                  ctaTo: hero.ctaTo.trim() || ROUTES.SHOP,
                  imageUrl: hero.imageUrl?.trim() || null,
                },
                'Homepage hero banner saved'
              );
            }}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Homepage Hero Banner
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Controls the primary hero copy, CTA link, and showcase banner image on the storefront homepage.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Eyebrow text"
                value={settings.hero_banner.eyebrow}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    hero_banner: { ...prev.hero_banner, eyebrow: e.target.value },
                  }))
                }
              />
              <Input
                label="CTA Button Label"
                value={settings.hero_banner.ctaLabel}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    hero_banner: { ...prev.hero_banner, ctaLabel: e.target.value },
                  }))
                }
              />
              <div className="sm:col-span-2">
                <Input
                  label="Main Headline"
                  value={settings.hero_banner.headline}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      hero_banner: { ...prev.hero_banner, headline: e.target.value },
                    }))
                  }
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <Textarea
                  label="Subheadline"
                  rows={2}
                  value={settings.hero_banner.subheadline}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      hero_banner: { ...prev.hero_banner, subheadline: e.target.value },
                    }))
                  }
                />
              </div>
              <Input
                label="CTA Destination Route"
                placeholder="/shop"
                value={settings.hero_banner.ctaTo}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    hero_banner: { ...prev.hero_banner, ctaTo: e.target.value },
                  }))
                }
              />
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-800">Hero Feature Image (optional)</span>
                <div className="flex items-center gap-2">
                  {settings.hero_banner.imageUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          hero_banner: { ...prev.hero_banner, imageUrl: null },
                        }))
                      }
                    >
                      Clear Image
                    </Button>
                  )}
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingHero ? 'Uploading...' : 'Upload Banner Image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleHeroUpload}
                      disabled={uploadingHero}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
              <Input
                placeholder="https://... or leave empty for default storefront trust card"
                value={settings.hero_banner.imageUrl ?? ''}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    hero_banner: { ...prev.hero_banner, imageUrl: e.target.value || null },
                  }))
                }
              />
              {settings.hero_banner.imageUrl && isValidImagePathOrUrl(settings.hero_banner.imageUrl) && (
                <ProductImageFrame
                  src={settings.hero_banner.imageUrl}
                  alt="Hero banner preview"
                  aspectClassName="h-36 w-64 rounded-lg"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <Link
                to={ROUTES.ADMIN_PRODUCTS}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                <span>Manage featured products on homepage</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
              <Button
                type="submit"
                variant="primary"
                isLoading={savingSection === 'hero_banner'}
              >
                Save Hero Banner
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: DELIVERY & TAX */}
      {activeTab === 'delivery' && (
        <div className="space-y-6">
          {/* Delivery Fees */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const defaultFee = Number(settings.delivery_config.default_fee);
              const threshold = Number(settings.delivery_config.free_delivery_threshold);
              if (!Number.isFinite(defaultFee) || defaultFee < 0 || !Number.isFinite(threshold) || threshold < 0) {
                showToast({
                  title: 'Invalid delivery amounts',
                  message: 'Delivery fees and thresholds must be 0 or higher.',
                  variant: 'warning',
                });
                return;
              }
              await saveSettingSection(
                'delivery_config',
                {
                  default_fee: Math.round(defaultFee),
                  free_delivery_threshold: Math.round(threshold),
                  state_fees: settings.delivery_config.state_fees,
                },
                'Delivery fee rules saved'
              );
            }}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Delivery Pricing & State Overrides (NGN)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Applied automatically in PostgreSQL when customers calculate quotes or place orders.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Default Delivery Fee (₦)"
                type="number"
                min={0}
                value={String(settings.delivery_config.default_fee)}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    delivery_config: {
                      ...prev.delivery_config,
                      default_fee: Number(e.target.value) || 0,
                    },
                  }))
                }
              />
              <Input
                label="Free Delivery Threshold (₦)"
                type="number"
                min={0}
                helperText="Set to 0 to disable automatic free delivery threshold."
                value={String(settings.delivery_config.free_delivery_threshold)}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    delivery_config: {
                      ...prev.delivery_config,
                      free_delivery_threshold: Number(e.target.value) || 0,
                    },
                  }))
                }
              />
            </div>

            {/* State Fees Overrides */}
            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                State-Specific Delivery Fees
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                <div className="sm:w-64">
                  <Select
                    label="Nigerian State"
                    options={NIGERIAN_STATE_OPTIONS}
                    value={newOverrideState}
                    onChange={(e) => setNewOverrideState(e.target.value)}
                  />
                </div>
                <div className="sm:w-44">
                  <Input
                    label="Fee (₦)"
                    type="number"
                    min={0}
                    placeholder="2500"
                    value={newOverrideFee}
                    onChange={(e) => setNewOverrideFee(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={handleAddStateOverride}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Set State Fee
                </Button>
              </div>

              {Object.keys(settings.delivery_config.state_fees).length > 0 && (
                <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {Object.entries(settings.delivery_config.state_fees)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([stateName, fee]) => (
                      <div
                        key={stateName}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm"
                      >
                        <span className="font-medium text-slate-900">{stateName}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-tabular font-semibold text-slate-800">
                            {formatNaira(fee)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveStateOverride(stateName)}
                            className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button
                type="submit"
                variant="primary"
                isLoading={savingSection === 'delivery_config'}
              >
                Save Delivery Rules
              </Button>
            </div>
          </form>

          {/* Tax & Reservation Expiry */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const pct = Number(taxRatePercentInput);
                if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
                  showToast({
                    title: 'Invalid tax percentage',
                    message: 'Enter a percentage between 0 and 100.',
                    variant: 'warning',
                  });
                  return;
                }
                const nextTax = {
                  enabled: settings.tax_config.enabled,
                  label: settings.tax_config.label.trim() || 'VAT',
                  rate: Number((pct / 100).toFixed(4)),
                };
                setSettings((prev) => ({ ...prev, tax_config: nextTax }));
                await saveSettingSection('tax_config', nextTax, 'Tax configuration saved');
              }}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="border-b border-slate-100 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Tax Settings
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure whether VAT or sales tax is added to checkout subtotals.
                </p>
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.tax_config.enabled}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      tax_config: { ...prev.tax_config, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>Enable checkout tax calculation</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Tax Label"
                  placeholder="VAT"
                  value={settings.tax_config.label}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      tax_config: { ...prev.tax_config, label: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Tax Rate (%)"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={taxRatePercentInput}
                  onChange={(e) => setTaxRatePercentInput(e.target.value)}
                />
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Button type="submit" variant="primary" isLoading={savingSection === 'tax_config'}>
                  Save Tax Settings
                </Button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const mins = Math.round(Number(settings.reservation_config.expiry_minutes));
                if (!Number.isFinite(mins) || mins < 5 || mins > 1440) {
                  showToast({
                    title: 'Invalid reservation window',
                    message: 'Enter a duration between 5 and 1440 minutes.',
                    variant: 'warning',
                  });
                  return;
                }
                await saveSettingSection(
                  'reservation_config',
                  { expiry_minutes: mins },
                  'Stock reservation policy saved'
                );
              }}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Inventory Reservation Window
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Duration stock stays held while a customer completes a Paystack payment.
                  </p>
                </div>

                <Input
                  label="Reservation Expiry (minutes)"
                  type="number"
                  min={5}
                  max={1440}
                  value={String(settings.reservation_config.expiry_minutes)}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      reservation_config: {
                        expiry_minutes: Number(e.target.value) || 15,
                      },
                    }))
                  }
                  helperText="Recommended: 15 to 30 minutes."
                />
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={savingSection === 'reservation_config'}
                >
                  Save Reservation Policy
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENTS, REVIEWS & BRANDING */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Payment Methods */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await saveSettingSection(
                  'payment_methods',
                  settings.payment_methods,
                  'Payment method settings saved'
                );
              }}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Checkout Payment Methods
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Toggle available payment options on customer checkout.
                  </p>
                </div>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.payment_methods.paystack}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        payment_methods: { ...prev.payment_methods, paystack: e.target.checked },
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">Paystack Online Checkout</p>
                    <p className="text-xs text-slate-500">
                      Card, bank transfer, and USSD verified via Paystack webhooks and APIs.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.payment_methods.pay_on_delivery}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        payment_methods: {
                          ...prev.payment_methods,
                          pay_on_delivery: e.target.checked,
                        },
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">Pay on Delivery</p>
                    <p className="text-xs text-slate-500">
                      Accept cash or mobile POS payment when orders arrive.
                    </p>
                  </div>
                </label>

                {!settings.payment_methods.paystack && !settings.payment_methods.pay_on_delivery && (
                  <p className="text-xs font-medium text-red-700" role="alert">
                    Warning: Disabling both methods prevents customers from placing new orders.
                  </p>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={savingSection === 'payment_methods'}
                >
                  Save Payment Settings
                </Button>
              </div>
            </form>

            {/* Review Moderation Policy */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await saveSettingSection(
                  'review_policy',
                  settings.review_policy,
                  'Review moderation policy saved'
                );
              }}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 border-b border-slate-100 pb-3">
                  <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Review Moderation Policy
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Control whether verified-purchase reviews publish immediately or await admin review.
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.review_policy.auto_approve}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        review_policy: { auto_approve: e.target.checked },
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Auto-approve verified customer reviews
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Only customers with paid or delivered orders can submit reviews. Keep unchecked to approve each review manually under Reviews.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={savingSection === 'review_policy'}
                >
                  Save Review Policy
                </Button>
              </div>
            </form>
          </div>

          {/* Store Branding & Support Info */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const branding = settings.store_branding;
              if (!branding.store_name.trim()) {
                showToast({ title: 'Store name is required', variant: 'warning' });
                return;
              }
              if (branding.logo_url.trim() && !isValidImagePathOrUrl(branding.logo_url)) {
                showToast({
                  title: 'Invalid logo URL',
                  message: 'Enter a valid https:// URL or relative /assets/... path.',
                  variant: 'warning',
                });
                return;
              }
              await saveSettingSection(
                'store_branding',
                {
                  store_name: branding.store_name.trim(),
                  tagline: branding.tagline.trim(),
                  support_email: branding.support_email.trim(),
                  support_phone: branding.support_phone.trim(),
                  logo_url: branding.logo_url.trim(),
                },
                'Store branding saved'
              );
            }}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
          >
            <div className="border-b border-slate-100 pb-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Store Branding & Support Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize header/footer logo branding, store tagline, and customer support contact info.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Store Name"
                value={settings.store_branding.store_name}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    store_branding: { ...prev.store_branding, store_name: e.target.value },
                  }))
                }
                required
              />
              <Input
                label="Store Tagline"
                value={settings.store_branding.tagline}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    store_branding: { ...prev.store_branding, tagline: e.target.value },
                  }))
                }
              />
              <Input
                label="Support Email"
                type="email"
                value={settings.store_branding.support_email}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    store_branding: { ...prev.store_branding, support_email: e.target.value },
                  }))
                }
              />
              <Input
                label="Support Phone"
                type="tel"
                value={settings.store_branding.support_phone}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    store_branding: { ...prev.store_branding, support_phone: e.target.value },
                  }))
                }
              />
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-800">Custom Brand Logo</span>
                <div className="flex items-center gap-2">
                  {settings.store_branding.logo_url && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          store_branding: { ...prev.store_branding, logo_url: '' },
                        }))
                      }
                    >
                      Reset to Default SactechMart Logo
                    </Button>
                  )}
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo PNG'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      disabled={uploadingLogo}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <Input
                placeholder="Leave blank to use default transparent SactechMart logo"
                value={settings.store_branding.logo_url}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    store_branding: { ...prev.store_branding, logo_url: e.target.value },
                  }))
                }
              />

              <div className="inline-flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-xs font-medium text-slate-500">Live Preview:</span>
                <Logo to={ROUTES.HOME} logoUrl={settings.store_branding.logo_url || null} />
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button
                type="submit"
                variant="primary"
                isLoading={savingSection === 'store_branding'}
              >
                Save Store Branding
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Coupon Modal */}
      <Modal
        isOpen={couponModalOpen}
        onClose={() => setCouponModalOpen(false)}
        title={couponForm.id ? 'Edit Promotional Coupon' : 'Create Promotional Coupon'}
        description="Configure code rules, discount value, minimum order threshold, and validity schedule."
        size="md"
      >
        <form onSubmit={handleSaveCoupon} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Coupon Code"
              placeholder="WELCOME10"
              value={couponForm.code}
              maxLength={32}
              onChange={(e) =>
                setCouponForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
              }
              required
            />

            <Select
              label="Discount Type"
              options={[
                { label: 'Percentage (%)', value: 'percentage' },
                { label: 'Fixed Amount (₦)', value: 'fixed' },
              ]}
              value={couponForm.discountType}
              onChange={(e) =>
                setCouponForm((prev) => ({
                  ...prev,
                  discountType: e.target.value as DiscountType,
                }))
              }
            />

            <Input
              label={couponForm.discountType === 'percentage' ? 'Discount (%)' : 'Discount Amount (₦)'}
              type="number"
              min={0.01}
              max={couponForm.discountType === 'percentage' ? 100 : undefined}
              step="0.01"
              placeholder={couponForm.discountType === 'percentage' ? '10' : '5000'}
              value={couponForm.discountValue}
              onChange={(e) =>
                setCouponForm((prev) => ({ ...prev, discountValue: e.target.value }))
              }
              required
            />

            <Input
              label="Minimum Order (₦)"
              type="number"
              min={0}
              placeholder="0"
              value={couponForm.minimumOrderAmount}
              onChange={(e) =>
                setCouponForm((prev) => ({ ...prev, minimumOrderAmount: e.target.value }))
              }
            />

            <Input
              label="Usage Limit (optional)"
              type="number"
              min={1}
              placeholder="Unlimited"
              value={couponForm.usageLimit}
              onChange={(e) => setCouponForm((prev) => ({ ...prev, usageLimit: e.target.value }))}
            />

            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={couponForm.isActive}
                  onChange={(e) =>
                    setCouponForm((prev) => ({ ...prev, isActive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                />
                <span>Coupon is active</span>
              </label>
            </div>

            <Input
              label="Start Date (optional)"
              type="datetime-local"
              value={couponForm.startDate}
              onChange={(e) => setCouponForm((prev) => ({ ...prev, startDate: e.target.value }))}
            />

            <Input
              label="Expiry Date (optional)"
              type="datetime-local"
              value={couponForm.expiryDate}
              onChange={(e) => setCouponForm((prev) => ({ ...prev, expiryDate: e.target.value }))}
            />
          </div>

          {couponFormError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {couponFormError}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => setCouponModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingCoupon}>
              {couponForm.id ? 'Save Coupon' : 'Create Coupon'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Coupon Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteCouponTarget)}
        onClose={() => setDeleteCouponTarget(null)}
        title="Delete Coupon"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteCouponTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={deletingCoupon}
              onClick={() => void handleConfirmDeleteCoupon()}
            >
              Delete Coupon
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Delete coupon{' '}
          <span className="font-mono-tabular font-semibold text-slate-900">
            {deleteCouponTarget?.code}
          </span>
          ? Customers will no longer be able to apply this code at checkout.
        </p>
      </Modal>
    </div>
  );
};
