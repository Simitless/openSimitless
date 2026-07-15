import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";

export default function MembersPanel({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
  });
  const invitations = useQuery({
    queryKey: ["workspaces", workspaceId, "invitations"],
    queryFn: () => api.invitations(workspaceId),
  });
  const presence = useQuery({
    queryKey: ["presence", workspaceId],
    queryFn: () => api.presence(workspaceId),
    refetchInterval: 60_000,
  });
  const online = new Set(presence.data?.online ?? []);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId] });

  const invite = useMutation({
    mutationFn: () => api.invite(workspaceId, { email: email.trim(), role }),
    onSuccess: () => {
      setEmail("");
      void invalidate();
    },
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) => api.revokeInvitation(workspaceId, invitationId),
    onSuccess: () => void invalidate(),
  });

  return (
    <div className="mt-8 rounded-lg border p-4">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Members</h3>
      <ul className="mb-4 divide-y text-sm">
        {(members.data ?? []).map((member) => (
          <li key={member.userId} className="flex justify-between py-2">
            <span className="flex items-center gap-2">
              <span
                className={`size-2 rounded-full ${online.has(member.userId) ? "bg-green-500" : "bg-gray-200"}`}
                title={online.has(member.userId) ? "online" : "offline"}
              />
              {member.name || member.email}
              <span className="text-gray-400">{member.email}</span>
            </span>
            <span className="text-gray-400">{member.role}</span>
          </li>
        ))}
      </ul>

      {(invitations.data ?? []).length > 0 && (
        <>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
            Pending invitations
          </h4>
          <ul className="mb-4 divide-y text-sm">
            {(invitations.data ?? []).map((invitation) => (
              <li key={invitation.id} className="flex justify-between py-2">
                <span>
                  {invitation.email}
                  <span className="ml-2 text-gray-400">{invitation.role}</span>
                </span>
                <button
                  className="text-red-500 hover:underline"
                  type="button"
                  onClick={() => revoke.mutate(invitation.id)}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (email.trim()) invite.mutate();
        }}
      >
        <input
          className="flex-1 rounded-lg border px-3 py-1.5 text-sm"
          type="email"
          placeholder="email@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <select
          className="rounded-lg border px-2 py-1.5 text-sm"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          <option value="member">member</option>
          <option value="owner">owner</option>
        </select>
        <button
          className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
          disabled={invite.isPending}
          type="submit"
        >
          Invite
        </button>
      </form>
      {invite.isError && <p className="mt-2 text-sm text-red-600">{invite.error.message}</p>}
    </div>
  );
}
