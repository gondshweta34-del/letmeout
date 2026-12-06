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
import type {
  ResolvedHodSummary,
  StudentAuthPayload,
  StudentProfile,
  StudentUser,
} from '../types/domain';
import { apiGet, apiPost } from '../lib/apiClient';

interface StudentAuthContextValue {
  student: StudentUser | null;
  profile: StudentProfile | null;
  resolvedHod: ResolvedHodSummary | null;
  loading: boolean;
  initialized: boolean;
  login: (loginCode: string, password: string) => Promise<StudentAuthPayload>;
  logout: () => Promise<void>;
  refresh: () => Promise<StudentAuthPayload | null>;
  setSessionFromSignup: (payload: StudentAuthPayload) => void;
}

const StudentAuthContext = createContext<StudentAuthContextValue | null>(null);

export function StudentAuthProvider({ children }: { children: ReactNode }) {
  const [student, setStudent] = useState<StudentUser | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [resolvedHod, setResolvedHod] = useState<ResolvedHodSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const fetchingRef = useRef<Promise<StudentAuthPayload | null> | null>(null);

  const applyPayload = useCallback((payload: StudentAuthPayload | null) => {
    if (payload) {
      setStudent(payload.student);
      setProfile(payload.profile);
      setResolvedHod(payload.resolved_hod ?? null);
    } else {
      setStudent(null);
      setProfile(null);
      setResolvedHod(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (fetchingRef.current) {
      return fetchingRef.current;
    }

    setLoading(true);
    const promise = apiGet<StudentAuthPayload>('/api/v1/student/auth/me')
      .then((payload) => {
        applyPayload(payload);
        return payload;
      })
      .catch(() => {
        applyPayload(null);
        return null;
      })
      .finally(() => {
        setLoading(false);
        setInitialized(true);
        fetchingRef.current = null;
      });

    fetchingRef.current = promise;
    return promise;
  }, [applyPayload]);

  useEffect(() => {
    if (window.location.pathname.startsWith('/student')) {
      void refresh();
    }
  }, [refresh]);

  const login = useCallback(
    async (loginCode: string, password: string) => {
      const payload = await apiPost<StudentAuthPayload>(
        '/api/v1/student/auth/login',
        { login_code: loginCode.trim().toUpperCase(), password },
      );
      applyPayload(payload);
      setInitialized(true);
      return payload;
    },
    [applyPayload],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost('/api/v1/student/auth/logout');
    } catch {
      // Clear local state even if cookie already expired
    }
    applyPayload(null);
    setInitialized(true);
  }, [applyPayload]);

  const setSessionFromSignup = useCallback(
    (payload: StudentAuthPayload) => {
      applyPayload(payload);
      setInitialized(true);
    },
    [applyPayload],
  );

  const value = useMemo(
    () => ({
      student,
      profile,
      resolvedHod,
      loading,
      initialized,
      login,
      logout,
      refresh,
      setSessionFromSignup,
    }),
    [
      student,
      profile,
      resolvedHod,
      loading,
      initialized,
      login,
      logout,
      refresh,
      setSessionFromSignup,
    ],
  );

  return (
    <StudentAuthContext.Provider value={value}>
      {children}
    </StudentAuthContext.Provider>
  );
}

export function useStudentAuth(): StudentAuthContextValue {
  const ctx = useContext(StudentAuthContext);
  if (!ctx) {
    throw new Error('useStudentAuth must be used within a StudentAuthProvider');
  }
  return ctx;
}
