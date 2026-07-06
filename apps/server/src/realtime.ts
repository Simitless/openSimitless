/**
 * Realtime invalidation bus. All writes flow through the API, so we emit
 * events at the application layer after commits — no change streams or
 * logical replication needed. Clients use events to invalidate queries.
 *
 * TODO(auth): once real auth lands, scope sockets to the workspaces the
 * user is a member of instead of broadcasting to everyone.
 */

export interface PlatformEvent {
  scope: "workspaces" | "applications" | "types" | "entries";
  action: "created" | "updated" | "deleted";
  workspaceId: string;
  appId?: string;
  typeId?: string;
  id?: string;
}

interface SocketLike {
  readyState: number;
  send(data: string): void;
  on(event: "close", listener: () => void): void;
}

const OPEN = 1;

class EventBus {
  private sockets = new Set<SocketLike>();

  add(socket: SocketLike): void {
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket));
  }

  publish(event: PlatformEvent): void {
    const message = JSON.stringify(event);
    for (const socket of this.sockets) {
      if (socket.readyState === OPEN) socket.send(message);
    }
  }
}

export const bus = new EventBus();
