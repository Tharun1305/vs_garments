import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { aiClientService, BackendAPIError } from "@/services/aiClientService";

const LOGGED_OUT_KEY = "vsg_admin_logged_out";

export interface AuthContextValue {
  isSignedOut: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isSignedOut, setIsSignedOut] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(LOGGED_OUT_KEY) === "1";
    } catch {
      return false;
    }
  });

  const signIn = useCallback(async (username: string, password: string) => {
    const cleanUser = username.trim();
    try {
      await aiClientService.login(cleanUser, password);
    } catch (err) {
      if (err instanceof BackendAPIError && err.status === 0) {
        // Offline demo fallback when backend is not running
        if (cleanUser !== "admin" || password !== "admin123") {
          throw new BackendAPIError(
            "Invalid admin username or password",
            401,
            "தவறான நிர்வாகி பயனர் பெயர் அல்லது கடவுச்சொல்"
          );
        }
      } else {
        throw err;
      }
    }

    try {
      sessionStorage.removeItem(LOGGED_OUT_KEY);
    } catch {
      // ignore
    }
    setIsSignedOut(false);
  }, []);

  const signOut = useCallback(() => {
    aiClientService.logout();
    try {
      sessionStorage.setItem(LOGGED_OUT_KEY, "1");
    } catch {
      // ignore
    }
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
