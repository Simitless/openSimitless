import { describe, expect, it } from "vitest";
import type { PlatformEvent } from "../realtime";
import { type FanoutTransport, wireFanout } from "./eventFanout";

/**
 * The bridge's three obligations, each of which fails silently in production
 * if broken: an event crosses to the OTHER instance; an instance's own
 * message coming back is dropped (or the channel echoes forever); and a
 * message this version cannot read is dropped (a rolling deploy briefly runs
 * two versions against one channel).
 */

/** One in-memory channel shared by every transport made from it. */
function fakeChannel() {
  const listeners: ((message: string) => void)[] = [];
  const transport = (): FanoutTransport => ({
    publish(message) {
      for (const listener of listeners) listener(message);
    },
    subscribe(onMessage) {
      listeners.push(onMessage);
    },
    close: async () => {},
  });
  return transport;
}

/** A minimal bus double recording what reached local sockets. */
function fakeBus() {
  const delivered: PlatformEvent[] = [];
  let forward: ((event: PlatformEvent) => void) | null = null;
  return {
    delivered,
    setForward(next: ((event: PlatformEvent) => void) | null) {
      forward = next;
    },
    deliverRemote(event: PlatformEvent) {
      delivered.push(event);
    },
    publish(event: PlatformEvent) {
      forward?.(event);
      delivered.push(event);
    },
  };
}

const event: PlatformEvent = {
  scope: "locks",
  action: "updated",
  workspaceId: "ws_x",
  entryId: "rec_x",
  fieldId: "typ_x",
  holderId: "usr_x",
};

describe("wireFanout", () => {
  it("delivers an event published on one instance to the other, once, payload intact", () => {
    const channel = fakeChannel();
    const a = fakeBus();
    const b = fakeBus();
    wireFanout(a, channel(), "instance-a");
    wireFanout(b, channel(), "instance-b");

    a.publish(event);
    expect(a.delivered, "the publisher dispatches locally exactly once").toEqual([event]);
    expect(b.delivered, "the other instance hears it").toEqual([event]);
  });

  it("drops its own message coming back — the channel must not echo", () => {
    const channel = fakeChannel();
    const a = fakeBus();
    wireFanout(a, channel(), "instance-a");
    a.publish(event);
    // Locally dispatched once by publish; the copy from the channel is ours
    // and must be recognised and skipped.
    expect(a.delivered).toHaveLength(1);
  });

  it("drops what it cannot read instead of crashing — rolling deploys share the channel", () => {
    const channel = fakeChannel();
    const a = fakeBus();
    const raw = channel();
    wireFanout(a, channel(), "instance-a");
    raw.publish("not json");
    raw.publish(JSON.stringify({ origin: "instance-b" }));
    raw.publish(JSON.stringify({ origin: "instance-b", event: { unexpected: true } }));
    expect(a.delivered).toHaveLength(0);
  });
});
