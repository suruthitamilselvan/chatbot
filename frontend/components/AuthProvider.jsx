import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, setAuthToken } from '../services/api';
import { disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

function applyThemeClass(theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const storedTheme = typeof window !== 'undefined' ? localStorage.getItem('theme') : null;
    if (storedTheme) applyThemeClass(storedTheme);

    authApi
      .me()
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        const prefTheme = data.user?.preferences?.theme || 'light';
        applyThemeClass(prefTheme);
        localStorage.setItem('theme', prefTheme);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await authApi.login(credentials);
    if (data.token) setAuthToken(data.token);
    setUser(data.user);
    const prefTheme = data.user?.preferences?.theme || 'light';
    applyThemeClass(prefTheme);
    localStorage.setItem('theme', prefTheme);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await authApi.register(payload);
    if (data.token) setAuthToken(data.token);
    setUser(data.user);
    const prefTheme = data.user?.preferences?.theme || 'light';
    applyThemeClass(prefTheme);
    localStorage.setItem('theme', prefTheme);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAuthToken(null);
      disconnectSocket();
      setUser(null);
    }
  }, []);

  const updatePreferences = useCallback(async (payload) => {
    const data = await authApi.updatePreferences(payload);
    setUser(data.user);
    const prefTheme = data.user?.preferences?.theme || 'light';
    applyThemeClass(prefTheme);
    localStorage.setItem('theme', prefTheme);
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, updatePreferences }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
