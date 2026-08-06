// y-websocket ships an untyped CJS server helper used for the Yjs sync server
// (rich-text collaborative editing, Mβ).
declare module "y-websocket/bin/utils" {
  export function setupWSConnection(
    conn: unknown,
    req: unknown,
    opts?: { docName?: string; gc?: boolean },
  ): void;

  /**
   * Registering any persistence layer is also what makes y-websocket evict a
   * document once its last connection closes — see the call site in app.ts,
   * which wants the eviction rather than a second copy of the data.
   */
  export function setPersistence(
    persistence: {
      bindState: (docName: string, doc: unknown) => void | Promise<void>;
      writeState: (docName: string, doc: unknown) => Promise<unknown>;
      provider: unknown;
    } | null,
  ): void;
}
