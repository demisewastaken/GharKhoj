import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { API_BASE_URL, registerUnauthorizedHandler } from './listings';
import { deleteStoredItem, getStoredItem, setStoredItem } from './storage';

export interface AuthUserProfile {
  id: string;
  phoneE164: string;
  maskedPhone: string;
  phoneMasked?: string;
  fullName: string | null;
  createdAt: string;
}

export interface RequestOtpResult {
  ok: true;
  delivery: 'whatsapp' | 'dev' | 'demo';
  deliveryMode?: 'whatsapp' | 'demo';
  expiresInSeconds: number;
  retryAfterSeconds?: number;
  devOtp?: string;
  demoOtp?: string;
}

export class OtpRequestError extends Error {
  status: number;
  retryAfterSeconds?: number;
  code?: string;

  constructor(message: string, status: number, retryAfterSeconds?: number, code?: string) {
    super(message);
    this.name = 'OtpRequestError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.code = code;
  }
}

interface AuthContextValue {
  token: string | null;
  user: AuthUserProfile | null;
  isHydrating: boolean;
  requestOtp: (phoneE164: string) => Promise<RequestOtpResult>;
  verifyOtp: (phoneE164: string, code: string, fullName?: string) => Promise<AuthUserProfile>;
  updateProfileName: (fullName: string) => Promise<AuthUserProfile>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_STORAGE_KEY = 'gharkhoj_auth_token';
const USER_STORAGE_KEY = 'gharkhoj_auth_user';

/**
 * Returns the concise navbar / bottom-tab label for the Account/Profile tab.
 * Never exposes a masked phone string in navigation UI.
 */
export function getNavAccountLabel(user: AuthUserProfile | null): string {
  if (!user) {
    return 'Account';
  }
  const firstName = user.fullName?.trim().split(/\s+/)[0] ?? '';
  if (!firstName) {
    return 'Profile';
  }
  if (firstName.length > 14) {
    return `${firstName.slice(0, 13)}…`;
  }
  return firstName;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);

  const logout = useCallback(async () => {
    await Promise.all([
      deleteStoredItem(TOKEN_STORAGE_KEY),
      deleteStoredItem(USER_STORAGE_KEY),
    ]);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      void logout();
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [logout]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const [storedToken, storedUserRaw] = await Promise.all([
          getStoredItem(TOKEN_STORAGE_KEY),
          getStoredItem(USER_STORAGE_KEY),
        ]);
        if (!active) return;
        if (storedToken && storedUserRaw) {
          setToken(storedToken);
          setUser(JSON.parse(storedUserRaw) as AuthUserProfile);

          // Validate session & hydrate fresh fullName from API
          try {
            const meRes = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
              headers: { Authorization: `Bearer ${storedToken}` },
            });
            if (!active) return;
            if (meRes.status === 401 || meRes.status === 404) {
              await logout();
            } else if (meRes.ok) {
              const freshUser = (await meRes.json()) as AuthUserProfile;
              if (active) {
                setUser(freshUser);
                await setStoredItem(USER_STORAGE_KEY, JSON.stringify(freshUser));
              }
            }
          } catch {
            // Keep locally hydrated session if offline/waking
          }
        }
      } catch {
        // Ignore corrupt stored state
      } finally {
        if (active) setIsHydrating(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [logout]);

  async function requestOtp(phoneE164: string): Promise<RequestOtpResult> {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneE164 }),
    });
    const body = (await response.json().catch(() => ({}))) as RequestOtpResult & {
      error?: string;
      message?: string;
      retryAfterSeconds?: number;
    };
    if (!response.ok) {
      throw new OtpRequestError(
        body.message ?? body.error ?? `OTP request failed (${response.status})`,
        response.status,
        typeof body.retryAfterSeconds === 'number' ? body.retryAfterSeconds : undefined,
      );
    }
    return body;
  }

  async function verifyOtp(
    phoneE164: string,
    code: string,
    fullName?: string,
  ): Promise<AuthUserProfile> {
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phoneE164,
        code,
        ...(fullName?.trim() ? { fullName: fullName.trim() } : {}),
      }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      token?: string;
      user?: AuthUserProfile;
      error?: string;
      code?: string;
      message?: string;
    };
    if (!response.ok || !body.token || !body.user) {
      throw new OtpRequestError(
        body.message ?? body.error ?? `OTP verification failed (${response.status})`,
        response.status,
        undefined,
        body.code,
      );
    }

    await Promise.all([
      setStoredItem(TOKEN_STORAGE_KEY, body.token),
      setStoredItem(USER_STORAGE_KEY, JSON.stringify(body.user)),
    ]);

    setToken(body.token);
    setUser(body.user);
    return body.user;
  }

  async function updateProfileName(fullName: string): Promise<AuthUserProfile> {
    if (!token) {
      throw new Error('Sign in first to update your profile name.');
    }
    const trimmed = fullName.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      throw new Error('Display name must be between 2 and 60 characters.');
    }

    const response = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ fullName: trimmed }),
    });
    if (response.status === 401) {
      await logout();
      throw new Error('Your session expired. Please verify your phone again.');
    }
    const body = (await response.json().catch(() => ({}))) as {
      user?: AuthUserProfile;
      error?: string;
      message?: string;
    };
    if (!response.ok || !body.user) {
      throw new Error(body.message ?? body.error ?? `Profile update failed (${response.status})`);
    }

    await setStoredItem(USER_STORAGE_KEY, JSON.stringify(body.user));
    setUser(body.user);
    return body.user;
  }

  async function deleteAccount() {
    if (!token) {
      return;
    }
    const response = await fetch(`${API_BASE_URL}/api/v1/auth/me`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (response.status === 401) {
      await logout();
      throw new Error('Your session expired. Please verify your phone again.');
    }
    if (!response.ok) {
      const errBody = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error ?? `Account deletion failed (${response.status})`);
    }
    await logout();
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isHydrating,
        requestOtp,
        verifyOtp,
        updateProfileName,
        logout,
        deleteAccount,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
