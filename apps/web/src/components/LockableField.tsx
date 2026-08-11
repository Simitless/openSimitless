import { useEffect, useRef, useState } from "react";

/**
 * Wraps a field input with legacy-style field locking: focusing acquires the
 * lock (and renews it while focused), blurring releases it. When another user
 * holds it, a "🔒 Name" tag shows and the input is disabled (via <fieldset>).
 *
 * B44 — `holdOpen` extends the claim past blur. Legacy could release at blur
 * because blur WAS commit; a draft form's blur is not — the edit is still
 * pending, invisibly, until Save. A touched field therefore stays locked (and
 * renewed) until the editor unmounts, so what other people's screens say
 * ("free") never disagrees with what is about to happen to the value. Save
 * commits BEFORE the editor closes, so the release always follows the write.
 */
export default function LockableField({
  fieldId,
  holderId,
  holderName,
  myId,
  acquire,
  release,
  holdOpen = false,
  children,
}: {
  fieldId: string;
  holderId: string | undefined;
  holderName: string;
  myId: string | null;
  acquire: (fieldId: string) => void;
  release: (fieldId: string) => void;
  /** Keep the claim while this session holds an uncommitted draft. */
  holdOpen?: boolean;
  children: React.ReactNode;
}) {
  const heldByOther = Boolean(holderId) && holderId !== myId;
  const [focused, setFocused] = useState(false);

  // Renew the lock every 20s while the field is focused OR drafted (TTL is
  // 30s server-side). `acquire` has a stable identity, so this effect runs on
  // claim changes only, not on every render.
  const claimed = focused || holdOpen;
  useEffect(() => {
    if (!claimed || heldByOther) return;
    acquire(fieldId);
    const timer = window.setInterval(() => acquire(fieldId), 20_000);
    return () => window.clearInterval(timer);
  }, [claimed, heldByOther, fieldId, acquire]);

  // Release on unmount if we still hold focus (blur may not fire on teardown).
  // Track `focused` through a ref so the cleanup sees the latest value — an
  // empty-dep cleanup would close over the first render's `focused` (always
  // false), making release-on-unmount a no-op and leaving the lock held the
  // full TTL after a save/cancel.
  const claimedRef = useRef(false);
  useEffect(() => {
    claimedRef.current = claimed;
  }, [claimed]);
  useEffect(() => {
    return () => {
      if (claimedRef.current) release(fieldId);
    };
  }, [fieldId, release]);

  return (
    <div
      className="relative"
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={() => {
        setFocused(false);
        // A drafted field keeps its claim across blur — the release happens
        // when the editor unmounts (save or cancel), after any commit.
        if (!holdOpen) release(fieldId);
      }}
    >
      {heldByOther && (
        <span
          className="mb-1 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300"
          data-testid="field-locked"
        >
          🔒 {holderName}
        </span>
      )}
      <fieldset
        disabled={heldByOther}
        className={`m-0 min-w-0 border-0 p-0 ${heldByOther ? "opacity-60" : ""}`}
      >
        {children}
      </fieldset>
    </div>
  );
}
