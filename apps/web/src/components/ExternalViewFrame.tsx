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
 */

interface ExternalViewFrameProps {
  url: string;
  /** Shown as the iframe title — the accessible name of the region. */
  name: string;
  entries: { id: string; data: Record<string, unknown> }[];
  fields: TypeNode[];
  config: Record<string, unknown>;
}

const PROTOCOL = "simitless-view";
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 4000;

export function ExternalViewFrame({ url, name, entries, fields, config }: ExternalViewFrameProps) {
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
  }>({ entries: [], fields: [], config: {} });
  payloadRef.current = {
    entries: entries.map((entry) => ({ id: entry.id, data: entry.data })),
    fields: fields.map((field) => ({
      id: field.id,
      kind: field.kind,
      name: field.name,
      config: field.config ?? {},
    })),
    config,
  };

  const push = () => {
    portRef.current?.postMessage({ type: "data", data: payloadRef.current });
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: the handshake is keyed by the frame's URL; data rides the port via payloadRef
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let cancelled = false;
    const handshake = () => {
      if (cancelled || !frame.contentWindow) return;
      const channel = new MessageChannel();
      portRef.current?.close();
      portRef.current = channel.port1;
      channel.port1.onmessage = (event: MessageEvent) => {
        const message = event.data as { type?: string; height?: number } | null;
        if (message?.type === "ready") {
          setReady(true);
          push();
        } else if (message?.type === "resize" && typeof message.height === "number") {
          setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(message.height))));
        }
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
  }, [entries, fields, config, ready]);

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
