function resolveApiUrl() {
  const raw =
    import.meta.env.VITE_API_URL ??
    (import.meta.env.PROD ? '/api/v1' : 'http://localhost:3333/api/v1');

  if (import.meta.env.PROD && raw.startsWith('http://')) {
    try {
      const parsed = new URL(raw);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (!isLocal) {
        parsed.protocol = 'https:';
        return parsed.toString().replace(/\/$/, '');
      }
    } catch {
      // Keep raw value if it cannot be parsed as an absolute URL
    }
  }

  return raw;
}

export const API_URL = resolveApiUrl();

let accessToken = null;
let refreshPromise = null;
let sessionExpiredHandler = null;

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token ?? null;
}

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler;
}

export function createIdempotencyKey() {
  return crypto.randomUUID();
}

export class ApiError extends Error {
  constructor({ status, code, message, details = null, requestId = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

async function parseResponseBody(response) {
  if (response.status === 204) {
    return null;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  return null;
}

export async function refreshSession() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });

    const body = await parseResponseBody(response);
    if (!response.ok || !body?.accessToken) {
      setAccessToken(null);
      return null;
    }

    setAccessToken(body.accessToken);
    return body;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function apiFetch(path, options = {}, { retryOnExpired = true } = {}) {
  const { headers: customHeaders, body, credentials = 'include', ...rest } = options;

  const headers = new Headers(customHeaders);
  if (body !== undefined && !(body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    credentials,
    headers,
    body:
      body !== undefined && !(body instanceof FormData) && typeof body !== 'string'
        ? JSON.stringify(body)
        : body,
  });

  const data = await parseResponseBody(response);

  if (!response.ok) {
    const errorCode = data?.code ?? 'INTERNAL_SERVER_ERROR';
    const isAuthRoute = path === '/auth/login' || path === '/auth/refresh';

    if (response.status === 401 && errorCode === 'TOKEN_EXPIRED' && retryOnExpired && !isAuthRoute) {
      const refreshed = await refreshSession();
      if (refreshed?.accessToken) {
        return apiFetch(path, options, { retryOnExpired: false });
      }
      if (sessionExpiredHandler) {
        sessionExpiredHandler();
      }
    }

    throw new ApiError({
      status: response.status,
      code: errorCode,
      message: data?.message ?? 'Não foi possível concluir a requisição.',
      details: data?.details ?? null,
      requestId: data?.requestId ?? null,
    });
  }

  return data;
}
