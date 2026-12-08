import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLanguage } from "@/hooks/useLanguage";
import {
  aiClientService,
  BackendAPIError,
  type AIProviderId,
  type AIProviderStatus,
  type AIProviderTestResult,
  type AIUsageSummaryResponse,
  type BackendSessionUser,
} from "@/services/aiClientService";

export interface AIProviderContextValue {
  backendOnline: boolean;
  cacheBackend: "postgresql" | "local-file-fallback" | "unknown";
  sessionUser: BackendSessionUser | null;
  authChecking: boolean;
  defaultProvider: AIProviderId;
  providers: AIProviderStatus[];
  usage: AIUsageSummaryResponse | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<BackendSessionUser>;
  logout: () => void;
  toggleProvider: (
    providerId: AIProviderId,
    enabled: boolean
  ) => Promise<void>;
  setModel: (providerId: AIProviderId, model: string) => Promise<void>;
  setPrimaryProvider: (providerId: AIProviderId) => Promise<void>;
  updatePriority: (order: AIProviderId[]) => Promise<void>;
  testProvider: (providerId: AIProviderId) => Promise<AIProviderTestResult>;
}

export const AIProviderContext = createContext<
  AIProviderContextValue | undefined
>(undefined);

export const AIProviderContextProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [backendOnline, setBackendOnline] = useState(false);
  const [cacheBackend, setCacheBackend] = useState<
    "postgresql" | "local-file-fallback" | "unknown"
  >("unknown");
  const [sessionUser, setSessionUser] = useState<BackendSessionUser | null>(
    () => aiClientService.getSessionUser()
  );
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(aiClientService.getSessionUser())
  );
  const [defaultProvider, setDefaultProvider] =
    useState<AIProviderId>("openai");
  const [providers, setProviders] = useState<AIProviderStatus[]>([]);
  const [usage, setUsage] = useState<AIUsageSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { language } = useLanguage();
  const [errorState, setErrorState] = useState<{
    messageEn: string;
    messageTa?: string;
  } | null>(null);

  const error = useMemo(() => {
    if (!errorState) return null;
    if (language === "ta" && errorState.messageTa) {
      return errorState.messageTa;
    }
    return errorState.messageEn;
  }, [errorState, language]);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setErrorState(null);
    const health = await aiClientService.checkHealth();
    setBackendOnline(health.online);
    if (health.cacheBackend) {
      setCacheBackend(health.cacheBackend);
    }

    let user = aiClientService.getSessionUser();
    if (health.online && user) {
      user = await aiClientService.verifySession();
    }
    setSessionUser(user);
    setAuthChecking(false);

    if (!health.online || !user) {
      setIsLoading(false);
      return;
    }

    try {
      const [provRes, usageRes] = await Promise.all([
        aiClientService.getProviders(),
        aiClientService.getUsage(),
      ]);
      setProviders(provRes.providers);
      setDefaultProvider(provRes.defaultProvider);
      setCacheBackend(provRes.cacheBackend);
      setUsage(usageRes);
    } catch (err) {
      setSessionUser(aiClientService.getSessionUser());
      if (err instanceof BackendAPIError) {
        setErrorState({ messageEn: err.message, messageTa: err.errorTa });
      } else {
        setErrorState({
          messageEn:
            err instanceof Error ? err.message : "Failed to load AI settings",
          messageTa: "AI அமைப்புகளை ஏற்ற முடியவில்லை",
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (username: string, password: string) => {
      const user = await aiClientService.login(username, password);
      setSessionUser(user);
      await refresh();
      return user;
    },
    [refresh]
  );

  const logout = useCallback(() => {
    aiClientService.logout();
    setSessionUser(null);
    setProviders([]);
    setUsage(null);
  }, []);

  const toggleProvider = useCallback(
    async (providerId: AIProviderId, enabled: boolean) => {
      const res = await aiClientService.updateProvider(providerId, { enabled });
      setProviders(res.providers);
      const usageRes = await aiClientService.getUsage();
      setUsage(usageRes);
    },
    []
  );

  const setModel = useCallback(
    async (providerId: AIProviderId, model: string) => {
      const res = await aiClientService.updateProvider(providerId, { model });
      setProviders(res.providers);
    },
    []
  );

  const updatePriority = useCallback(async (order: AIProviderId[]) => {
    const res = await aiClientService.updatePriority(order);
    setProviders(res.providers);
  }, []);

  const setPrimaryProvider = useCallback(
    async (providerId: AIProviderId) => {
      const currentIds = providers.map((p) => p.id);
      const others = (
        currentIds.length === 3
          ? currentIds
          : (["openai", "gemini", "grok"] as AIProviderId[])
      ).filter((id) => id !== providerId);
      await updatePriority([providerId, ...others]);
    },
    [providers, updatePriority]
  );

  const testProvider = useCallback(
    async (providerId: AIProviderId) => {
      const result = await aiClientService.testProvider(providerId);
      await refresh();
      return result;
    },
    [refresh]
  );

  const value = useMemo<AIProviderContextValue>(
    () => ({
      backendOnline,
      cacheBackend,
      sessionUser,
      authChecking,
      defaultProvider,
      providers,
      usage,
      isLoading,
      error,
      refresh,
      login,
      logout,
      toggleProvider,
      setModel,
      setPrimaryProvider,
      updatePriority,
      testProvider,
    }),
    [
      backendOnline,
      cacheBackend,
      sessionUser,
      authChecking,
      defaultProvider,
      providers,
      usage,
      isLoading,
      error,
      refresh,
      login,
      logout,
      toggleProvider,
      setModel,
      setPrimaryProvider,
      updatePriority,
      testProvider,
    ]
  );

  return (
    <AIProviderContext.Provider value={value}>
      {children}
    </AIProviderContext.Provider>
  );
};
