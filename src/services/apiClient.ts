/**
 * REST API Client Configuration (Future Backend Integration Stub)
 * ---------------------------------------------------------------
 * Currently, all services use LocalStorage via storageService.ts for offline demo mode.
 * When connecting the Node.js + Express.js + PostgreSQL backend and ESSL Biometric SDK API,
 * replace individual service methods to call apiRequest(...) against VITE_API_BASE_URL.
 */

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api",
  esslGatewayUrl:
    import.meta.env.VITE_ESSL_SDK_URL || "http://localhost:5000/api/biometric",
  useDemoMode: true,
};

export async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_CONFIG.baseUrl}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`API error (${response.status}): ${response.statusText}`);
  }

  return (await response.json()) as T;
}

