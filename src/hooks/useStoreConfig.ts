import { useContext } from 'react';
import { StoreConfigContext } from '@/src/contexts/StoreConfigContext';

export function useStoreConfig() {
  return useContext(StoreConfigContext);
}
