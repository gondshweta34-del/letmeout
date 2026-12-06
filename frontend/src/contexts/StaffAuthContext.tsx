import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { StaffAuthPayload, StaffUser } from '../types/domain';
import { apiGet, apiPost } from '../lib/apiClient';

interface StaffAuthContextValue {
  user: StaffUser | null;
  loading: boolean;
  initialized: boolean;
  login: (email: string, password: string) => Promise<StaffUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<StaffUser | null>;
}

const StaffAuthContext = createContext<StaffAuthContextValue | null>(null);

export function StaffAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const fetchingRef = useRef<Promise<StaffUser | null> | null>(null);

  const refresh = useCallback(async () => {
    if (fetchingRef.current) {
      return fetchingRef.current;
    }

    setLoading(true);
    const promise = apiGet<StaffAuthPayload>('/api/v1/auth/me')
      .then((payload) => {
        setUser(payload.user);
        return payload.user;
      })
      .catch(() => {
        setUser(null);
        return null;
      })
      .finally(() => {
        setLoading(false);
        setInitialized(true);
        fetchingRef.current = null;
      });

    fetchingRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    if (window.location.pathname.startsWith('/staff')) {
      void refresh();
    }
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const payload = await apiPost<StaffAuthPayload>('/api/v1/auth/login', {
      email: email.trim().toLowerCase(),
      password,
    });
    setUser(payload.user);
    setInitialized(true);
    return payload.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost('/api/v1/auth/logout');
    } catch {
      // Clear local state even if session already expired
    }
    setUser(null);
    setInitialized(true);
  }, []);

  const value = useMemo(
    () => ({ user, loading, initialized, login, logout, refresh }),
    [user, loading, initialized, login, logout, refresh],
  );

  return (
    <StaffAuthContext.Provider value={value}>
      {children}
    </StaffAuthContext.Provider>
  );
}

export function useStaffAuth(): StaffAuthContextValue {
  const ctx = useContext(StaffAuthContext);
  if (!ctx) {
    throw new Error('useStaffAuth must be used within a StaffAuthProvider');
  }
  return ctx;
}
