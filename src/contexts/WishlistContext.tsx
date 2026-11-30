import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { accountService } from '@/src/services/account.service';

export interface WishlistContextValue {
  wishlistedIds: Set<string>;
  wishlistCount: number;
  loading: boolean;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string, productName?: string) => Promise<boolean>;
  removeFromWishlist: (productId: string, productName?: string) => Promise<boolean>;
  refreshWishlist: () => Promise<void>;
}

export const WishlistContext = createContext<WishlistContextValue | undefined>(undefined);

export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, isConfigured } = useAuth();
  const { showToast } = useToast();

  const [wishlistedIds, setWishlistedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const userId = user?.id ?? null;

  const refreshWishlist = useCallback(async () => {
    if (!isConfigured || !isAuthenticated || !userId) {
      setWishlistedIds(new Set());
      setLoading(false);
      return;
    }

    setLoading(true);
    const res = await accountService.getWishlistProductIds(userId);
    if (!res.error && res.data) {
      setWishlistedIds(new Set(res.data));
    }
    setLoading(false);
  }, [isConfigured, isAuthenticated, userId]);

  useEffect(() => {
    void refreshWishlist();
  }, [refreshWishlist]);

  const isWishlisted = useCallback(
    (productId: string) => wishlistedIds.has(productId),
    [wishlistedIds]
  );

  const removeFromWishlist = useCallback(
    async (productId: string, productName?: string): Promise<boolean> => {
      if (!isAuthenticated || !user) {
        return false;
      }

      setWishlistedIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        return next;
      });

      const res = await accountService.removeFromWishlist(user.id, productId);
      if (res.error) {
        setWishlistedIds((prev) => new Set(prev).add(productId));
        showToast({
          title: 'Wishlist update failed',
          message: res.error,
          variant: 'error',
        });
        return false;
      }

      showToast({
        title: 'Removed from wishlist',
        message: productName
          ? `${productName} was removed from your saved items.`
          : 'Product removed from your wishlist.',
        variant: 'info',
      });
      return true;
    },
    [isAuthenticated, user, showToast]
  );

  const toggleWishlist = useCallback(
    async (productId: string, productName?: string): Promise<boolean> => {
      if (!isConfigured) {
        showToast({
          title: 'Wishlist unavailable',
          message: 'Connect Supabase to save products to your wishlist.',
          variant: 'warning',
        });
        return false;
      }

      if (!isAuthenticated || !user) {
        showToast({
          title: 'Sign in required',
          message: 'Sign in to save items to your personal wishlist.',
          variant: 'warning',
        });
        return false;
      }

      if (wishlistedIds.has(productId)) {
        return removeFromWishlist(productId, productName);
      }

      setWishlistedIds((prev) => new Set(prev).add(productId));
      const res = await accountService.addToWishlist(user.id, productId);

      if (res.error) {
        setWishlistedIds((prev) => {
          const next = new Set(prev);
          next.delete(productId);
          return next;
        });
        showToast({
          title: 'Could not save item',
          message: res.error,
          variant: 'error',
        });
        return false;
      }

      showToast({
        title: 'Saved to wishlist',
        message: productName
          ? `${productName} has been added to your wishlist.`
          : 'Product added to your wishlist.',
        variant: 'success',
      });
      return true;
    },
    [isConfigured, isAuthenticated, user, wishlistedIds, removeFromWishlist, showToast]
  );

  const value = useMemo<WishlistContextValue>(
    () => ({
      wishlistedIds,
      wishlistCount: wishlistedIds.size,
      loading,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
    }),
    [wishlistedIds, loading, isWishlisted, toggleWishlist, removeFromWishlist, refreshWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
};
