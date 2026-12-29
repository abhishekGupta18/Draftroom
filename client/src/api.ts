import type { JSONContent } from '@tiptap/react';

export interface User {
  id: string;
  name: string;
  email: string;
  color: string;
}
export type ShareRole = 'viewer' | 'editor';
export interface DocumentSummary {
  id: string;
  title: string;
  role: ShareRole | 'owner';
  owner: User;
  updatedAt: string;
  updatedBy: string;
  sharedWith: number;
}
export interface DocumentDetail extends DocumentSummary {
  content: JSONContent;
  version: number;
}
export interface VersionSummary {
  version: number;
  savedBy: User;
  savedAt: string;
  restoredFrom: number | null;
}
export type Share = User & { role: ShareRole };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// sessionStorage is per tab, so a reviewer can be Maya in one tab and Ben in the next.
const TOKEN_KEY = 'draftroom.token';
export const session = {
  hasToken: () => sessionStorage.getItem(TOKEN_KEY) !== null,
  start: (token: string) => sessionStorage.setItem(TOKEN_KEY, token),
  end: () => sessionStorage.removeItem(TOKEN_KEY),
  onExpired: () => {},
};

async function call<T>(method: string, path: string, body?: object | FormData): Promise<T> {
  const headers: Record<string, string> = {};
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body instanceof FormData ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T;

  if (response.status === 401 && token) session.onExpired();
  const { message } = (await response.json().catch(() => ({}))) as { message?: string | string[] };
  throw new ApiError(
    response.status,
    (Array.isArray(message) ? message[0] : message) ?? 'Something went wrong on the server. Try again in a moment.',
  );
}

export const api = {
  demoUsers: () => call<User[]>('GET', '/auth/demo-users'),
  login: (userId: string) => call<{ token: string; user: User }>('POST', '/auth/login', { userId }),
  me: () => call<User>('GET', '/auth/me'),

  listDocuments: () => call<{ owned: DocumentSummary[]; shared: DocumentSummary[] }>('GET', '/documents'),
  createDocument: () => call<DocumentDetail>('POST', '/documents'),
  importDocument: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return call<{ document: DocumentDetail; warnings: string[] }>('POST', '/documents/import', form);
  },
  getDocument: (id: string) => call<DocumentDetail>('GET', `/documents/${id}`),
  rename: (id: string, title: string) => call<{ title: string }>('PATCH', `/documents/${id}`, { title }),
  saveContent: (id: string, content: JSONContent, baseVersion: number) =>
    call<{ version: number; updatedAt: string }>('PUT', `/documents/${id}/content`, { content, baseVersion }),
  deleteDocument: (id: string) => call<void>('DELETE', `/documents/${id}`),

  listVersions: (id: string) => call<VersionSummary[]>('GET', `/documents/${id}/versions`),
  getVersion: (id: string, version: number) =>
    call<{ content: JSONContent }>('GET', `/documents/${id}/versions/${version}`),
  restoreVersion: (id: string, version: number, baseVersion: number) =>
    call<DocumentDetail>('POST', `/documents/${id}/versions/${version}/restore`, { baseVersion }),

  listShares: (id: string) => call<Share[]>('GET', `/documents/${id}/shares`),
  share: (id: string, email: string, role: ShareRole) =>
    call<Share[]>('POST', `/documents/${id}/shares`, { email, role }),
  unshare: (id: string, userId: string) => call<void>('DELETE', `/documents/${id}/shares/${userId}`),
};

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
