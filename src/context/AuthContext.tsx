import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { aiClientService } from "@/services/aiClientService";
import { getAuthToken } from "@/services/apiClient";
import { hrmsHydrationService } from "@/services/hrmsHydrationService";

export interface AuthContextValue {
  isSignedOut: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isSignedOut, setIsSignedOut] = useState<boolean>(() => !getAuthToken());

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setIsSignedOut(true);
      return;
    }

    let cancelled = false;
    void aiClientService.verifySession().then((user) => {
      if (cancelled) return;
      if (!user) {
        aiClientService.logout();
        setIsSignedOut(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => {
      aiClientService.logout();
      setIsSignedOut(true);
    };
    window.addEventListener("vsg-auth-expired", onExpired);
    return () => window.removeEventListener("vsg-auth-expired", onExpired);
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const cleanUser = username.trim();
    await aiClientService.login(cleanUser, password);
    setIsSignedOut(false);
    await hrmsHydrationService.hydrateFromBackend();
  }, []);

  const signOut = useCallback(() => {
    aiClientService.logout();
    setIsSignedOut(true);
  }, []);

  const value = useMemo(
    () => ({ isSignedOut, signIn, signOut }),
    [isSignedOut, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
