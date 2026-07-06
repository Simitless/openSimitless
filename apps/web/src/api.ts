export interface Workspace {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
}

export interface FieldTypeMeta {
  kind: string;
  name: string;
  operators: string[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${response.status} ${response.statusText}: ${body}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  health: () => request<{ ok: boolean }>("/api/health"),
  fieldTypes: () => request<FieldTypeMeta[]>("/api/meta/field-types"),
  workspaces: () => request<Workspace[]>("/api/workspaces"),
  createWorkspace: (input: { name: string; slug: string }) =>
    request<Workspace>("/api/workspaces", { method: "POST", body: JSON.stringify(input) }),
};
