import crypto from "node:crypto";
import { Redis } from "ioredis";
import { bus, type PlatformEvent } from "../realtime";

/**
 * B45 — the realtime bus across instances.
 *
 * The event bus is in-process: an event published on one API instance
 * reached only the websockets that happened to be connected to it. The lock
 * STORES have spoken Redis since day one, which produced a quietly broken
 * middle state on any deployment running two instances: locks were shared,
 * but the events announcing them were not — a field lock taken through
 * instance A was real on instance B and invisible to it until the 25-second
 * safety poll. Everything B44 built (lock chips, live reconciliation) would
 * lag exactly when a deployment is busy enough to need a second instance.
 *
 * The bridge is one Redis pub/sub channel. Every locally-published event is
 * forwarded with this instance's id stamped on it; every received message
 * from ANOTHER instance is dispatched to local sockets only (never
 * re-forwarded — the channel is flat, so re-forwarding would echo forever).
 * Events are transient invalidation hints, so the failure posture is the
 * lock stores': log and carry on. A Redis outage degrades remote clients to
 * the polls they already have; it must never take a request down with it.
 *
 * Presence queries (`onlineUserIds`, `isConnected`) still read only local
 * sockets — cross-instance presence aggregation is #12 P2's business, not a
 * rider on event delivery.
 */

/** What the bridge needs from a channel — swappable for a fake in tests. */
export interface FanoutTransport {
  publish(message: string): void;
  subscribe(onMessage: (message: string) => void): void;
  close(): Promise<void>;
}

/** What the bridge needs from the bus — the two hooks `EventBus` exposes. */
interface BusLike {
  setForward(forward: ((event: PlatformEvent) => void) | null): void;
  deliverRemote(event: PlatformEvent): void;
}

/**
 * Connect a bus to a transport. `instanceId` is how an instance recognises
 * its own messages coming back (pub/sub has no self-exclusion); a message
 * that is malformed or from a different protocol version is dropped rather
 * than crashed on — during a rolling deploy, the other instance may be
 * newer than this one.
 */
export function wireFanout(target: BusLike, transport: FanoutTransport, instanceId: string): void {
  target.setForward((event) => {
    try {
      transport.publish(JSON.stringify({ origin: instanceId, event }));
    } catch (error) {
      console.error("[fanout] publish failed:", error);
    }
  });
  transport.subscribe((raw) => {
    try {
      const parsed = JSON.parse(raw) as { origin?: string; event?: PlatformEvent } | null;
      if (!parsed || parsed.origin === instanceId) return;
      if (typeof parsed.event?.scope !== "string" || typeof parsed.event?.action !== "string")
        return;
      target.deliverRemote(parsed.event);
    } catch {
      // Not ours to understand; the next event will be.
    }
  });
}

const CHANNEL = "simitless:events";

/**
 * The Redis transport: two connections, because a subscribed ioredis
 * connection is in subscriber mode and cannot publish.
 */
export function redisTransport(url: string): FanoutTransport {
  const publisher = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  const subscriber = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  publisher.on("error", (error) => console.error("[fanout] redis error:", error.message));
  subscriber.on("error", (error) => console.error("[fanout] redis error:", error.message));
  return {
    publish(message) {
      void publisher.publish(CHANNEL, message).catch(() => {});
    },
    subscribe(onMessage) {
      void subscriber.subscribe(CHANNEL).catch((error) => {
        console.error("[fanout] subscribe failed:", error);
      });
      subscriber.on("message", (channel, message) => {
        if (channel === CHANNEL) onMessage(message);
      });
    },
    async close() {
      await Promise.allSettled([publisher.quit(), subscriber.quit()]);
    },
  };
}

let active: FanoutTransport | null = null;

/** Bootstrap entry: wire the process bus to Redis. Idempotent per process. */
export function startEventFanout(url: string): void {
  if (active) return;
  active = redisTransport(url);
  wireFanout(bus, active, crypto.randomUUID());
}

export async function stopEventFanout(): Promise<void> {
  bus.setForward(null);
  await active?.close();
  active = null;
}
