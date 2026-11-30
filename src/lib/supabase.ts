import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { APP_CONFIG } from './config';

export const isSupabaseConfigured = APP_CONFIG.supabase.isConfigured;

function createResilientStorage(): SupportedStorage | undefined {
  if (typeof window === 'undefined') return undefined;

  const memoryFallback = new Map<string, string>();

  const testStorage = (storage: Storage): boolean => {
    try {
      const probeKey = '__sactechmart_storage_probe__';
      storage.setItem(probeKey, '1');
      const readBack = storage.getItem(probeKey);
      storage.removeItem(probeKey);
      return readBack === '1';
    } catch {
      return false;
    }
  };

  const primaryStorage: Storage | null = testStorage(window.localStorage)
    ? window.localStorage
    : testStorage(window.sessionStorage)
      ? window.sessionStorage
      : null;

  return {
    getItem(key: string): string | null {
      if (primaryStorage) {
        try {
          const val = primaryStorage.getItem(key);
          if (val !== null) return val;
        } catch {
          // Fall through to in-memory mirror
        }
      }
      return memoryFallback.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      memoryFallback.set(key, value);
      if (primaryStorage) {
        try {
          primaryStorage.setItem(key, value);
        } catch {
          // Keep in-memory copy when browser storage quota or iframe policy rejects writes
        }
      }
    },
    removeItem(key: string): void {
      memoryFallback.delete(key);
      if (primaryStorage) {
        try {
          primaryStorage.removeItem(key);
        } catch {
          // Ignore storage removal errors
        }
      }
    },
  };
}

export const supabase: SupabaseClient = createClient(
  APP_CONFIG.supabase.url,
  APP_CONFIG.supabase.anonKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: createResilientStorage(),
    },
  }
);

export function assertSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.'
    );
  }
}
