// y-websocket ships an untyped CJS server helper used for the Yjs sync server
// (rich-text collaborative editing, Mβ).
declare module "y-websocket/bin/utils" {
  export function setupWSConnection(
    conn: unknown,
    req: unknown,
    opts?: { docName?: string; gc?: boolean },
  ): void;
}
