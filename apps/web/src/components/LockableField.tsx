import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";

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
 *
 * B47 — and an admin can take the claim away (a form left open over lunch
 * holds its drafted field indefinitely, since `holdOpen` keeps renewing).
 * When that happens this component has to NOTICE, because locks are advisory:
 * a claim silently re-acquired on the next renewal would undo the admin's
 * action, and a draft still sitting in the form would land on top of whoever
 * picked the field up next. `onRevoked` is how it tells the form to drop that
 * field's draft — the change is lost, deliberately and visibly, which is the
 * honest outcome when somebody with authority decides the field must be free.
 */
export default function LockableField({
  fieldId,
  holderId,
  holderName,
  myId,
  confirmed,
  acquire,
  release,
  holdOpen = false,
  onRevoked,
  children,
}: {
  fieldId: string;
  holderId: string | undefined;
  holderName: string;
  myId: string | null;
  /** This session claimed it and has not given it back. */
  confirmed: boolean;
  acquire: (fieldId: string) => void;
  release: (fieldId: string) => void;
  /** Keep the claim while this session holds an uncommitted draft. */
  holdOpen?: boolean;
  /** Called once when this session's claim is taken while it held a draft. */
  onRevoked?: (fieldId: string) => void;
  children: React.ReactNode;
}) {
  const t = useT();
  const heldByOther = Boolean(holderId) && holderId !== myId;
  const [focused, setFocused] = useState(false);
  const [revoked, setRevoked] = useState(false);

  /**
   * Did this session's claim disappear out from under it?
   *
   * "No holder" alone cannot mean revoked — that is also the state before the
   * first acquire lands, and after this session's own release. So the claim
   * has to be one it made and kept (`confirmed`), and to have been OBSERVED as
   * ours since; only then does it stopping being ours mean somebody took it.
   */
  const observedMine = useRef(false);
  useEffect(() => {
    if (!confirmed) {
      observedMine.current = false;
      return;
    }
    if (myId && holderId === myId) {
      observedMine.current = true;
      return;
    }
    if (observedMine.current && holdOpen && holderId !== myId) {
      observedMine.current = false;
      setRevoked(true);
      onRevoked?.(fieldId);
    }
  }, [confirmed, holderId, myId, holdOpen, fieldId, onRevoked]);

  // Renew the lock every 20s while the field is focused OR drafted (TTL is
  // 30s server-side). `acquire` has a stable identity, so this effect runs on
  // claim changes only, not on every render.
  // A revoked claim is not renewed: re-acquiring on the next tick would undo
  // the admin's release. Focusing again clears it — that is a fresh, deliberate
  // intent to take the field, which nothing should stand in the way of.
  const claimed = (focused || holdOpen) && !revoked;
  useEffect(() => {
    if (!claimed || heldByOther) return;
    acquire(fieldId);
    const timer = window.setInterval(() => acquire(fieldId), 20_000);
    return () => window.clearInterval(timer);
  }, [claimed, heldByOther, fieldId, acquire]);

  // Let go the moment the claim ends, whatever ended it.
  //
  // This used to happen in the blur handler alone, guarded by `!holdOpen`: a
  // drafted field kept its claim across blur and gave it up when the editor
  // unmounted, after the Save. That left one path with nobody to release —
  // a draft that stops being a draft while the form is still open — and
  // since B82 that is the ordinary path: the field is left, its edit saves a
  // moment later, `holdOpen` drops, and the claim sat there for its full TTL
  // on a field nobody was in. Watching the claim itself covers blur, a save
  // landing, and whatever else comes to end one.
  //
  // Not after a revocation: that claim was taken away, may already be
  // somebody else's, and is not this session's to release.
  const wasClaimed = useRef(false);
  useEffect(() => {
    if (wasClaimed.current && !claimed && !revoked) release(fieldId);
    wasClaimed.current = claimed;
  }, [claimed, revoked, fieldId, release]);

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
      onFocusCapture={() => {
        setRevoked(false);
        setFocused(true);
      }}
      // A drafted field keeps its claim across blur (`holdOpen`); the effect
      // above releases it when the draft is saved or the claim otherwise ends.
      onBlurCapture={() => setFocused(false)}
    >
      {revoked && !heldByOther && (
        <span
          className="mb-1 inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-300"
          data-testid="field-revoked"
        >
          ⚠ {t("locks.revoked")}
        </span>
      )}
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
