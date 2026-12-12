/**
 * REST API Client for VS GARMENTS HRMS (Express + Supabase PostgreSQL)
 * ---------------------------------------------------------------------
 * Attaches the Admin JWT token automatically and communicates with the
 * Node.js + Express backend. LocalStorage is used only as an offline cache.
 */

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (import.meta.env.PROD) {
    throw new Error(
      "VITE_API_BASE_URL is not configured for production. Set it in your hosting environment."
    );
  }
  return "http://localhost:5000/api";
}

export const API_CONFIG = {
  get baseUrl(): string {
    return resolveApiBaseUrl();
  },
  get esslGatewayUrl(): string {
    const custom = (import.meta.env.VITE_ESSL_SDK_URL || "").trim();
    return custom ? custom.replace(/\/+$/, "") : `${resolveApiBaseUrl()}/biometric`;
  },
  useDemoMode: false,
};

export class ApiRequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getAuthToken(): string | null {
  try {
    if (typeof sessionStorage !== "undefined") {
      const sessionToken = sessionStorage.getItem("vsg_hrms_backend_jwt");
      if (sessionToken) return sessionToken;
    }
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("vsg_hrms_backend_jwt");
    }
    return null;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const token = getAuthToken();
  const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
  });

  if (!response.ok) {
    let errMsg = `API error (${response.status}): ${response.statusText}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) errMsg = body.error;
    } catch {
      // ignore json parse error
    }
    if (
      response.status === 401 &&
      !endpoint.startsWith("/auth/login") &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new CustomEvent("vsg-auth-expired"));
    }
    throw new ApiRequestError(response.status, errMsg);
  }

  return (await response.json()) as T;
}

/**
 * Fires an authenticated API mutation in the background for synchronous UI
 * service methods, dispatching an error event if the backend rejects it.
 */
export function syncMutation(endpoint: string, options: RequestInit): void {
  if (!getAuthToken()) return;
  void apiRequest(endpoint, options).catch((err: unknown) => {
    const message =
      err instanceof Error ? err.message : "Failed to sync change to server";
    console.error(`[API Sync Error] ${options.method || "POST"} ${endpoint}:`, message);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("vsg-api-error", { detail: { endpoint, message } })
      );
    }
  });
}
