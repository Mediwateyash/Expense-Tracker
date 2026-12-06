import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataVersion, setDataVersion] = useState(0);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
  }, []);

  const loadWorkspaceMeta = useCallback(async () => {
    try {
      const [settingsRes, usersRes] = await Promise.all([
        api.get('/settings'),
        api.get('/auth/users'),
      ]);
      setSettings(settingsRes.data.data);
      setUsers(usersRes.data.data || []);
    } catch {
      // handled silently if unauthenticated
    }
  }, []);

  const checkSession = useCallback(async () => {
    const token = localStorage.getItem('porter_tracker_token');
    if (!token) {
      // Silently pre-warm the Render backend while the user types login credentials
      api.get('/health', { skipGlobalLoader: true }).catch(() => {});
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
      await loadWorkspaceMeta();
    } catch {
      localStorage.removeItem('porter_tracker_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadWorkspaceMeta]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    const handleUnauth = () => {
      setUser(null);
      setSettings(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauth);
    return () => window.removeEventListener('auth:unauthorized', handleUnauth);
  }, []);

  const login = async (identifier, password) => {
    const res = await api.post('/auth/login', { identifier, password });
    const { user: loggedInUser, token } = res.data.data;
    localStorage.setItem('porter_tracker_token', token);
    setUser(loggedInUser);
    await loadWorkspaceMeta();
    return loggedInUser;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network errors during logout
    }
    localStorage.removeItem('porter_tracker_token');
    setUser(null);
    setSettings(null);
  };

  const refreshSettings = useCallback(async () => {
    const res = await api.get('/settings');
    setSettings(res.data.data);
    return res.data.data;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        settings,
        users,
        loading,
        login,
        logout,
        refreshSettings,
        dataVersion,
        bumpDataVersion,
      }}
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
