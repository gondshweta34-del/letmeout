import type { ApiErrorEnvelope } from '../types/domain';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Array<{ field?: string; reason: string }>;
  public readonly requestId?: string;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Array<{ field?: string; reason: string }>,
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorEnvelope>;
    if (body?.error?.message) {
      return new ApiClientError(
        response.status,
        body.error.code || 'API_ERROR',
        body.error.message,
        body.error.details,
        body.error.request_id,
      );
    }
  } catch {
    // Fallback when body is not JSON
  }

  return new ApiClientError(
    response.status,
    'HTTP_ERROR',
    `Request failed with status ${response.status}`,
  );
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'GET' });
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  headers?: HeadersInit,
): Promise<T> {
  const isFormData = body instanceof FormData;
  return apiRequest<T>(path, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'PATCH',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
