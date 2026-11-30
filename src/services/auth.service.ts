import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import type { ApiResult } from '@/src/types/common.types';
import type { UserRoleType } from '@/src/types/database.types';
import { executeRequest } from './api.service';

export interface SignUpPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

export interface SignInPayload {
  email: string;
  password: string;
}

export const authService = {
  async getSession(): Promise<ApiResult<Session | null>> {
    if (!isSupabaseConfigured) {
      return { data: null, error: null, statusCode: 200 };
    }
    return executeRequest(async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      return data.session;
    }, 'Unable to verify current session.');
  },

  async signIn({ email, password }: SignInPayload): Promise<ApiResult<{ user: User | null; session: Session | null }>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase authentication is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to sign in.',
        statusCode: 503,
      };
    }
    return executeRequest(async () => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      return { user: data.user, session: data.session };
    }, 'Unable to sign in with those credentials.');
  },

  async signUp({ fullName, email, phone, password }: SignUpPayload): Promise<ApiResult<{ user: User | null }>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase authentication is not configured yet. Registration will be active once environment keys are added.',
        statusCode: 503,
      };
    }
    return executeRequest(async () => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: fullName.trim(),
            phone: phone.trim(),
          },
        },
      });
      if (error) throw error;
      return { user: data.user };
    }, 'Unable to create your account.');
  },

  async requestPasswordReset(email: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase authentication is not configured yet. Password recovery requires live Supabase credentials.',
        statusCode: 503,
      };
    }
    return executeRequest(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      return true;
    }, 'Unable to send password reset instructions.');
  },

  async updatePassword(newPassword: string): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return {
        data: null,
        error: 'Supabase authentication is not configured yet.',
        statusCode: 503,
      };
    }
    return executeRequest(async () => {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return true;
    }, 'Unable to update your password right now.');
  },

  async signOut(): Promise<ApiResult<boolean>> {
    if (!isSupabaseConfigured) {
      return { data: true, error: null, statusCode: 200 };
    }
    return executeRequest(async () => {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      return true;
    }, 'Unable to sign out.');
  },

  async getUserRole(userId: string): Promise<ApiResult<UserRoleType>> {
    if (!isSupabaseConfigured) {
      return { data: 'customer', error: null, statusCode: 200 };
    }
    return executeRequest(async () => {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;
      return (data?.role as UserRoleType | undefined) ?? 'customer';
    }, 'Unable to retrieve account permissions.');
  },

  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
    if (!isSupabaseConfigured) {
      return { data: { subscription: { unsubscribe: () => {} } } };
    }
    return supabase.auth.onAuthStateChange(callback);
  },
};
