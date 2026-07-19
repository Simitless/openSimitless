import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { api } from "../api";

export default function InvitePage() {
  const { token } = useParams({ from: "/invite/$token" });
  const navigate = useNavigate();

  const info = useQuery({
    queryKey: ["invitations", token],
    queryFn: () => api.invitationInfo(token),
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => api.acceptInvitation(token),
    onSuccess: (result) =>
      void navigate({ to: "/w/$workspaceId", params: { workspaceId: result.workspaceId } }),
  });

  return (
    <div className="mx-auto mt-24 max-w-sm rounded-xl border p-8 text-center">
      {info.isLoading && <p className="text-gray-400">Loading invitation…</p>}
      {info.isError && <p className="text-red-600">{info.error.message}</p>}
      {info.data && (
        <>
          <h2 className="mb-2 text-xl font-bold">Join {info.data.workspaceName}</h2>
          <p className="mb-6 text-sm text-gray-500">
            You've been invited as <strong>{info.data.role}</strong>.
          </p>
          <button
            className="rounded-lg bg-blue-600 px-6 py-2 text-white disabled:opacity-50"
            disabled={accept.isPending}
            type="button"
            onClick={() => accept.mutate()}
          >
            Accept invitation
          </button>
          {accept.isError && <p className="mt-3 text-sm text-red-600">{accept.error.message}</p>}
        </>
      )}
    </div>
  );
}
