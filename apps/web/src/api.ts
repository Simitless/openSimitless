export interface Workspace {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
  role?: string;
}

export interface Application {
  id: string;
  workspaceId: string;
  slug: string;
  name: string;
  createdAt: string;
}

export interface TypeNode {
  id: string;
  workspaceId: string;
  appId: string;
  parentId: string | null;
  kind: string;
  name: string;
  config: Record<string, unknown>;
  sortOrder: number;
}

export interface Entry {
  id: string;
  workspaceId: string;
  appId: string;
  typeId: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface FieldTypeMeta {
  kind: string;
  name: string;
  operators: string[];
}

export interface FieldError {
  fieldId?: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  fieldErrors: FieldError[];

  constructor(status: number, message: string, fieldErrors: FieldError[] = []) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    const parsed = body as { error?: string; errors?: FieldError[] } | undefined;
    const fieldErrors = parsed?.errors ?? [];
    const message =
      parsed?.error ??
      (fieldErrors.length > 0
        ? fieldErrors.map((fieldError) => fieldError.message).join("; ")
        : `${response.status} ${response.statusText}`);
    throw new ApiError(response.status, message, fieldErrors);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body) });

export const api = {
  health: () => request<{ ok: boolean }>("/api/health"),
  fieldTypes: () => request<FieldTypeMeta[]>("/api/meta/field-types"),

  workspaces: () => request<Workspace[]>("/api/workspaces"),
  createWorkspace: (input: { name: string; slug: string }) =>
    request<Workspace>("/api/workspaces", json(input)),

  applications: (workspaceId: string) =>
    request<Application[]>(`/api/workspaces/${workspaceId}/applications`),
  createApplication: (workspaceId: string, input: { name: string; slug: string }) =>
    request<Application>(`/api/workspaces/${workspaceId}/applications`, json(input)),

  types: (workspaceId: string, appId: string) =>
    request<TypeNode[]>(`/api/workspaces/${workspaceId}/applications/${appId}/types`),
  createType: (
    workspaceId: string,
    appId: string,
    input: {
      parentId?: string | null;
      kind: string;
      name: string;
      config?: Record<string, unknown>;
    },
  ) => request<TypeNode>(`/api/workspaces/${workspaceId}/applications/${appId}/types`, json(input)),

  entries: (workspaceId: string, appId: string, typeId: string, q?: string) => {
    const params = new URLSearchParams({ typeId });
    if (q) params.set("q", q);
    return request<Entry[]>(
      `/api/workspaces/${workspaceId}/applications/${appId}/entries?${params}`,
    );
  },
  createEntry: (
    workspaceId: string,
    appId: string,
    input: { typeId: string; data: Record<string, unknown> },
  ) => request<Entry>(`/api/workspaces/${workspaceId}/applications/${appId}/entries`, json(input)),
  updateEntry: (
    workspaceId: string,
    appId: string,
    entryId: string,
    data: Record<string, unknown>,
  ) =>
    request<Entry>(`/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}`, {
      method: "PATCH",
      body: JSON.stringify({ data }),
    }),
  deleteEntry: (workspaceId: string, appId: string, entryId: string) =>
    request<void>(`/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}`, {
      method: "DELETE",
    }),
};

/** Container kind in the types tree (mirrors @simitless/core). */
export const OBJECT_KIND = "object";

export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
