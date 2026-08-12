import { useEffect, useRef, useState } from "react";
import type { TypeNode } from "../api";

/**
 * B42 — the host side of an external (runtime-installed) view.
 *
 * The third-party page runs in `sandbox="allow-scripts"`: an opaque origin,
 * no cookies, no storage, no popups, no way to navigate the app. That choice
 * costs us `postMessage` origin checks — a sandboxed frame's origin is the
 * literal string "null", which everyone shares — so the channel is a
 * MessageChannel port handed over at load instead: a capability object,
 * unforgeable, and dead the moment the document that received it goes away.
 * The handshake message itself carries no data, only the port; everything
 * after flows through the port to whichever document we handed it to.
 *
 * What crosses the bridge is exactly a built-in view's diet — the entries,
 * fields and config this member's client already holds. No token ever
 * crosses: the page cannot reach the API, and everything it will ever see
 * is what the host pushes.
 *
 * **P2 — the frame may also write, if it said so.** `canWrite` comes from
 * the installed manifest snapshot — what the admin reviewed, not what the
 * page claims today; a write arriving from a frame without it is dropped
 * with a refusal, so a page cannot acquire the power by asking for it at
 * runtime. What it CAN do is exactly what the member could do by hand:
 * the write is the same client call the built-in views make, so field ACL,
 * data-quality rules, period locks, aggregate invariants and quotas all
 * apply, and the frame never learns anything a refusal did not already tell
 * the member. It cannot name a table, an app or a workspace — those come
 * from this mount — and it cannot delete, which is deliberate: an
 * irreversible act needs an affordance the host draws, not one a third
 * party can trigger silently.
 */

interface ExternalViewFrameProps {
  url: string;
  /** Shown as the iframe title — the accessible name of the region. */
  name: string;
  entries: { id: string; data: Record<string, unknown> }[];
  fields: TypeNode[];
  config: Record<string, unknown>;
  /**
   * The installed manifest declared `write` on this view. Not a permission
   * answer — whether this member may edit is the server's to give, exactly
   * as it is for a built-in view's own gestures.
   */
  canWrite?: boolean;
  /** Write one record's fields. Rejects with the server's message. */
  onPatch?: (entryId: string, data: Record<string, unknown>) => Promise<void>;
  /** Add a record to the table being viewed. Resolves with its id. */
  onCreate?: (data: Record<string, unknown>) => Promise<{ id: string }>;
}

const PROTOCOL = "simitless-view";
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 4000;

export function ExternalViewFrame({
  url,
  name,
  entries,
  fields,
  config,
  canWrite = false,
  onPatch,
  onCreate,
}: ExternalViewFrameProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const portRef = useRef<MessagePort | null>(null);
  const [height, setHeight] = useState(360);
  const [ready, setReady] = useState(false);

  // The data the frame should currently be showing, kept in a ref so the
  // load-handshake effect (keyed by url alone) can send the LATEST data
  // without re-running the handshake on every edit. Mapped down to the wire
  // shape — the SDK's ExternalViewData — rather than forwarding TypeNode.
  const payloadRef = useRef<{
    entries: { id: string; data: Record<string, unknown> }[];
    fields: { id: string; kind: string; name: string; config: Record<string, unknown> }[];
    config: Record<string, unknown>;
    canWrite: boolean;
  }>({ entries: [], fields: [], config: {}, canWrite: false });
  payloadRef.current = {
    entries: entries.map((entry) => ({ id: entry.id, data: entry.data })),
    fields: fields.map((field) => ({
      id: field.id,
      kind: field.kind,
      name: field.name,
      config: field.config ?? {},
    })),
    config,
    canWrite,
  };

  // The write handlers change identity on every render (they close over
  // mutations), so the handshake effect reads them through a ref rather than
  // depending on them — a re-handshake would drop the frame's port and make
  // it repaint from scratch on every keystroke elsewhere on the page.
  const writeRef = useRef({ canWrite, onPatch, onCreate });
  writeRef.current = { canWrite, onPatch, onCreate };

  const push = () => {
    portRef.current?.postMessage({ type: "data", data: payloadRef.current });
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: the handshake is keyed by the frame's URL; data and write handlers ride refs
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let cancelled = false;
    const handshake = () => {
      if (cancelled || !frame.contentWindow) return;
      const channel = new MessageChannel();
      portRef.current?.close();
      portRef.current = channel.port1;
      const port = channel.port1;

      const settle = (requestId: unknown, result: { ok: boolean; id?: string; error?: string }) => {
        if (typeof requestId !== "number") return;
        port.postMessage({ type: "result", requestId, ...result });
      };

      port.onmessage = (event: MessageEvent) => {
        const message = event.data as {
          type?: string;
          height?: number;
          requestId?: number;
          entryId?: string;
          data?: Record<string, unknown>;
        } | null;
        if (message?.type === "ready") {
          setReady(true);
          push();
          return;
        }
        if (message?.type === "resize" && typeof message.height === "number") {
          setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(message.height))));
          return;
        }
        if (message?.type !== "patch" && message?.type !== "create") return;

        // The capability is read from the host's own state, never from the
        // message — a frame asking to write is not a frame allowed to.
        const { canWrite: allowed, onPatch: patch, onCreate: create } = writeRef.current;
        if (!allowed) {
          settle(message.requestId, { ok: false, error: "this view may not write records" });
          return;
        }
        const data = isPlainRecord(message.data) ? message.data : null;
        if (!data) {
          settle(message.requestId, { ok: false, error: "data must be an object of field values" });
          return;
        }
        if (message.type === "patch") {
          if (!message.entryId || !patch) {
            settle(message.requestId, { ok: false, error: "no such record" });
            return;
          }
          patch(message.entryId, data)
            .then(() => settle(message.requestId, { ok: true }))
            .catch((error: Error) =>
              settle(message.requestId, { ok: false, error: error.message }),
            );
          return;
        }
        if (!create) {
          settle(message.requestId, { ok: false, error: "this view may not write records" });
          return;
        }
        create(data)
          .then((created) => settle(message.requestId, { ok: true, id: created.id }))
          .catch((error: Error) => settle(message.requestId, { ok: false, error: error.message }));
      };

      // targetOrigin "*" is deliberate and safe HERE ONLY: a sandboxed frame's
      // origin is "null" (untargetable), the message carries nothing but the
      // port, and the window reference itself addresses the delivery.
      frame.contentWindow.postMessage({ protocol: PROTOCOL, type: "connect" }, "*", [
        channel.port2,
      ]);
    };
    frame.addEventListener("load", handshake);
    return () => {
      cancelled = true;
      frame.removeEventListener("load", handshake);
      portRef.current?.close();
      portRef.current = null;
    };
  }, [url]);

  // Re-push whenever what the frame should show changes (edits, filters,
  // paging). Before "ready" the push is a no-op; the handshake sends first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: push reads payloadRef, refreshed synchronously above
  useEffect(() => {
    if (ready) push();
  }, [entries, fields, config, canWrite, ready]);

  return (
    <div data-testid="external-view">
      <iframe
        ref={frameRef}
        src={url}
        title={name}
        sandbox="allow-scripts"
        className="w-full rounded-lg border bg-white dark:bg-gray-950"
        style={{ height: `${height}px` }}
      />
    </div>
  );
}

/**
 * A write body has to be an object of field values. An array would pass a
 * bare `typeof === "object"` and reach the API as one, where it would either
 * be rejected confusingly or — worse — silently write nothing.
 */
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
