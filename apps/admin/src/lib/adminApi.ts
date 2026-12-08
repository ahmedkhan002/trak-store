export const ADMIN_API_BASE = process.env.NEXT_PUBLIC_ADMIN_API_URL || '/api/v1';

export class AdminApiError extends Error {
  status: number;
  code: string;
  details?: unknown[];

  constructor(status: number, code: string, message: string, details?: unknown[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function adminFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null; timeoutMs?: number } = {}
): Promise<T> {
  const { token, headers, timeoutMs = 15000, ...rest } = options;
  const finalHeaders = new Headers(headers);
  if (!(rest.body instanceof FormData) && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }
  finalHeaders.set('X-Requested-With', 'trak-client');
  if (token) finalHeaders.set('Authorization', `Bearer ${token}`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${ADMIN_API_BASE}${path}`, {
      ...rest,
      headers: finalHeaders,
      credentials: 'include',
      signal: rest.signal || controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AdminApiError(408, 'REQUEST_TIMEOUT', 'Request timed out. Please try again.');
    }
    throw new AdminApiError(0, 'NETWORK_ERROR', 'Unable to reach TRAK API server');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let code = 'ADMIN_API_ERROR';
    let message = `Request failed (${res.status})`;
    let details: unknown[] | undefined;
    try {
      const data = (await res.json()) as {
        error?: { code?: string; message?: string; details?: unknown[] };
      };
      if (data?.error) {
        code = data.error.code || code;
        message = data.error.message || message;
        details = data.error.details;
      }
    } catch {
      // ignore non-json error response
    }
    throw new AdminApiError(res.status, code, message, details);
  }

  return (await res.json()) as T;
}

export async function adminDownloadCsv(
  path: string,
  filename: string,
  token: string | null
): Promise<void> {
  const headers = new Headers({ 'X-Requested-With': 'trak-client' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${ADMIN_API_BASE}${path}`, {
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    throw new AdminApiError(res.status, 'CSV_EXPORT_FAILED', 'Failed to export CSV');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
