import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react';
import type { AuthUserDto, LoginPayload, RegisterPayload } from '@squadchoice/shared';
import { apiClient } from '../services/apiClient';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: AuthUserDto | null;
  status: AuthStatus;
  login: (payload: LoginPayload) => Promise<AuthUserDto>;
  register: (payload: RegisterPayload) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUserDto | null>;
  setUser: (user: AuthUserDto | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUserDto | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const setUser = useCallback((nextUser: AuthUserDto | null) => {
    setUserState(nextUser);
    setStatus(nextUser ? 'authenticated' : 'unauthenticated');
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUserDto | null> => {
    try {
      const session = await apiClient.auth.me();
      setUser(session.user);
      return session.user;
    } catch {
      setUser(null);
      return null;
    }
  }, [setUser]);

  useEffect(() => {
    const controller = new AbortController();

    apiClient.auth
      .me(controller.signal)
      .then((session) => {
        setUser(session.user);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setUser(null);
      });

    return () => controller.abort();
  }, [setUser]);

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
    } finally {
      setUser(null);
    }
  }, [setUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        login,
        register,
        logout,
        refreshUser,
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
