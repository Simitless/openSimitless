import { useEffect, useState } from "react";

/**
 * Wraps a field input with legacy-style field locking: focusing acquires the
 * lock (and renews it while focused), blurring releases it. When another user
 * holds it, a "🔒 Name" tag shows and the input is disabled (via <fieldset>).
 */
export default function LockableField({
  fieldId,
  holderId,
  holderName,
  myId,
  acquire,
  release,
  children,
}: {
  fieldId: string;
  holderId: string | undefined;
  holderName: string;
  myId: string | null;
  acquire: (fieldId: string) => void;
  release: (fieldId: string) => void;
  children: React.ReactNode;
}) {
  const heldByOther = Boolean(holderId) && holderId !== myId;
  const [focused, setFocused] = useState(false);

  // Renew the lock every 20s while the field is focused (TTL is 30s server-side).
  useEffect(() => {
    if (!focused || heldByOther) return;
    acquire(fieldId);
    const timer = window.setInterval(() => acquire(fieldId), 20_000);
    return () => window.clearInterval(timer);
  }, [focused, heldByOther, fieldId, acquire]);

  // Release on unmount if we still hold focus (blur may not fire on teardown).
  useEffect(() => {
    return () => {
      if (focused) release(fieldId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="relative"
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={() => {
        setFocused(false);
        release(fieldId);
      }}
    >
      {heldByOther && (
        <span className="mb-1 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-300">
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
