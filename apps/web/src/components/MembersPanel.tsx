import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api";
import { useT } from "../i18n";
import { Avatar } from "./Avatar";
import SettingsSection from "./SettingsSection";

const ASSIGNABLE_ROLES = ["viewer", "member", "admin", "owner"] as const;

export default function MembersPanel({
  workspaceId,
  myRole = "member",
  myUserId,
}: {
  workspaceId: string;
  /** Current user's role; drives which management controls render. */
  myRole?: string;
  myUserId?: string;
}) {
  const queryClient = useQueryClient();
  const t = useT();
  const isAdmin = myRole === "admin" || myRole === "owner";
  const isOwner = myRole === "owner";
  const roleOptions = ASSIGNABLE_ROLES.filter((role) => role !== "owner" || isOwner);

  const members = useQuery({
    queryKey: ["workspaces", workspaceId, "members"],
    queryFn: () => api.members(workspaceId),
  });
  // M56: custom roles available to assign (only when the workspace defines any).
  const customRoles = useQuery({
    queryKey: ["workspaces", workspaceId, "roles"],
    queryFn: () => api.customRoles(workspaceId),
    enabled: isAdmin,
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
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId] });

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
  const setMemberRole = useMutation({
    mutationFn: ({ userId, role: nextRole }: { userId: string; role: string }) =>
      api.setMemberRole(workspaceId, userId, nextRole),
    onSuccess: () => void invalidate(),
  });
  const removeMember = useMutation({
    mutationFn: (userId: string) => api.removeMember(workspaceId, userId),
    onSuccess: () => void invalidate(),
  });
  const setCustomRole = useMutation({
    mutationFn: ({ userId, customRoleId }: { userId: string; customRoleId: string | null }) =>
      api.setMemberCustomRole(workspaceId, userId, customRoleId),
    onSuccess: () => void invalidate(),
  });

  return (
    <SettingsSection title={t("members.title")} defaultOpen>
      <ul className="mb-4 divide-y text-sm">
        {(members.data ?? []).map((member) => {
          const self = member.userId === myUserId;
          // Admins manage non-owners; owners manage everyone.
          const canManage = isAdmin && !self && (member.role !== "owner" || isOwner);
          return (
            <li key={member.userId} className="flex items-center justify-between py-2">
              <span className="flex items-center gap-2">
                <Avatar name={member.name} email={member.email} image={member.image} size={24} />
                <span
                  className={`size-2 rounded-full ${online.has(member.userId) ? "bg-green-500" : "bg-gray-200"}`}
                  title={online.has(member.userId) ? t("members.online") : t("members.offline")}
                />
                {member.name || member.email}
                {self && (
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {t("members.you")}
                  </span>
                )}
                <span className="text-gray-500 dark:text-gray-400">{member.email}</span>
              </span>
              <span className="flex items-center gap-2">
                {canManage ? (
                  <select
                    className="rounded-lg border px-2 py-1 text-sm"
                    aria-label={t("members.roleForLabel")}
                    value={member.role}
                    onChange={(event) =>
                      setMemberRole.mutate({ userId: member.userId, role: event.target.value })
                    }
                  >
                    {roleOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                    {!roleOptions.includes(member.role as (typeof roleOptions)[number]) && (
                      <option value={member.role}>{member.role}</option>
                    )}
                  </select>
                ) : (
                  <span className="text-gray-500 dark:text-gray-400">{member.role}</span>
                )}
                {canManage && (customRoles.data ?? []).length > 0 && (
                  <select
                    className="rounded-lg border px-2 py-1 text-sm"
                    title="Custom role (extra capabilities)"
                    value={member.customRoleId ?? ""}
                    onChange={(event) =>
                      setCustomRole.mutate({
                        userId: member.userId,
                        customRoleId: event.target.value || null,
                      })
                    }
                  >
                    <option value="">— no custom role —</option>
                    {(customRoles.data ?? []).map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                )}
                {(canManage || self) && (
                  <button
                    className="text-red-600 dark:text-red-400 hover:underline"
                    type="button"
                    onClick={() => {
                      const label = self
                        ? t("members.leaveConfirm")
                        : t("members.removeConfirm", { name: member.name || member.email });
                      if (window.confirm(label)) removeMember.mutate(member.userId);
                    }}
                  >
                    {self ? t("members.leave") : t("members.remove")}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {setMemberRole.isError && (
        <p className="mb-2 text-sm text-red-600">{setMemberRole.error.message}</p>
      )}
      {removeMember.isError && (
        <p className="mb-2 text-sm text-red-600">{removeMember.error.message}</p>
      )}

      {(invitations.data ?? []).length > 0 && (
        <>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {t("members.pending")}
          </h4>
          <ul className="mb-4 divide-y text-sm">
            {(invitations.data ?? []).map((invitation) => (
              <li key={invitation.id} className="flex justify-between py-2">
                <span>
                  {invitation.email}
                  <span className="ml-2 text-gray-500 dark:text-gray-400">{invitation.role}</span>
                </span>
                {isAdmin && (
                  <button
                    className="text-red-600 dark:text-red-400 hover:underline"
                    type="button"
                    onClick={() => revoke.mutate(invitation.id)}
                  >
                    {t("members.revoke")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {isAdmin && (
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
            aria-label={t("members.roleForInviteLabel")}
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            {roleOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <button
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm text-white disabled:opacity-50"
            disabled={invite.isPending}
            type="submit"
          >
            {t("members.invite")}
          </button>
        </form>
      )}
      {invite.isError && <p className="mt-2 text-sm text-red-600">{invite.error.message}</p>}
    </SettingsSection>
  );
}
