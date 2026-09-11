import { createContext, type ReactNode, useContext } from "react";
import { authClient } from "../auth-client";
import { type CaptureApi, useCaptures } from "./useCaptures";

/**
 * One queue for the whole application.
 *
 * A context rather than a hook each surface calls, and that is a correctness
 * requirement rather than tidiness: two `useCaptures` instances would each hold
 * their own copy of the list and each write the *whole* list back to
 * IndexedDB, so whichever rendered last would erase the other's captures. The
 * records area shows the panel and the table takes the captures — two
 * components, one queue, necessarily.
 *
 * Mounted at the root so the drain on reconnect runs wherever somebody happens
 * to be: a capture made on a table screen must still go through if the person
 * has since navigated to their account settings.
 */

const CaptureContext = createContext<CaptureApi | null>(null);

export function CaptureProvider({ children }: { children: ReactNode }) {
  const session = authClient.useSession();
  const captures = useCaptures(session.data?.user.id ?? null);
  return <CaptureContext.Provider value={captures}>{children}</CaptureContext.Provider>;
}

/**
 * The queue, or `null` outside the provider.
 *
 * Nullable rather than throwing, because a plugin's view is rendered inside a
 * sandboxed frame with its own React root (B42) and has no provider above it.
 * A surface that finds nothing here falls back to requiring a connection,
 * which is what it did before this existed.
 */
export function useCaptureApi(): CaptureApi | null {
  return useContext(CaptureContext);
}
