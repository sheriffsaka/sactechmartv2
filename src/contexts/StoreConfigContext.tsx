import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { databaseService, DEFAULT_STORE_SETTINGS } from '@/src/services/database.service';
import type { StoreSettingsBundle } from '@/src/types/database.types';

export interface StoreConfigContextValue {
  settings: StoreSettingsBundle;
  isLoading: boolean;
  refreshStoreConfig: () => Promise<void>;
}

export const StoreConfigContext = createContext<StoreConfigContextValue>({
  settings: DEFAULT_STORE_SETTINGS,
  isLoading: false,
  refreshStoreConfig: async () => {},
});

export const StoreConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSettingsBundle>(DEFAULT_STORE_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  const refreshStoreConfig = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    const res = await databaseService.getStoreSettingsBundle();
    if (res.data) {
      setSettings(res.data);
    }
    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStoreConfig(false);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshStoreConfig(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshStoreConfig]);

  const value = useMemo(
    () => ({ settings, isLoading, refreshStoreConfig: () => refreshStoreConfig(false) }),
    [settings, isLoading, refreshStoreConfig]
  );

  return <StoreConfigContext.Provider value={value}>{children}</StoreConfigContext.Provider>;
};
