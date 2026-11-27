/**
 * Realtime invalidation bus. All writes flow through the API, so we emit
 * events at the application layer after commits — no change streams or
 * logical replication needed. Clients use events to invalidate queries.
 *
 * Sockets are authenticated at upgrade (see app.ts) and each event is only
 * delivered to members of its workspace. Membership sets are loaded at
 * connect and refreshed whenever a workspaces-scope event occurs (covers
 * workspace creation; invitation flows will refine this later).
 */
import { confinedWorkspaces, type SessionScope } from "./auth/confinement";
import { eq } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { controlDb } from "./db/control";

export interface PlatformEvent {
  scope:
    | "workspaces"
    | "applications"
    | "types"
    | "entries"
    | "perspectives"
    | "dashboards"
    | "workflows"
    | "wizards"
    | "notifications"
    | "presence"
    | "locks"
    // M60 P2 — a comment arriving on a record somebody else has open.
    | "comments";
  action: "created" | "updated" | "deleted";
  /** Workspace-scoped events: delivered to that workspace's members. */
  workspaceId?: string;
  /** User-scoped events (e.g. notifications): delivered to that user only. */
  userId?: string;
  appId?: string;
  typeId?: string;
  id?: string;
  /** locks scope (M-collab): the field-lock that changed and who holds it. */
  entryId?: string;
  fieldId?: string;
  holderId?: string;
}

interface SocketLike {
  readyState: number;
  send(data: string): void;
  on(event: "close", listener: () => void): void;
}

interface SocketMeta {
  userId: string;
  workspaceIds: Set<string>;
  /**
   * B130: set for a socket opened by a session made on a custom domain. It
   * hears about that one workspace, and that has to survive the re-read of
   * memberships below — which is why the scope is kept and not only the set
   * it produced at connect.
   */
  scope?: SessionScope | null;
  /** When this socket connected — the age column on the admin sessions screen. */
  connectedAt?: Date;
}

/** B32 — one live socket, as the admin live-ops screen sees it. */
export interface LiveConnection {
  userId: string;
  connectedAt: Date | null;
  workspaceCount: number;
}

const OPEN = 1;

export async function loadWorkspaceIds(userId: string): Promise<Set<string>> {
  const rows = await controlDb
    .select({ workspaceId: controlSchema.workspaceMembers.workspaceId })
    .from(controlSchema.workspaceMembers)
    .where(eq(controlSchema.workspaceMembers.userId, userId));
  return new Set(rows.map((row) => row.workspaceId));
}

class EventBus {
  private sockets = new Map<SocketLike, SocketMeta>();

  add(socket: SocketLike, meta: SocketMeta): void {
    this.sockets.set(socket, { ...meta, connectedAt: meta.connectedAt ?? new Date() });
    this.announcePresence(meta);
    socket.on("close", () => {
      this.sockets.delete(socket);
      this.announcePresence(meta);
    });
  }

  /**
   * Every socket that is open right now (B32 live-ops). This is the *connected*
   * population, which is not the same thing as the signed-in one: a session in
   * the `sessions` table with no socket here is somebody whose tab is closed.
   * Legacy conflated the two because a Meteor DDP connection *was* the session.
   */
  liveConnections(): LiveConnection[] {
    const live: LiveConnection[] = [];
    for (const [socket, meta] of this.sockets) {
      if (socket.readyState !== OPEN) continue;
      live.push({
        userId: meta.userId,
        connectedAt: meta.connectedAt ?? null,
        workspaceCount: meta.workspaceIds.size,
      });
    }
    return live;
  }

  /** Online user ids among a workspace's members (connected sockets). */
  onlineUserIds(workspaceId: string): string[] {
    const online = new Set<string>();
    for (const meta of this.sockets.values()) {
      if (meta.workspaceIds.has(workspaceId)) online.add(meta.userId);
    }
    return [...online];
  }

  private announcePresence(meta: SocketMeta): void {
    for (const workspaceId of meta.workspaceIds) {
      this.publish({ scope: "presence", action: "updated", workspaceId });
    }
  }

  /**
   * B24: is any live socket authenticated as this user right now? Presence
   * here means "the app is open" — used to skip notification emails the
   * user is already seeing in the bell (legacy sent email only when the
   * recipient wasn't online-and-active).
   */
  isConnected(userId: string): boolean {
    for (const [socket, meta] of this.sockets) {
      if (meta.userId === userId && socket.readyState === OPEN) return true;
    }
    return false;
  }

  /**
   * B45 — hand every locally-published event to the fan-out bridge (when one
   * is wired), alongside local dispatch. Remote events arrive through
   * `deliverRemote` instead, which is what stops an event forwarded to the
   * channel from being forwarded again by every instance that hears it.
   */
  private forward: ((event: PlatformEvent) => void) | null = null;

  setForward(forward: ((event: PlatformEvent) => void) | null): void {
    this.forward = forward;
  }

  publish(event: PlatformEvent): void {
    this.forward?.(event);
    void this.dispatch(event).catch((error) => {
      console.error("[realtime] dispatch failed:", error);
    });
  }

  /** Dispatch an event that arrived from another instance — never re-forwarded. */
  deliverRemote(event: PlatformEvent): void {
    void this.dispatch(event).catch((error) => {
      console.error("[realtime] remote dispatch failed:", error);
    });
  }

  private async dispatch(event: PlatformEvent): Promise<void> {
    // Membership just changed somewhere; re-resolve before filtering.
    if (event.scope === "workspaces") {
      await Promise.all(
        [...this.sockets.values()].map(async (meta) => {
          meta.workspaceIds = confinedWorkspaces(
            await loadWorkspaceIds(meta.userId),
            meta.scope ?? null,
          );
        }),
      );
    }
    const message = JSON.stringify(event);
    for (const [socket, meta] of this.sockets) {
      if (socket.readyState !== OPEN) continue;
      // An event addressed to a person (a notification) is about their
      // account, not about a workspace: a confined socket does not hear it.
      const targeted = event.userId
        ? meta.userId === event.userId && !meta.scope
        : event.workspaceId !== undefined && meta.workspaceIds.has(event.workspaceId);
      if (targeted) socket.send(message);
    }
  }
}

export const bus = new EventBus();
