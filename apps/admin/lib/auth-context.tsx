'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';

export interface AdminUserSession {
  email: string;
}

interface AuthContextType {
  user: AdminUserSession | null;
  loading: boolean;
  login: (email: string, password: string, mfaCode?: string) => Promise<{ success: boolean; error?: string; requireMfa?: boolean }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    checkSession();
  }, []);

  // The real session is an httpOnly cookie. The page only asks the server who is
  // signed in; nothing stored in the browser can grant access.
  const checkSession = async () => {
    try {
      localStorage.removeItem('sc_admin_session'); // left over from the old login
    } catch {}
    try {
      const res = await fetch('/api/admin/auth/session', { cache: 'no-store' });
      if (!res.ok) throw new Error('signed out');
      setUser((await res.json()).user);
      if (pathname === '/login') router.replace('/');
    } catch {
      if (pathname !== '/login') router.replace('/login');
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string, mfaCode?: string) => {
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, mfaCode }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'Authentication failed',
          requireMfa: data.requireMfa,
        };
      }

      setUser(data.user);
      router.push('/');
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
