import { useContext } from 'react';
import { WishlistContext, type WishlistContextValue } from '@/src/contexts/WishlistContext';

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error('useWishlist must be used within a WishlistProvider.');
  }
  return ctx;
}
