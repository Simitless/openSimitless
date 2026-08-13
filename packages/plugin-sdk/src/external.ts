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
  /**
   * P2 — whether the host will forward `patchEntry`/`createEntry` at all.
   *
   * True when the installed manifest declared `write` on this view. Read it
   * rather than assuming from the manifest you shipped: an admin installs a
   * snapshot, and the workspace running your page may be on an older one.
   *
   * It is not a permission answer. Whether this particular member may edit
   * is the server's to give, exactly as it is for the built-in views — a
   * viewer's write is refused there, and the rejection carries the reason.
   */
  canWrite: boolean;
}

export interface SimitlessViewConnection {
  /** Ask the host to grow/shrink the iframe (clamped host-side). */
  resize: (heightPx: number) => void;
  /**
   * P2 — write fields on one existing record of the table being viewed.
   *
   * `data` is keyed by field id; only the keys present are written, so this
   * cannot blank a field it does not mention. The table, app and workspace
   * come from the host's own mount — a view cannot name a record outside
   * what it was handed. Rejects if the host refuses (no declared `write`,
   * no permission, a validation or period-lock refusal from the server);
   * the message is the server's, safe to show.
   */
  patchEntry: (entryId: string, data: Record<string, unknown>) => Promise<void>;
  /** P2 — add a record to the table being viewed. Resolves with its id. */
  createEntry: (data: Record<string, unknown>) => Promise<{ id: string }>;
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

  /**
   * P1's protocol was push-only, so a message needed no identity. A write
   * has an outcome, and an outcome has to find its caller — hence a counter
   * and a table of settlers. The host echoes the id back untouched; nothing
   * else correlates, because nothing else can (the port has one peer, and
   * order is not a promise once the host awaits the network).
   */
  let nextRequestId = 0;
  const inFlight = new Map<
    number,
    { resolve: (value: { id?: string }) => void; reject: (error: Error) => void }
  >();

  const request = (type: string, body: Record<string, unknown>): Promise<{ id?: string }> =>
    new Promise((resolve, reject) => {
      if (!port) {
        reject(new Error("not connected"));
        return;
      }
      const requestId = ++nextRequestId;
      inFlight.set(requestId, { resolve, reject });
      port.postMessage({ type, requestId, ...body });
    });

  window.addEventListener("message", (event: MessageEvent) => {
    const message = event.data as { protocol?: string; type?: string } | null;
    if (!message || message.protocol !== PROTOCOL || message.type !== "connect") return;
    const offered = event.ports[0];
    if (!offered) return;
    // A second "connect" (host re-mounted) replaces the port — the old one's
    // counterpart is gone, so holding onto it would only hold onto silence.
    // Anything still in flight on it will never be answered, so it is
    // rejected here rather than left as a promise that hangs forever.
    for (const settler of inFlight.values()) settler.reject(new Error("reconnected"));
    inFlight.clear();
    port = offered;
    port.onmessage = (portEvent: MessageEvent) => {
      const payload = portEvent.data as {
        type?: string;
        data?: ExternalViewData;
        requestId?: number;
        ok?: boolean;
        id?: string;
        error?: string;
      } | null;
      if (payload?.type === "data" && payload.data) {
        onData(payload.data);
        return;
      }
      if (payload?.type === "result" && typeof payload.requestId === "number") {
        const settler = inFlight.get(payload.requestId);
        if (!settler) return;
        inFlight.delete(payload.requestId);
        if (payload.ok) settler.resolve({ id: payload.id });
        else settler.reject(new Error(payload.error || "refused"));
      }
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
    async patchEntry(entryId: string, data: Record<string, unknown>) {
      await request("patch", { entryId, data });
    },
    async createEntry(data: Record<string, unknown>) {
      const result = await request("create", { data });
      return { id: result.id ?? "" };
    },
  };
}

// ---- P2: an external editor for a built-in field kind ----------------------

/** What the host pushes to a widget frame on load and on every change. */
export interface ExternalWidgetData {
  /** The current value, in the BASE field kind's shape. */
  value: unknown;
  /** The field's stored config — options, bounds, whatever the kind defines. */
  config: Record<string, unknown>;
  fieldName: string;
  /** The base kind whose value shape this widget must keep producing. */
  kind: string;
  /** True on a read-only form, or when a colleague holds the field's lock. */
  readOnly: boolean;
}

export interface SimitlessWidgetConnection {
  resize: (heightPx: number) => void;
  /**
   * Hand a new value back to the form. It is a DRAFT, exactly like typing in
   * the built-in input: nothing is written until the member saves, and the
   * value goes through the base kind's server-side validation then. A widget
   * that produces a shape the base kind rejects fails at save with the
   * ordinary validation message — which is why a widget declares the kinds
   * it stands in for rather than claiming to be a kind of its own.
   */
  setValue: (value: unknown) => void;
}

const WIDGET_PROTOCOL = "simitless-widget";

/**
 * Wire a field-widget page to its host. Same capability-port handshake as a
 * view, different diet: one value in, one value out, and no access to the
 * record it belongs to — a colour wheel has no business reading the invoice.
 */
export function connectSimitlessWidget(
  onData: (data: ExternalWidgetData) => void,
): SimitlessWidgetConnection {
  let port: MessagePort | null = null;
  const pending: number[] = [];

  window.addEventListener("message", (event: MessageEvent) => {
    const message = event.data as { protocol?: string; type?: string } | null;
    if (!message || message.protocol !== WIDGET_PROTOCOL || message.type !== "connect") return;
    const offered = event.ports[0];
    if (!offered) return;
    port = offered;
    port.onmessage = (portEvent: MessageEvent) => {
      const payload = portEvent.data as { type?: string; data?: ExternalWidgetData } | null;
      if (payload?.type === "data" && payload.data) onData(payload.data);
    };
    port.postMessage({ type: "ready" });
    for (const height of pending.splice(0)) port.postMessage({ type: "resize", height });
  });

  return {
    resize(heightPx: number) {
      if (port) port.postMessage({ type: "resize", height: heightPx });
      else pending.push(heightPx);
    },
    setValue(value: unknown) {
      port?.postMessage({ type: "change", value });
    },
  };
}
