export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(`HTTP ${status}`)
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

interface IApiRequestOptions {
  token?: string
  body?: object
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  accept?: string
}

export async function requestApi(
  path: `/api/${string}`,
  signal: AbortSignal,
  {
    token,
    body,
    method = body ? 'POST' : 'GET',
    accept = 'application/json',
  }: IApiRequestOptions = {},
): Promise<Response> {
  const headers = new Headers({ Accept: accept, 'X-Epolia-Admin': '1' })
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, {
    headers,
    method,
    body: body ? JSON.stringify(body) : undefined,
    mode: 'same-origin',
    credentials: 'same-origin',
    cache: 'no-store',
    keepalive: path === '/api/admin/session' && method === 'DELETE',
    redirect: 'error',
    signal,
  })
  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null)
    throw new ApiError(
      response.status,
      isRecord(data) && typeof data.code === 'string' ? data.code : undefined,
    )
  }
  return response
}

export async function requestJson(
  path: `/api/${string}`,
  signal: AbortSignal,
  options?: IApiRequestOptions,
): Promise<unknown> {
  const response = await requestApi(path, signal, options)
  return response.json().catch(() => null)
}
