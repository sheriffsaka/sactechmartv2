import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Edit3,
  Heart,
  Lock,
  LogOut,
  MapPin,
  Package,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Modal } from '@/src/components/common/Modal';
import { Select } from '@/src/components/common/Select';
import { Skeleton } from '@/src/components/common/Skeleton';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { useWishlist } from '@/src/hooks/useWishlist';
import { ROUTES } from '@/src/lib/config';
import { accountService, type AddressInputPayload } from '@/src/services/account.service';
import { authService } from '@/src/services/auth.service';
import type {
  AccountOverviewStats,
  Address,
  CustomerOrderSummary,
  Profile,
} from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { formatNaira } from '@/src/utils/currency';
import { NIGERIAN_STATE_OPTIONS } from '@/src/utils/nigerianStates';
import {
  isValidNigerianPhone,
  validatePasswordStrength,
  validateRequired,
} from '@/src/utils/validation';

type AccountTab = 'overview' | 'profile' | 'addresses';

const EMPTY_ADDRESS_FORM: AddressInputPayload = {
  full_name: '',
  phone: '',
  address_line: '',
  city: '',
  state: 'Lagos',
  postal_code: '',
  is_default: false,
};

function formatStatusLabel(raw: string): string {
  return raw
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const MyAccountPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading: authLoading, isConfigured, signOut, refreshSession } =
    useAuth();
  const { wishlistCount } = useWishlist();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<AccountTab>('overview');
  const [loadingData, setLoadingData] = useState(true);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<AccountOverviewStats>({
    totalOrders: 0,
    activeOrders: 0,
    completedOrders: 0,
    savedAddresses: 0,
    wishlistCount: 0,
  });
  const [recentOrders, setRecentOrders] = useState<CustomerOrderSummary[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);

  // Profile edit state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [profileErrors, setProfileErrors] = useState<{ fullName?: string | null; phone?: string | null }>({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{
    newPassword?: string | null;
    confirmPassword?: string | null;
  }>({});
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Address modal state
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressForm, setAddressForm] = useState<AddressInputPayload>(EMPTY_ADDRESS_FORM);
  const [addressErrors, setAddressErrors] = useState<
    Partial<Record<keyof AddressInputPayload, string | null>>
  >({});
  const [savingAddress, setSavingAddress] = useState(false);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const userId = user?.id ?? null;
  const userMetaName =
    typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
  const userMetaPhone =
    typeof user?.user_metadata?.phone === 'string' ? user.user_metadata.phone : '';

  const loadAccountData = useCallback(async () => {
    if (!userId) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const [profileRes, statsRes, ordersRes, addressesRes] = await Promise.all([
      accountService.getProfile(userId),
      accountService.getAccountOverviewStats(userId),
      accountService.getCustomerOrders(userId),
      accountService.getAddresses(userId),
    ]);

    const loadedProfile = profileRes.data;
    setProfile(loadedProfile);
    setFullName(loadedProfile?.full_name || userMetaName || '');
    setPhone(loadedProfile?.phone || userMetaPhone || '');

    if (statsRes.data) setStats(statsRes.data);
    setRecentOrders((ordersRes.data ?? []).slice(0, 3));
    setAddresses(addressesRes.data ?? []);
    setLoadingData(false);
  }, [userId, userMetaName, userMetaPhone]);

  useEffect(() => {
    if (!authLoading) {
      void loadAccountData();
    }
  }, [authLoading, loadAccountData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const nameErr = validateRequired(fullName, 'Full name');
    const phoneErr =
      phone.trim() && !isValidNigerianPhone(phone)
        ? 'Enter a valid Nigerian phone number (e.g. 0803 123 4567).'
        : null;

    if (nameErr || phoneErr) {
      setProfileErrors({ fullName: nameErr, phone: phoneErr });
      return;
    }

    setProfileErrors({});
    setSavingProfile(true);
    const res = await accountService.updateProfile(user.id, fullName, phone);
    setSavingProfile(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Update failed',
        message: res.error ?? 'Could not save your profile details.',
        variant: 'error',
      });
      return;
    }

    setProfile(res.data);
    await refreshSession();
    showToast({
      title: 'Profile updated',
      message: 'Your personal information has been saved.',
      variant: 'success',
    });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const passErr =
      validateRequired(newPassword, 'New password') || validatePasswordStrength(newPassword);
    const confirmErr =
      validateRequired(confirmPassword, 'Password confirmation') ||
      (newPassword !== confirmPassword ? 'Passwords do not match.' : null);

    if (passErr || confirmErr) {
      setPasswordErrors({ newPassword: passErr, confirmPassword: confirmErr });
      return;
    }

    setPasswordErrors({});
    setUpdatingPassword(true);
    const res = await authService.updatePassword(newPassword);
    setUpdatingPassword(false);

    if (res.error) {
      showToast({
        title: 'Password update failed',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    showToast({
      title: 'Password updated',
      message: 'Your account password has been updated.',
      variant: 'success',
    });
  };

  const openCreateAddressModal = () => {
    setEditingAddressId(null);
    setAddressForm({
      ...EMPTY_ADDRESS_FORM,
      full_name: fullName || profile?.full_name || '',
      phone: phone || profile?.phone || '',
      is_default: addresses.length === 0,
    });
    setAddressErrors({});
    setAddressModalOpen(true);
  };

  const openEditAddressModal = (address: Address) => {
    setEditingAddressId(address.id);
    setAddressForm({
      full_name: address.full_name,
      phone: address.phone,
      address_line: address.address_line,
      city: address.city,
      state: address.state,
      postal_code: address.postal_code ?? '',
      is_default: address.is_default,
    });
    setAddressErrors({});
    setAddressModalOpen(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const nextErrors: Partial<Record<keyof AddressInputPayload, string | null>> = {
      full_name: validateRequired(addressForm.full_name, 'Recipient full name'),
      phone:
        validateRequired(addressForm.phone, 'Phone number') ||
        (!isValidNigerianPhone(addressForm.phone)
          ? 'Enter a valid Nigerian phone number.'
          : null),
      address_line: validateRequired(addressForm.address_line, 'Street address'),
      city: validateRequired(addressForm.city, 'City'),
      state: validateRequired(addressForm.state, 'State'),
    };

    if (Object.values(nextErrors).some(Boolean)) {
      setAddressErrors(nextErrors);
      return;
    }

    setAddressErrors({});
    setSavingAddress(true);
    const res = editingAddressId
      ? await accountService.updateAddress(user.id, editingAddressId, addressForm)
      : await accountService.createAddress(user.id, addressForm);
    setSavingAddress(false);

    if (res.error) {
      showToast({
        title: 'Could not save address',
        message: res.error,
        variant: 'error',
      });
      return;
    }

    setAddressModalOpen(false);
    showToast({
      title: editingAddressId ? 'Address updated' : 'Address saved',
      message: 'Your delivery address book has been updated.',
      variant: 'success',
    });
    await loadAccountData();
  };

  const handleSetDefaultAddress = async (addressId: string) => {
    if (!user) return;
    const res = await accountService.setDefaultAddress(user.id, addressId);
    if (res.error) {
      showToast({ title: 'Action failed', message: res.error, variant: 'error' });
      return;
    }
    showToast({
      title: 'Default address updated',
      message: 'Checkout will pre-fill this address automatically.',
      variant: 'success',
    });
    await loadAccountData();
  };

  const handleDeleteAddress = async (addressId: string) => {
    if (!user) return;
    setDeletingAddressId(addressId);
    const res = await accountService.deleteAddress(user.id, addressId);
    setDeletingAddressId(null);
    setConfirmDeleteId(null);

    if (res.error) {
      showToast({ title: 'Delete failed', message: res.error, variant: 'error' });
      return;
    }
    showToast({
      title: 'Address deleted',
      message: 'Delivery address removed from your account.',
      variant: 'info',
    });
    await loadAccountData();
  };

  const handleSignOut = async () => {
    await signOut();
    showToast({ title: 'Signed out', message: 'You have signed out safely.', variant: 'info' });
    navigate(ROUTES.HOME);
  };

  if (authLoading || loadingData) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <EmptyState
        title="Sign in to your SactechMart account"
        description={
          isConfigured
            ? 'Manage your saved Nigerian delivery addresses, track orders, and access your saved wishlist items.'
            : 'Configure Supabase environment variables to sign in and manage your customer account.'
        }
        action={
          <Link to={`${ROUTES.LOGIN}?redirect=${encodeURIComponent(ROUTES.MY_ACCOUNT)}`}>
            <Button variant="primary">Sign In</Button>
          </Link>
        }
        secondaryAction={
          <Link to={ROUTES.REGISTER}>
            <Button variant="outline">Create Account</Button>
          </Link>
        }
      />
    );
  }

  const defaultAddress = addresses.find((a) => a.is_default) ?? addresses[0] ?? null;
  const displayEmail = profile?.email || user.email || '';

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      {/* Account Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">{displayEmail}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Welcome, {fullName || 'Valued Customer'}
          </h1>
          <p className="text-sm text-slate-600">
            Manage your profile, delivery addresses, orders, and security preferences.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link to={ROUTES.MY_ORDERS}>
            <Button variant="outline" size="sm" leftIcon={<Package className="w-4 h-4" />}>
              My Orders
            </Button>
          </Link>
          <Link to={ROUTES.WISHLIST}>
            <Button variant="outline" size="sm" leftIcon={<Heart className="w-4 h-4" />}>
              Wishlist ({wishlistCount})
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleSignOut()}
            leftIcon={<LogOut className="w-4 h-4" />}
          >
            Sign Out
          </Button>
        </div>
      </div>

      {/* Section Switcher Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'profile', label: 'Profile & Security' },
            { id: 'addresses', label: `Saved Addresses (${addresses.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Total Orders</p>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900">
                {stats.totalOrders}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Active Orders</p>
              <p className="font-mono-tabular text-2xl font-bold text-teal-700">
                {stats.activeOrders}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Saved Addresses</p>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900">
                {addresses.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Wishlist Items</p>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900">
                {wishlistCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Recent Orders */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Recent Orders
                </h2>
                <Link
                  to={ROUTES.MY_ORDERS}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
                >
                  <span>View all</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <div className="py-6 text-sm text-slate-600 space-y-3">
                  <p>You have not placed any orders yet.</p>
                  <Link to={ROUTES.SHOP} className="inline-block">
                    <Button variant="primary" size="sm">
                      Browse Products
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentOrders.map((order) => (
                    <div
                      key={order.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {order.order_number}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {new Date(order.created_at).toLocaleDateString('en-NG')} ·{' '}
                          {formatStatusLabel(order.order_status)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {formatNaira(order.total_amount)}
                        </span>
                        <Link
                          to={`/my-orders/${encodeURIComponent(order.order_number)}`}
                          className="text-xs font-medium text-teal-700 hover:text-teal-800"
                        >
                          Track
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Default Address Card */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Default Delivery Address
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('addresses')}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  Manage
                </button>
              </div>

              {defaultAddress ? (
                <div className="space-y-1.5 text-sm text-slate-600">
                  <p className="font-semibold text-slate-900">{defaultAddress.full_name}</p>
                  <p className="font-mono-tabular text-xs">{defaultAddress.phone}</p>
                  <p className="leading-relaxed pt-1">
                    {defaultAddress.address_line}, {defaultAddress.city}, {defaultAddress.state}
                    {defaultAddress.postal_code ? ` (${defaultAddress.postal_code})` : ''}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 text-sm text-slate-600">
                  <p>No saved delivery address yet. Add one for faster checkout across Nigeria.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openCreateAddressModal}
                    leftIcon={<Plus className="w-4 h-4" />}
                  >
                    Add Delivery Address
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROFILE & SECURITY */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Personal Information */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <User className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Personal Information
              </h2>
            </div>

            <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
              <Input
                label="Email address"
                type="email"
                value={displayEmail}
                disabled
                helperText="Your sign-in email cannot be changed directly."
              />

              <Input
                label="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={profileErrors.fullName}
                placeholder="Adaeze Okafor"
                required
              />

              <Input
                label="Nigerian phone number"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                error={profileErrors.phone}
                placeholder="0803 123 4567"
              />

              <Button type="submit" variant="primary" isLoading={savingProfile}>
                Save Profile Changes
              </Button>
            </form>
          </section>

          {/* Password Security */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <Lock className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Password & Security
              </h2>
            </div>

            <form onSubmit={handleChangePassword} noValidate className="space-y-4">
              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                error={passwordErrors.newPassword}
                placeholder="At least 8 chars, upper, lower & number"
                required
              />

              <Input
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={passwordErrors.confirmPassword}
                placeholder="Repeat new password"
                required
              />

              <Button type="submit" variant="outline" isLoading={updatingPassword}>
                Update Password
              </Button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: SAVED ADDRESSES */}
      {activeTab === 'addresses' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Saved Delivery Addresses
              </h2>
              <p className="text-sm text-slate-600">
                Your default address pre-fills automatically at checkout.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={openCreateAddressModal}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Add New Address
            </Button>
          </div>

          {addresses.length === 0 ? (
            <EmptyState
              title="No saved delivery addresses"
              description="Save home, office, or pickup locations in Nigeria so you do not have to re-type them during checkout."
              icon={<MapPin className="w-6 h-6" />}
              action={
                <Button
                  variant="primary"
                  onClick={openCreateAddressModal}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Add First Address
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {addresses.map((address) => (
                <article
                  key={address.id}
                  className={cn(
                    'rounded-xl border bg-white p-5 flex flex-col justify-between gap-4',
                    address.is_default ? 'border-teal-600' : 'border-slate-200'
                  )}
                >
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-semibold text-slate-900">
                        {address.full_name}
                      </h3>
                      {address.is_default && (
                        <span className="text-xs font-semibold text-teal-700">
                          Default Address
                        </span>
                      )}
                    </div>
                    <p className="font-mono-tabular text-xs text-slate-500">{address.phone}</p>
                    <p className="text-slate-700 leading-relaxed pt-1">{address.address_line}</p>
                    <p className="text-slate-600">
                      {address.city}, {address.state}
                      {address.postal_code ? ` · ${address.postal_code}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditAddressModal(address)}
                        leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                      >
                        Edit
                      </Button>

                      {confirmDeleteId === address.id ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="danger"
                            size="sm"
                            isLoading={deletingAddressId === address.id}
                            onClick={() => void handleDeleteAddress(address.id)}
                          >
                            Confirm Delete
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteId(address.id)}
                          leftIcon={<Trash2 className="w-3.5 h-3.5 text-red-600" />}
                        >
                          Remove
                        </Button>
                      )}
                    </div>

                    {!address.is_default && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefaultAddress(address.id)}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                      >
                        Set as default
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Address Create / Edit Modal */}
      <Modal
        isOpen={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
        title={editingAddressId ? 'Edit Delivery Address' : 'Add Delivery Address'}
        description="Provide Nigerian delivery details for courier dispatch."
        size="md"
      >
        <form onSubmit={handleSaveAddress} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Recipient full name"
              value={addressForm.full_name}
              onChange={(e) => setAddressForm((prev) => ({ ...prev, full_name: e.target.value }))}
              error={addressErrors.full_name}
              placeholder="Chinedu Eze"
              required
            />
            <Input
              label="Phone number"
              type="tel"
              value={addressForm.phone}
              onChange={(e) => setAddressForm((prev) => ({ ...prev, phone: e.target.value }))}
              error={addressErrors.phone}
              placeholder="0803 123 4567"
              required
            />
          </div>

          <Input
            label="Street address"
            value={addressForm.address_line}
            onChange={(e) => setAddressForm((prev) => ({ ...prev, address_line: e.target.value }))}
            error={addressErrors.address_line}
            placeholder="14 Admiralty Way, Lekki Phase 1"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="City"
              value={addressForm.city}
              onChange={(e) => setAddressForm((prev) => ({ ...prev, city: e.target.value }))}
              error={addressErrors.city}
              placeholder="Lagos"
              required
            />

            <Select
              label="State"
              value={addressForm.state}
              onChange={(e) => setAddressForm((prev) => ({ ...prev, state: e.target.value }))}
              options={NIGERIAN_STATE_OPTIONS}
              error={addressErrors.state ?? undefined}
              required
            />

            <Input
              label="Postal code (optional)"
              value={addressForm.postal_code ?? ''}
              onChange={(e) => setAddressForm((prev) => ({ ...prev, postal_code: e.target.value }))}
              placeholder="106104"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={Boolean(addressForm.is_default)}
              onChange={(e) => setAddressForm((prev) => ({ ...prev, is_default: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
            />
            <span>Use as my default delivery address</span>
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="ghost" onClick={() => setAddressModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={savingAddress}>
              {editingAddressId ? 'Save Changes' : 'Save Address'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
