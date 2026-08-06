import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { api } from "../api";

/**
 * B32 — a way in to `/invitations`, shown only when there is something there.
 *
 * Permanent chrome for a thing that is empty most of the time is just noise,
 * and an invitation is the opposite of routine: it appears rarely and wants
 * answering. So this renders nothing until one is waiting, and then says how
 * many, which is also the prompt that the screen exists at all.
 */
export default function InvitationsLink() {
  const invitations = useQuery({
    queryKey: ["invitations", "mine"],
    queryFn: () => api.myInvitations(),
    // A quiet background refresh: an invitation that arrives while the app is
    // open should surface without a reload, but it is not worth polling hard.
    staleTime: 60_000,
  });
  const count = invitations.data?.length ?? 0;
  if (count === 0) return null;

  return (
    <Link
      to="/invitations"
      className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700 hover:underline dark:bg-blue-900/40 dark:text-blue-200"
      data-testid="invitations-link"
    >
      {count === 1 ? "1 invitation" : `${count} invitations`}
    </Link>
  );
}
