import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { authApi } from '../services/api';
import { useToast } from './ToastContext';
import type { AdminUser, PermissionKey } from '../types';

interface AuthContextValue {
  user: AdminUser | null;
  loading: boolean;
  isSuperAdmin: boolean;
  isAdmissionAdmin: boolean;
  /** Super Admin can do everything; other accounts need the permission granted. */
  can: (permission: PermissionKey) => boolean;
  login: (username: string, password: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
  /** Apply fresh account details returned by the server (e.g. a new profile picture) everywhere at once. */
  applyUserUpdate: (updated: AdminUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { notify } = useToast();
  const lastRefresh = useRef(0);
  const userRef = useRef<AdminUser | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    let active = true;
    authApi
      .getSession()
      .then((u) => {
        if (active) setUser(u);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep this computer in step with changes made elsewhere: a suspended account, a changed role or
  // permissions, or a password change that signed other computers out.
  useEffect(() => {
    const refresh = (force = false) => {
      const now = Date.now();
      if (!force && now - lastRefresh.current < 30000) return;
      lastRefresh.current = now;
      authApi
        .getSession()
        .then((u) => {
          const hadUser = Boolean(userRef.current);
          setUser(u);
          if (hadUser && !u) {
            notify('Signed out', 'Your session ended. Please sign in again.', 'warning');
          }
        })
        .catch(() => undefined);
    };
    const onExpired = () => {
      authApi.clearLocalSession();
      const hadUser = Boolean(userRef.current);
      setUser(null);
      if (hadUser) {
        notify(
          'Session ended',
          'You were signed out (password changed, account suspended or session expired). Please sign in again.',
          'warning'
        );
      }
    };
    const onRefresh = () => refresh(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('cms:session-expired', onExpired);
    window.addEventListener('cms:session-refresh', onRefresh);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('cms:session-expired', onExpired);
      window.removeEventListener('cms:session-refresh', onRefresh);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [notify]);

  const login = useCallback(async (username: string, password: string) => {
    const loggedIn = await authApi.login(username, password);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const applyUserUpdate = useCallback((updated: AdminUser) => {
    setUser((current) => (current && current.id === updated.id ? { ...updated } : current));
  }, []);

  const isSuperAdmin = user?.role === 'super_admin';
  const isAdmissionAdmin = user?.role === 'admission_admin';
  const can = useCallback(
    (permission: PermissionKey) =>
      Boolean(user) && (user?.role === 'super_admin' || (user?.permissions || []).includes(permission)),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, isSuperAdmin, isAdmissionAdmin, can, login, logout, applyUserUpdate }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
