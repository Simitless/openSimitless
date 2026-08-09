import { describe, expect, it } from "vitest";
import { BYTES_PER_MB, storageQuotaMessage } from "./storageUsage";

/**
 * The arithmetic behind the storage cap, on its own.
 *
 * Worth a test rather than an eyeball because every part of it has a
 * convention in it: 0 means unlimited rather than "nothing", the comparison is
 * on the total *after* the write rather than before, and the number in the
 * message is what somebody will quote back when they ask why their upload was
 * refused — so it has to be the usage, not the usage-plus-the-thing-refused.
 */

const mb = (n: number) => n * BYTES_PER_MB;

describe("the storage quota decision", () => {
  it("allows a write that fits, right up to the line", () => {
    expect(storageQuotaMessage(mb(9), mb(1), 10)).toBeNull();
    expect(storageQuotaMessage(0, mb(10), 10)).toBeNull();
  });

  it("refuses the byte that crosses it", () => {
    expect(storageQuotaMessage(mb(10), 1, 10)).toBe("workspace storage quota reached (10/10 MB)");
  });

  it("treats a quota of zero as unlimited, not as forbidden", () => {
    // The default for every self-host. Reading it the other way would make an
    // unconfigured deployment refuse its first upload.
    expect(storageQuotaMessage(mb(500), mb(500), 0)).toBeNull();
    expect(storageQuotaMessage(0, 1, 0)).toBeNull();
  });

  it("reports what is used, not what was attempted", () => {
    // A 900 MB upload into a 10 MB workspace is refused because of the 10 MB,
    // and the message has to say so — "910/10 MB" would read as a workspace
    // that is already impossibly over.
    expect(storageQuotaMessage(mb(4), mb(900), 10)).toBe(
      "workspace storage quota reached (4/10 MB)",
    );
  });

  it("does not round a small usage away to zero", () => {
    // "(0/1 MB) reached" reads as a bug report. Under 10 MB the figure keeps a
    // decimal so it describes something recognisable.
    expect(storageQuotaMessage(mb(0.4), mb(1), 1)).toBe(
      "workspace storage quota reached (0.4/1 MB)",
    );
  });

  it("counts in MiB, the same unit MAX_UPLOAD_MB is checked in", () => {
    // 10 * 1000 * 1000 fits in a 10 MB quota measured in MiB, and does not in
    // one measured in MB. The two limits sit next to each other on the same
    // upload, and disagreeing about the unit is how a file passes one and
    // fails the other for no reason a user could ever guess.
    expect(storageQuotaMessage(0, 10_000_000, 10)).toBeNull();
    expect(storageQuotaMessage(0, mb(10) + 1, 10)).not.toBeNull();
  });
});
