import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../services/api';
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
