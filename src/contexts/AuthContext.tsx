import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const activeUserIdRef = useRef<string | null>(null);

  const loadRoleForUser = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setRole(null);
      return;
    }
    const result = await authService.getUserRole(userId);
    if (activeUserIdRef.current === userId) {
      setRole(result.data ?? 'customer');
    }
  }, []);

  const applySession = useCallback(
    async (nextSession: Session | null) => {
      const nextUser = nextSession?.user ?? null;
      const nextUserId = nextUser?.id ?? null;
      activeUserIdRef.current = nextUserId;

      setSession(nextSession);
      setUser(nextUser);

      if (!nextUserId) {
        setRole(null);
      } else {
        await loadRoleForUser(nextUserId);
      }
      setIsLoading(false);
    },
    [loadRoleForUser]
  );

  const refreshSession = useCallback(async () => {
    if (!isSupabaseConfigured) {
      activeUserIdRef.current = null;
      setSession(null);
      setUser(null);
      setRole(null);
      setIsLoading(false);
      return;
    }

    const result = await authService.getSession();
    // Never wipe an active session if a background getSession check encounters a transient error
    if (result.error) {
      setIsLoading(false);
      return;
    }

    await applySession(result.data);
  }, [applySession]);

  useEffect(() => {
    let mounted = true;

    const { data } = authService.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        activeUserIdRef.current = null;
        setSession(null);
        setUser(null);
        setRole(null);
        setIsLoading(false);
        return;
      }

      void applySession(nextSession);
    });

    void refreshSession();

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [applySession, refreshSession]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    activeUserIdRef.current = null;
    setSession(null);
    setUser(null);
    setRole(null);
    setIsLoading(false);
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
