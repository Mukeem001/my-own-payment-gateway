import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { api, ApiError, getAuthToken, setAuthToken, type AuthUser } from '@/services/api';

const SESSION_KEY = 'pay-gateway-auth-session';

type AuthSession = {
  token: string;
  user: AuthUser;
};

type AuthContextValue = {
  user: AuthUser | null;
  isReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  requestRegistrationOtp: (email: string) => Promise<void>;
  requestProfileEmailOtp: (email: string) => Promise<void>;
  updateProfile: (data: { name: string; email: string; mobile: string; otp?: string }) => Promise<void>;
  register: (data: { name: string; email: string; password: string; otp: string }) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== 'object' || value === null || !('token' in value) || !('user' in value)) {
    return false;
  }
  const { token, user } = value;
  return (
    typeof token === 'string' &&
    typeof user === 'object' &&
    user !== null &&
    'id' in user &&
    typeof user.id === 'string' &&
    'name' in user &&
    typeof user.name === 'string' &&
    'email' in user &&
    typeof user.email === 'string' &&
    'mobile' in user &&
    typeof user.mobile === 'string' &&
    'identifier' in user &&
    typeof user.identifier === 'string'
  );
}

async function getStoredSession() {
  return Platform.OS === 'web'
    ? AsyncStorage.getItem(SESSION_KEY)
    : SecureStore.getItemAsync(SESSION_KEY);
}

async function storeSession(value: AuthSession | null) {
  const serialized = value ? JSON.stringify(value) : null;
  if (Platform.OS === 'web') {
    if (serialized) await AsyncStorage.setItem(SESSION_KEY, serialized);
    else await AsyncStorage.removeItem(SESSION_KEY);
    return;
  }

  if (serialized) await SecureStore.setItemAsync(SESSION_KEY, serialized);
  else await SecureStore.deleteItemAsync(SESSION_KEY);
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    async function restoreSession() {
      try {
        const stored = await getStoredSession();
        if (stored) {
          const parsed: unknown = JSON.parse(stored);
          if (isAuthSession(parsed)) {
            setAuthToken(parsed.token);
            setUser(parsed.user);
            try {
              const { user: currentUser } = await api.me();
              setUser(currentUser);
              await storeSession({ token: parsed.token, user: currentUser });
            } catch (error) {
              if (error instanceof ApiError && error.status === 401) {
                await storeSession(null);
                setAuthToken(null);
                setUser(null);
              } else {
                console.error('Unable to validate the saved authentication session.', error);
              }
            }
          } else {
            await storeSession(null);
          }
        }
      } catch (error) {
        console.error('Unable to restore the saved authentication session.', error);
      } finally {
        setIsReady(true);
      }
    }

    void restoreSession();
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isReady,
    async login(email, password) {
      const session = await api.login(email, password);
      await storeSession(session);
      setAuthToken(session.token);
      setUser(session.user);
    },
    async requestRegistrationOtp(email) {
      await api.requestRegistrationOtp(email);
    },
    async requestProfileEmailOtp(email) {
      await api.requestProfileEmailOtp(email);
    },
    async updateProfile(data) {
      const token = getAuthToken();
      if (!token) throw new Error('Your session expired. Please sign in again.');
      const { user: updatedUser } = await api.updateProfile(data);
      await storeSession({ token, user: updatedUser });
      setUser(updatedUser);
    },
    async register(data) {
      const session = await api.register(data);
      await storeSession(session);
      setAuthToken(session.token);
      setUser(session.user);
    },
    async logout() {
      await storeSession(null);
      setAuthToken(null);
      setUser(null);
    },
  }), [isReady, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
