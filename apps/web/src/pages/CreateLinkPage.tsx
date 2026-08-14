import { useMutation, useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useState } from "react";
import { api } from "../api";
import EntryFormPanel from "../components/EntryFormPanel";
import PublicNotice from "../components/PublicNotice";

/**
 * B15 — public record-creation page (legacy `?createRecord=<secret>`):
 * anyone holding the secret URL can submit one kind of record. No session,
 * no app access — the link IS the authorisation, and it only writes.
 *
 * `?embed=1` (set by the iframe snippet `EmbedSnippet` generates) drops the
 * full-page max-width/padding, which only makes sense at document scale —
 * a maker embedding this form in a narrow iframe on their own site doesn't
 * want it centered with wide margins.
 */
export default function CreateLinkPage() {
  const { workspaceId, secret } = useParams({ from: "/create/$workspaceId/$secret" });
  const [done, setDone] = useState(false);
  const embed =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("embed") === "1";

  const meta = useQuery({
    queryKey: ["create-link", workspaceId, secret],
    queryFn: () => api.createLinkMeta(workspaceId, secret),
    retry: false,
  });
  const submit = useMutation({
    mutationFn: (data: Record<string, unknown>) => api.createLinkSubmit(workspaceId, secret, data),
    onSuccess: () => setDone(true),
  });

  if (meta.isError)
    return (
      <PublicNotice>
        This form is not available. The link may have been revoked, or the address may be
        incomplete.
      </PublicNotice>
    );
  if (!meta.data)
    return <p className="mx-auto mt-24 max-w-md text-center text-gray-400">Loading…</p>;

  return (
    <div className={embed ? "px-3 py-3 font-sans" : "mx-auto max-w-2xl px-4 py-10 font-sans"}>
      <h1 className="mb-1 text-xl font-bold">New {meta.data.tableName}</h1>
      <p className="mb-4 text-sm text-gray-500">
        Fill in the form below — your submission goes straight into the workspace.
      </p>
      {done ? (
        <div className="rounded-lg border bg-green-50 p-6 text-center">
          <p className="mb-2 text-2xl">✅</p>
          <p className="text-sm text-green-800">Thank you — your submission was recorded.</p>
          <button
            className="mt-3 text-sm text-blue-600 hover:underline"
            type="button"
            onClick={() => {
              setDone(false);
              submit.reset();
            }}
          >
            Submit another
          </button>
        </div>
      ) : (
        <EntryFormPanel
          fields={meta.data.fields}
          initial={{}}
          pending={submit.isPending}
          error={submit.error}
          onSave={(data) => submit.mutate(data)}
          onCancel={() => window.history.back()}
        />
      )}
    </div>
  );
}
