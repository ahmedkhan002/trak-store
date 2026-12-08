export const API_BASE =
  typeof window === 'undefined'
    ? process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000/api/v1'
    : process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiFetchOptions extends RequestInit {
  token?: string | null;
  guestSessionId?: string | null;
  timeoutMs?: number;
  retries?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const {
    token,
    guestSessionId,
    headers,
    timeoutMs = 10_000,
    retries,
    ...rest
  } = options;

  const method = (rest.method || 'GET').toUpperCase();
  const maxRetries = retries ?? (method === 'GET' ? 2 : 0);

  const finalHeaders = new Headers(headers);
  if (!(rest.body instanceof FormData) && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }
  finalHeaders.set('X-Requested-With', 'trak-client');
  if (token) finalHeaders.set('Authorization', `Bearer ${token}`);
  if (guestSessionId) finalHeaders.set('X-Guest-Session', guestSessionId);

  let attempt = 0;
  let lastError: unknown;

  while (attempt <= maxRetries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    // Link external AbortSignal if caller passed one
    if (rest.signal) {
      if (rest.signal.aborted) controller.abort();
      else rest.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }

    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        method,
        headers: finalHeaders,
        credentials: 'include',
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!res.ok) {
        let code = 'API_ERROR';
        let message = `Request failed (${res.status})`;
        let details: unknown;
        try {
          const data = (await res.json()) as {
            error?: { code?: string; message?: string; details?: unknown };
          };
          if (data?.error) {
            code = data.error.code || code;
            message = data.error.message || message;
            details = data.error.details;
          }
        } catch {
          // ignore non-JSON body
        }

        const err = new ApiClientError(res.status, code, message, details);
        if (res.status >= 500 && attempt < maxRetries) {
          lastError = err;
          attempt += 1;
          await sleep(180 * 2 ** (attempt - 1));
          continue;
        }
        throw err;
      }

      if (res.status === 204) {
        return undefined as T;
      }
      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof ApiClientError) {
        throw err;
      }

      const isAbort = err instanceof Error && err.name === 'AbortError';
      const wrapped = new ApiClientError(
        isAbort ? 408 : 0,
        isAbort ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
        isAbort
          ? 'The server took too long to respond. Please retry.'
          : 'Network connection interrupted. Check your connection and retry.'
      );

      if (attempt < maxRetries) {
        lastError = wrapped;
        attempt += 1;
        await sleep(180 * 2 ** (attempt - 1));
        continue;
      }
      throw lastError instanceof ApiClientError ? lastError : wrapped;
    }
  }

  throw lastError instanceof Error ? lastError : new ApiClientError(500, 'API_ERROR', 'Request failed');
}
