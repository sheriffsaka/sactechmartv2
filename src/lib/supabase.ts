import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { APP_CONFIG } from './config';

export const isSupabaseConfigured = APP_CONFIG.supabase.isConfigured;

export const supabase: SupabaseClient = createClient(
  APP_CONFIG.supabase.url,
  APP_CONFIG.supabase.anonKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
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
