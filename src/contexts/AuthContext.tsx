import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/src/lib/supabase';
import { authService } from '@/src/services/auth.service';
import type { UserRoleType } from '@/src/types/database.types';

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  role: UserRoleType | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRoleType | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  const loadRoleForUser = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setRole(null);
      return;
    }
    const result = await authService.getUserRole(userId);
    setRole(result.data ?? 'customer');
  }, []);

  const refreshSession = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setSession(null);
      setUser(null);
      setRole(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const result = await authService.getSession();
    const activeSession = result.data;
    setSession(activeSession);
    setUser(activeSession?.user ?? null);
    await loadRoleForUser(activeSession?.user?.id);
    setIsLoading(false);
  }, [loadRoleForUser]);

  useEffect(() => {
    void refreshSession();

    const { data } = authService.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadRoleForUser(nextSession?.user?.id);
    });

    return () => {
      data.subscription.unsubscribe();
    };
  }, [refreshSession, loadRoleForUser]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setSession(null);
    setUser(null);
    setRole(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      role,
      isAuthenticated: Boolean(user),
      isAdmin: role === 'admin' || role === 'super_admin',
      isLoading,
      isConfigured: isSupabaseConfigured,
      refreshSession,
      signOut,
    }),
    [user, session, role, isLoading, refreshSession, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
