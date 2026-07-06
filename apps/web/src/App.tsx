import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "./api";
import { signOut, useSession } from "./auth-client";
import AuthForm from "./AuthForm";

function useRealtimeInvalidation() {
  const queryClient = useQueryClient();
  const [events, setEvents] = useState<string[]>([]);

  useEffect(() => {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${location.host}/ws`);
    socket.onmessage = (message) => {
      try {
        const event = JSON.parse(message.data as string);
        setEvents((previous) => [...previous.slice(-9), `${event.scope} ${event.action}`]);
        queryClient.invalidateQueries({ queryKey: [event.scope] });
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => socket.close();
  }, [queryClient]);

  return events;
}

export default function App() {
  const session = useSession();
  if (session.isPending) {
    return <div className="p-8 text-gray-400">Loading…</div>;
  }
  if (!session.data) {
    return <AuthForm />;
  }
  return <Home userName={session.data.user.name || session.data.user.email} />;
}

function Home({ userName }: { userName: string }) {
  const queryClient = useQueryClient();
  const events = useRealtimeInvalidation();

  const health = useQuery({ queryKey: ["health"], queryFn: api.health });
  const fieldTypes = useQuery({ queryKey: ["field-types"], queryFn: api.fieldTypes });
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: api.workspaces });

  const [name, setName] = useState("");
  const createWorkspace = useMutation({
    mutationFn: api.createWorkspace,
    onSuccess: () => {
      setName("");
      queryClient.invalidateQueries({ queryKey: ["workspaces"] });
    },
  });

  return (
    <div className="mx-auto max-w-2xl p-8 font-sans">
      <header className="mb-8 flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Simitless</h1>
        <div className="flex items-baseline gap-3 text-sm">
          <span className="text-gray-500">{userName}</span>
          <button
            className="text-blue-600 hover:underline"
            type="button"
            onClick={() => {
              void signOut().then(() => queryClient.clear());
            }}
          >
            Sign out
          </button>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-sm ${
            health.data?.ok ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
          }`}
        >
          API {health.data?.ok ? "online" : health.isLoading ? "checking…" : "offline"}
        </span>
      </header>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">Workspaces</h2>
        <ul className="mb-4 divide-y rounded-lg border">
          {(workspaces.data ?? []).map((workspace) => (
            <li key={workspace.id} className="flex justify-between px-4 py-2">
              <span>{workspace.name}</span>
              <span className="text-gray-400">/{workspace.slug}</span>
            </li>
          ))}
          {workspaces.data?.length === 0 && (
            <li className="px-4 py-2 text-gray-400">No workspaces yet</li>
          )}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
            createWorkspace.mutate({ name: name.trim(), slug });
          }}
        >
          <input
            className="flex-1 rounded-lg border px-3 py-2"
            placeholder="New workspace name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            className="rounded-lg bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
            disabled={createWorkspace.isPending}
            type="submit"
          >
            Create
          </button>
        </form>
        {createWorkspace.isError && (
          <p className="mt-2 text-sm text-red-600">{String(createWorkspace.error)}</p>
        )}
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">Installed field types</h2>
        <div className="flex flex-wrap gap-2">
          {(fieldTypes.data ?? []).map((fieldType) => (
            <span key={fieldType.kind} className="rounded-full bg-gray-100 px-3 py-1 text-sm">
              {fieldType.name}
            </span>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Live events</h2>
        <ul className="text-sm text-gray-500">
          {events.length === 0 && <li>Waiting for events…</li>}
          {events.map((event, index) => (
            <li key={index}>{event}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
