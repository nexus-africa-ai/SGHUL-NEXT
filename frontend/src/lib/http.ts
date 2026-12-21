import { buildApiUrl, buildRootUrl } from '@/lib/env';
import type { LaravelValidationErrorPayload } from '@/types/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly fieldErrors: Record<string, string[]>;
  public readonly isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string[]> = {},
    isNetworkError = false
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.isNetworkError = isNetworkError;
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
  skipCsrf?: boolean;
}

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
}

export async function ensureCsrfCookie(): Promise<void> {
  await fetch(buildRootUrl('/sanctum/csrf-cookie'), {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
}

function appendQueryParams(
  url: string,
  query?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = 'GET', body, query, signal, skipCsrf = false } = options;
  const isMutation = method !== 'GET';

  if (isMutation && !skipCsrf && !getCookie('XSRF-TOKEN')) {
    try {
      await ensureCsrfCookie();
    } catch {
      throw new ApiClientError(
        'Não foi possível estabelecer ligação segura (CSRF) com o servidor Laravel.',
        0,
        {},
        true
      );
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (isMutation) {
    const xsrfToken = getCookie('XSRF-TOKEN');
    if (xsrfToken) {
      headers['X-XSRF-TOKEN'] = xsrfToken;
    }
  }

  const targetUrl = appendQueryParams(buildApiUrl(path), query);

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method,
      credentials: 'include',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    throw new ApiClientError(
      'Backend Laravel indisponível no endereço configurado. Verifique o serviço API e as definições de CORS.',
      0,
      {},
      true
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null);
  }

  if (!response.ok) {
    if (response.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }

    const errPayload = (payload ?? {}) as Partial<LaravelValidationErrorPayload>;
    const defaultMessage =
      response.status === 401
        ? 'Sessão expirada ou não autenticada.'
        : response.status === 403
          ? 'O seu perfil não tem permissão para esta acção.'
          : response.status === 429
            ? 'Demasiadas tentativas. Aguarde alguns instantes.'
            : 'Ocorreu um erro ao comunicar com o servidor.';

    throw new ApiClientError(
      errPayload.message ?? defaultMessage,
      response.status,
      errPayload.errors ?? {}
    );
  }

  return payload as T;
}

export async function downloadBinary(
  path: string,
  query: RequestOptions['query'],
  fallbackFilename: string
): Promise<void> {
  const targetUrl = appendQueryParams(buildApiUrl(path), query);

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/pdf, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch {
    throw new ApiClientError(
      'Backend Laravel indisponível para descarregar o ficheiro.',
      0,
      {},
      true
    );
  }

  if (!response.ok) {
    let errMessage = 'Não foi possível exportar o documento.';
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const payload = (await response.json().catch(() => null)) as Partial<LaravelValidationErrorPayload> | null;
      if (payload?.message) errMessage = payload.message;
    }
    throw new ApiClientError(errMessage, response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? fallbackFilename;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

export const http = {
  get: <T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'GET', query, signal }),
  post: <T>(path: string, body?: unknown, skipCsrf = false) =>
    apiRequest<T>(path, { method: 'POST', body, skipCsrf }),
  put: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) =>
    apiRequest<T>(path, { method: 'DELETE' }),
  download: downloadBinary,
};
