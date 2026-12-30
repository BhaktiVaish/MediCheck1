import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { User, UserRole } from '../lib/types';

interface AuthStatus {
  hasAdmin: boolean;
  passcodeRequired: boolean;
}

interface AuthContextValue {
  user: User | null;
  authStatus: AuthStatus | null;
  loading: boolean;
  refreshAuthStatus: () => Promise<void>;
  login: (email: string, password: string, remember: boolean) => Promise<User>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    role: UserRole;
  }) => Promise<User>;
  claimAdmin: (payload: {
    fullName: string;
    email: string;
    password: string;
    bootstrapPasscode?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await apiFetch<AuthStatus>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      setAuthStatus({ hasAdmin: false, passcodeRequired: false });
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus().finally(() => setLoading(false));
  }, [refreshAuthStatus]);

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, remember }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: { fullName: string; email: string; password: string; confirmPassword: string; role: UserRole }) => {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setUser(res.user);
      await refreshAuthStatus();
      return res.user;
    },
    [refreshAuthStatus]
  );

  const claimAdmin = useCallback(
    async (payload: { fullName: string; email: string; password: string; bootstrapPasscode?: string }) => {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setUser(res.user);
      await refreshAuthStatus();
      return res.user;
    },
    [refreshAuthStatus]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, authStatus, loading, refreshAuthStatus, login, register, claimAdmin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
