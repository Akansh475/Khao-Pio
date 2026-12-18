import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import type { AuthUserDto, LoginPayload, RegisterPayload } from '@squadchoice/shared';
import {
  ApiClientError,
  apiClient,
  setUnauthorizedHandler
} from '../services/apiClient';
import { useToast } from './ToastContext';
import { writeStoredActiveGroupId } from '../utils/navigation';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: AuthUserDto | null;
  status: AuthStatus;
  sessionError: string | null;
  login: (payload: LoginPayload) => Promise<AuthUserDto>;
  register: (payload: RegisterPayload) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUserDto | null>;
  retrySessionCheck: () => Promise<AuthUserDto | null>;
  setUser: (user: AuthUserDto | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { notify } = useToast();
  const [user, setUserState] = useState<AuthUserDto | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const userRef = useRef<AuthUserDto | null>(null);
  const handlingUnauthorizedRef = useRef(false);

  const setUser = useCallback((nextUser: AuthUserDto | null) => {
    userRef.current = nextUser;
    setUserState(nextUser);
    setStatus(nextUser ? 'authenticated' : 'unauthenticated');
    if (nextUser) {
      setSessionError(null);
      handlingUnauthorizedRef.current = false;
    }
  }, []);

  const verifySession = useCallback(
    async (signal?: AbortSignal): Promise<AuthUserDto | null> => {
      try {
        const session = await apiClient.auth.me(signal);
        setUser(session.user);
        return session.user;
      } catch (err) {
        if (signal?.aborted) return null;
        if (err instanceof ApiClientError && err.status === 401) {
          setSessionError(null);
          setUser(null);
          return null;
        }
        setSessionError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to reach SquadChoice API to verify your session.'
        );
        setUser(null);
        return null;
      }
    },
    [setUser]
  );

  const refreshUser = useCallback(async (): Promise<AuthUserDto | null> => {
    return verifySession();
  }, [verifySession]);

  const retrySessionCheck = useCallback(async (): Promise<AuthUserDto | null> => {
    setStatus('loading');
    setSessionError(null);
    return verifySession();
  }, [verifySession]);

  useEffect(() => {
    const controller = new AbortController();
    void verifySession(controller.signal);
    return () => controller.abort();
  }, [verifySession]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!userRef.current || handlingUnauthorizedRef.current) {
        return;
      }
      handlingUnauthorizedRef.current = true;
      writeStoredActiveGroupId(null);
      setSessionError(null);
      setUser(null);
      notify('Your session expired or is invalid. Please sign in again.', 'error');
    });

    return () => {
      setUnauthorizedHandler(null);
    };
  }, [notify, setUser]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUserDto> => {
      const session = await apiClient.auth.login(payload);
      setUser(session.user);
      return session.user;
    },
    [setUser]
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUserDto> => {
      const session = await apiClient.auth.register(payload);
      setUser(session.user);
      return session.user;
    },
    [setUser]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiClient.auth.logout();
    } catch {
      // Clear client state even if network request fails
    } finally {
      writeStoredActiveGroupId(null);
      setSessionError(null);
      setUser(null);
    }
  }, [setUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        sessionError,
        login,
        register,
        logout,
        refreshUser,
        retrySessionCheck,
        setUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
