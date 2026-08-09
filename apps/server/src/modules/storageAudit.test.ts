import { describe, expect, it } from "vitest";
import { auditable, auditVerdict } from "./storageAudit";
import type { ListedObject } from "./storage";

/**
 * What the nightly audit is allowed to suspect, and what it must leave alone.
 *
 * This is the rule that turns a bucket listing into deletions, so it is where
 * a mistake costs a customer their files. Every case below is a way of being
 * wrong that would be invisible in production until somebody's logo vanished a
 * fortnight after they uploaded it.
 */

const WS = "ws_1";
const APP = "app_1";
const TYPE = "typ_1";

const object = (key: string, ageDays = 30): ListedObject => ({
  key,
  size: 1024,
  lastModified: new Date(Date.now() - ageDays * 24 * 3600 * 1000),
});

const live = (keys: string[], complete = true) => ({ keys: new Set(keys), complete });
const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000);

describe("which objects the audit may judge", () => {
  it("takes a file stored against a table", () => {
    expect(auditable(`${WS}/${APP}/${TYPE}/photo-1a2b3c4d.png`)).toBe(true);
  });

  it("leaves an app's own asset alone", () => {
    // An app icon lives in `applications.config`, which `liveFileKeys` does
    // not read — so every branding image on the platform would look
    // unreferenced. This is the case that makes the depth check load-bearing
    // rather than tidy.
    expect(auditable(`${WS}/${APP}/logo-1a2b3c4d.png`)).toBe(false);
  });

  it("leaves a workspace asset alone", () => {
    expect(auditable(`${WS}/logo-1a2b3c4d.png`)).toBe(false);
  });

  it("leaves the legacy flat shape alone", () => {
    // Written before files were foldered. Nothing says what it belonged to,
    // so nothing here can say whether it is still needed.
    expect(auditable(`${WS}/8f3a-photo.png`)).toBe(false);
  });

  it("refuses anything that is not a key we would have written", () => {
    expect(auditable("")).toBe(false);
    expect(auditable(WS)).toBe(false);
    expect(auditable(`${WS}/${APP}/${TYPE}/../../etc/passwd`)).toBe(false);
    // Deeper than the shape goes: not ours, so not ours to delete.
    expect(auditable(`${WS}/${APP}/${TYPE}/nested/photo.png`)).toBe(false);
  });
});

describe("what the audit does with a listed object", () => {
  const key = `${WS}/${APP}/${TYPE}/photo-1a2b3c4d.png`;

  it("marks an old file nothing references", () => {
    // The abandoned upload: attached to a form, the form never saved. No
    // record was deleted, so nothing ever marked it, and it is stored and
    // billed forever. This is the whole reason the audit exists.
    expect(auditVerdict(object(key), live([]), cutoff)).toBe("mark");
  });

  it("keeps a file a record still points at", () => {
    expect(auditVerdict(object(key), live([key]), cutoff)).toBe("keep");
  });

  it("keeps a file written recently, however unreferenced it looks", () => {
    // A direct upload lands in the bucket *before* the record is saved — that
    // is the point of it. So "unreferenced" is the normal state of a perfectly
    // good upload for as long as somebody is still filling in the form.
    expect(auditVerdict(object(key, 0), live([]), cutoff)).toBe("keep");
    expect(auditVerdict(object(key, 6), live([]), cutoff)).toBe("keep");
  });

  it("keeps everything when the live set could not be established", () => {
    // The workspace's database was unreachable. Absence of evidence, and
    // acting on it would mark every file the workspace owns in one pass.
    expect(auditVerdict(object(key), null, cutoff)).toBe("keep");
  });

  it("keeps everything when the live set is only partial", () => {
    // The trap: an incomplete scan looks exactly like "nothing references
    // this", because every url it did not reach is absent from the set — and
    // it fails that way worst on the largest workspaces.
    expect(auditVerdict(object(key), live([], false), cutoff)).toBe("keep");
    expect(auditVerdict(object(key), live([key], false), cutoff)).toBe("keep");
  });

  it("keeps an unreferenced app icon even with a complete live set", () => {
    // Both halves have to hold: the scope check is not made redundant by the
    // reference check, because the reference check has nothing to say about an
    // object that was never in an entry to begin with.
    expect(auditVerdict(object(`${WS}/${APP}/logo-1a2b3c4d.png`), live([]), cutoff)).toBe("keep");
  });
});
