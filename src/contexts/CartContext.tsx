import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { cartService } from '@/src/services/cart.service';
import type { CartItemDetail, CartSummary } from '@/src/types/database.types';
import {
  clearGuestToken,
  getExistingGuestToken,
  getOrCreateGuestToken,
  hashGuestToken,
} from '@/src/utils/guestToken';

export interface CartContextValue extends CartSummary {
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  refreshCart: () => Promise<void>;
  addToCart: (productId: string, quantity?: number, productName?: string) => Promise<boolean>;
  updateQuantity: (productId: string, quantity: number) => Promise<boolean>;
  removeItem: (productId: string, productName?: string) => Promise<boolean>;
  clearCart: () => Promise<boolean>;
  getProductCartQuantity: (productId: string) => number;
}

const EMPTY_SUMMARY: CartSummary = {
  cartId: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
  hasUnavailableItems: false,
  hasStockIssues: false,
};

export const CartContext = createContext<CartContextValue | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user, isLoading: authLoading, isConfigured } = useAuth();
  const { showToast } = useToast();

  const [summary, setSummary] = useState<CartSummary>(EMPTY_SUMMARY);
  const [isLoading, setIsLoading] = useState<boolean>(isConfigured);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const mergeInFlightRef = useRef<string | null>(null);

  const resolveGuestHashForRead = useCallback(async (): Promise<string | null> => {
    if (isAuthenticated) return null;
    const rawToken = getExistingGuestToken();
    if (!rawToken) return null;
    return hashGuestToken(rawToken);
  }, [isAuthenticated]);

  const resolveGuestHashForWrite = useCallback(async (): Promise<string | null> => {
    if (isAuthenticated) return null;
    const rawToken = getOrCreateGuestToken();
    return hashGuestToken(rawToken);
  }, [isAuthenticated]);

  const refreshCart = useCallback(async () => {
    if (!isConfigured) {
      setSummary(EMPTY_SUMMARY);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    if (isAuthenticated && user?.id) {
      const guestToken = getExistingGuestToken();
      if (guestToken && mergeInFlightRef.current !== user.id) {
        mergeInFlightRef.current = user.id;
        const guestHash = await hashGuestToken(guestToken);
        const mergeRes = await cartService.mergeGuestCartToUser(guestHash);
        if (!mergeRes.error && mergeRes.data) {
          clearGuestToken();
          const { merged_count, adjusted_count, removed_count } = mergeRes.data;
          if (merged_count > 0 || adjusted_count > 0 || removed_count > 0) {
            const notes: string[] = [];
            if (merged_count > 0) notes.push(`${merged_count} item(s) synced to your account`);
            if (adjusted_count > 0) notes.push(`${adjusted_count} adjusted to current stock`);
            if (removed_count > 0) notes.push(`${removed_count} unavailable item(s) skipped`);
            showToast({
              title: 'Shopping cart updated',
              message: notes.join(' · '),
              variant: adjusted_count > 0 || removed_count > 0 ? 'warning' : 'info',
            });
          }
        }
        mergeInFlightRef.current = null;
      }
    }

    const guestHash = await resolveGuestHashForRead();
    if (!isAuthenticated && !guestHash) {
      setSummary(EMPTY_SUMMARY);
      setIsLoading(false);
      return;
    }

    const res = await cartService.getCart(guestHash);
    if (res.error || !res.data) {
      setError(res.error ?? 'Unable to load shopping cart.');
      setIsLoading(false);
      return;
    }

    setSummary(res.data);
    setIsLoading(false);
  }, [isConfigured, isAuthenticated, user?.id, resolveGuestHashForRead, showToast]);

  useEffect(() => {
    if (authLoading) return;
    void refreshCart();
  }, [authLoading, refreshCart]);

  const addToCart = useCallback(
    async (productId: string, quantity = 1, productName?: string): Promise<boolean> => {
      setIsMutating(true);
      const guestHash = await resolveGuestHashForWrite();
      const res = await cartService.addItem(productId, quantity, guestHash);
      setIsMutating(false);

      if (res.error || !res.data) {
        showToast({
          title: 'Could not add to cart',
          message: res.error ?? 'Unable to add this product.',
          variant: 'error',
        });
        return false;
      }

      setSummary(res.data);
      setError(null);
      showToast({
        title: 'Added to cart',
        message: productName ? `${quantity} × ${productName} added.` : 'Item added to your cart.',
        variant: 'success',
      });
      return true;
    },
    [resolveGuestHashForWrite, showToast]
  );

  const updateQuantity = useCallback(
    async (productId: string, quantity: number): Promise<boolean> => {
      setIsMutating(true);
      const guestHash = await resolveGuestHashForWrite();
      const res = await cartService.setItemQuantity(productId, quantity, guestHash);
      setIsMutating(false);

      if (res.error || !res.data) {
        showToast({
          title: 'Quantity update failed',
          message: res.error ?? 'Unable to update item quantity.',
          variant: 'error',
        });
        return false;
      }

      setSummary(res.data);
      setError(null);
      return true;
    },
    [resolveGuestHashForWrite, showToast]
  );

  const removeItem = useCallback(
    async (productId: string, productName?: string): Promise<boolean> => {
      setIsMutating(true);
      const guestHash = await resolveGuestHashForRead();
      const res = await cartService.removeItem(productId, guestHash);
      setIsMutating(false);

      if (res.error || !res.data) {
        showToast({
          title: 'Remove failed',
          message: res.error ?? 'Unable to remove item from cart.',
          variant: 'error',
        });
        return false;
      }

      setSummary(res.data);
      setError(null);
      showToast({
        title: 'Item removed',
        message: productName ? `${productName} was removed from your cart.` : 'Item removed.',
        variant: 'info',
      });
      return true;
    },
    [resolveGuestHashForRead, showToast]
  );

  const clearCart = useCallback(async (): Promise<boolean> => {
    setIsMutating(true);
    const guestHash = await resolveGuestHashForRead();
    const res = await cartService.clearCart(guestHash);
    setIsMutating(false);

    if (res.error || !res.data) {
      showToast({
        title: 'Clear cart failed',
        message: res.error ?? 'Unable to clear your cart.',
        variant: 'error',
      });
      return false;
    }

    setSummary(res.data);
    setError(null);
    showToast({
      title: 'Cart cleared',
      message: 'All items have been removed from your shopping cart.',
      variant: 'info',
    });
    return true;
  }, [resolveGuestHashForRead, showToast]);

  const getProductCartQuantity = useCallback(
    (productId: string): number => {
      const match: CartItemDetail | undefined = summary.items.find(
        (item) => item.product_id === productId
      );
      return match?.quantity ?? 0;
    },
    [summary.items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      ...summary,
      isLoading,
      isMutating,
      error,
      refreshCart,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      getProductCartQuantity,
    }),
    [
      summary,
      isLoading,
      isMutating,
      error,
      refreshCart,
      addToCart,
      updateQuantity,
      removeItem,
      clearCart,
      getProductCartQuantity,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};
