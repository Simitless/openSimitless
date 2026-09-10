import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";

/**
 * Per-app SMTP settings (legacy app.smtp): lets the app send record emails
 * through the workspace's own mail server, as the acting user. Admin-only.
 */
export default function AppSmtpPanel({
  workspaceId,
  appId,
  defaultOpen = false,
}: {
  workspaceId: string;
  appId: string;
  defaultOpen?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const settings = useQuery({
    queryKey: ["applications", workspaceId, appId, "smtp"],
    queryFn: () => api.appSmtp(workspaceId, appId),
    enabled: open,
    retry: false,
  });

  const [host, setHost] = useState<string | null>(null);
  const [port, setPort] = useState<number | null>(null);
  const [user, setUser] = useState<string | null>(null);
  const [pass, setPass] = useState("");

  const save = useMutation({
    mutationFn: () =>
      api.setAppSmtp(workspaceId, appId, {
        host: (host ?? settings.data?.host ?? "").trim(),
        port: port ?? settings.data?.port ?? 587,
        user: user ?? settings.data?.user ?? "",
        pass,
      }),
    onSuccess: () => {
      setPass("");
      void queryClient.invalidateQueries({
        queryKey: ["applications", workspaceId, appId, "smtp"],
      });
    },
  });
  const test = useMutation({ mutationFn: () => api.testAppSmtp(workspaceId, appId) });

  return (
    <section className="rounded-lg border p-4">
      <button
        className="text-sm font-semibold uppercase tracking-wide text-gray-500 hover:text-gray-700"
        type="button"
        onClick={() => setOpen((previous) => !previous)}
      >
        {open ? "▾" : "▸"} Email (SMTP)
      </button>
      {open && settings.isError && (
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
          Only workspace admins can configure SMTP.
        </p>
      )}
      {open && settings.data && (
        <div className="mt-3">
          <p className="mb-2 text-sm text-gray-500">
            {settings.data.configured
              ? `Record emails are sent through ${settings.data.host} on your behalf (your name and address, with a copy to you).`
              : "Configure your own SMTP server to email records as yourself — CRM style. Without it, emails go through the platform sender."}
          </p>
          <form
            className="flex flex-wrap items-center gap-2 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <input
              className="rounded-lg border px-3 py-1.5"
              placeholder="smtp.example.com (empty = disable)"
              value={host ?? settings.data.host ?? ""}
              onChange={(event) => setHost(event.target.value)}
            />
            <input
              className="w-24 rounded-lg border px-3 py-1.5"
              type="number"
              min={1}
              max={65535}
              placeholder="587"
              value={port ?? settings.data.port ?? 587}
              onChange={(event) => setPort(event.target.valueAsNumber || 587)}
            />
            <input
              className="rounded-lg border px-3 py-1.5"
              placeholder="username"
              autoComplete="off"
              value={user ?? settings.data.user ?? ""}
              onChange={(event) => setUser(event.target.value)}
            />
            <input
              className="rounded-lg border px-3 py-1.5"
              type="password"
              autoComplete="new-password"
              placeholder={settings.data.hasPassword ? "•••••• (unchanged)" : "password"}
              value={pass}
              onChange={(event) => setPass(event.target.value)}
            />
            <button
              className="rounded-lg bg-gray-800 px-3 py-1.5 text-white disabled:opacity-50"
              disabled={save.isPending}
              type="submit"
            >
              Save
            </button>
            {settings.data.configured && (
              <button
                className="rounded-lg border px-3 py-1.5 disabled:opacity-50"
                disabled={test.isPending}
                type="button"
                onClick={() => test.mutate()}
              >
                {test.isPending ? "Testing…" : "Send test email to me"}
              </button>
            )}
          </form>
          {save.isSuccess && <p className="mt-2 text-sm text-green-700">Saved.</p>}
          {save.isError && <p className="mt-2 text-sm text-red-600">{save.error.message}</p>}
          {test.isSuccess && (
            <p className="mt-2 text-sm text-green-700">Test email sent — check your inbox.</p>
          )}
          {test.isError && <p className="mt-2 text-sm text-red-600">{test.error.message}</p>}
        </div>
      )}
    </section>
  );
}
