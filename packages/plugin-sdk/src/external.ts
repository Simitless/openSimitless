/**
 * B42 — the plugin-author side of an external (runtime-installed) view.
 *
 * An external view is an ordinary web page, hosted anywhere, rendered by the
 * platform inside `<iframe sandbox="allow-scripts">`. That sandbox is the
 * point: the page has an opaque origin (no cookies, no storage identity, no
 * way to be told apart from any other frame), so the ONE trustworthy channel
 * left is a MessageChannel port handed over at load — a capability object,
 * unforgeable and bound to the document that received it. If the frame
 * navigates away, the port dies with the document; no `postMessage` origin
 * check could give that guarantee, because a sandboxed frame's origin is the
 * string "null" for everyone.
 *
 * Deliberately React-free and dependency-free: a plugin author should be able
 * to write `<script type="module">` on a plain HTML page, call
 * `connectSimitlessView`, and paint. The host pushes data; it never grants
 * the page a token, and the page cannot reach the API — everything it will
 * ever see arrives through `onData`.
 */

/** What the host pushes — the same shapes a built-in view receives. */
export interface ExternalViewData {
  entries: {
    id: string;
    data: Record<string, unknown>;
    createdAt?: string;
    updatedAt?: string;
  }[];
  fields: { id: string; kind: string; name: string; config: Record<string, unknown> }[];
  /** The perspective's stored view config. */
  config: Record<string, unknown>;
}

export interface SimitlessViewConnection {
  /** Ask the host to grow/shrink the iframe (clamped host-side). */
  resize: (heightPx: number) => void;
}

const PROTOCOL = "simitless-view";

/**
 * Wire the page to its host. Call once; `onData` fires on load and again on
 * every change (edits, filters, paging) — repaint from scratch each time and
 * the view can never show stale rows.
 */
export function connectSimitlessView(
  onData: (data: ExternalViewData) => void,
): SimitlessViewConnection {
  let port: MessagePort | null = null;
  const pending: number[] = [];

  window.addEventListener("message", (event: MessageEvent) => {
    const message = event.data as { protocol?: string; type?: string } | null;
    if (!message || message.protocol !== PROTOCOL || message.type !== "connect") return;
    const offered = event.ports[0];
    if (!offered) return;
    // A second "connect" (host re-mounted) replaces the port — the old one's
    // counterpart is gone, so holding onto it would only hold onto silence.
    port = offered;
    port.onmessage = (portEvent: MessageEvent) => {
      const payload = portEvent.data as { type?: string; data?: ExternalViewData } | null;
      if (payload?.type === "data" && payload.data) onData(payload.data);
    };
    port.postMessage({ type: "ready" });
    for (const height of pending.splice(0)) port.postMessage({ type: "resize", height });
  });

  return {
    resize(heightPx: number) {
      if (port) port.postMessage({ type: "resize", height: heightPx });
      // Resize called before the handshake (a page measuring itself at
      // parse time) queues rather than vanishing.
      else pending.push(heightPx);
    },
  };
}
