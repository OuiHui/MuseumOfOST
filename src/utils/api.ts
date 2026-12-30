import type { MuseumConfig, OstEntry } from '../types/ost';

const ADMIN_TOKEN_KEY = 'museum_of_ost_admin_token_v1';

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
}

export function loadAdminToken(): string {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveAdminToken(token: string): void {
  try {
    const trimmed = token.trim();
    if (!trimmed) {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    } else {
      localStorage.setItem(ADMIN_TOKEN_KEY, trimmed);
    }
  } catch {
    // ignore storage failures
  }
}

export type ApiResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'unavailable' }
  | { status: 'unauthorized' }
  | { status: 'error'; message: string };

interface FetchEntriesResponse {
  entries: OstEntry[];
  initialized: boolean;
  adminProtected?: boolean;
  source?: string;
}

function buildHeaders(includeJson: boolean): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const token = loadAdminToken();
  if (token) {
    headers['X-Admin-Token'] = token;
  }
  return headers;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResult<T>> {
  const url = `${getApiBase()}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        ...buildHeaders(Boolean(init.body)),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    return { status: 'unavailable' };
  }

  // Static hosts (e.g. GitHub Pages) return 404 HTML when /api isn't deployed
  const contentType = res.headers.get('content-type') ?? '';
  if (res.status === 404 && !contentType.includes('application/json')) {
    return { status: 'unavailable' };
  }
  if (res.status === 405 && !contentType.includes('application/json')) {
    return { status: 'unavailable' };
  }
  if (res.status === 401) {
    return { status: 'unauthorized' };
  }
  if (res.status === 503) {
    return { status: 'unavailable' };
  }

  if (!contentType.includes('application/json')) {
    return { status: 'unavailable' };
  }

  const payload = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) {
    return {
      status: 'error',
      message: payload?.error || `Request failed (${res.status})`,
    };
  }

  if (!payload) {
    return { status: 'error', message: 'Empty JSON response from server.' };
  }
  return { status: 'ok', data: payload };
}

export async function fetchRemoteEntries(): Promise<ApiResult<FetchEntriesResponse>> {
  return requestJson<FetchEntriesResponse>('/api/entries', { method: 'GET' });
}

export async function upsertRemoteEntries(
  entries: OstEntry[],
): Promise<ApiResult<{ count: number; entries: OstEntry[] }>> {
  return requestJson('/api/entries', {
    method: 'POST',
    body: JSON.stringify({ entries }),
  });
}

export async function saveRemoteEntry(
  entry: OstEntry,
): Promise<ApiResult<{ entry: OstEntry }>> {
  return requestJson(`/api/entries/${encodeURIComponent(entry.id)}`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  });
}

export async function deleteRemoteEntry(
  id: string,
): Promise<ApiResult<{ deleted: boolean; id: string }>> {
  return requestJson(`/api/entries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function replaceRemoteEntries(
  entries: OstEntry[],
): Promise<ApiResult<{ count: number; entries: OstEntry[] }>> {
  return requestJson('/api/entries', {
    method: 'PUT',
    body: JSON.stringify({ entries }),
  });
}

export async function fetchRemoteMuseums(): Promise<
  ApiResult<{ museums: MuseumConfig[]; initialized: boolean }>
> {
  return requestJson('/api/museums', { method: 'GET' });
}

export async function saveRemoteMuseums(
  museums: MuseumConfig[],
): Promise<ApiResult<{ museums: MuseumConfig[] }>> {
  return requestJson('/api/museums', {
    method: 'PUT',
    body: JSON.stringify({ museums }),
  });
}
