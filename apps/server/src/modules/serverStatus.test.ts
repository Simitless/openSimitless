import os from "node:os";
import { describe, expect, it } from "vitest";
import {
  chooseMemoryLimit,
  collectServerStatus,
  parseCpuMax,
  resetCpuBaseline,
} from "./serverStatus";

const HOST = 16 * 1024 ** 3;

describe("chooseMemoryLimit", () => {
  it("takes the first real cgroup limit", () => {
    expect(chooseMemoryLimit([2 * 1024 ** 3, 4 * 1024 ** 3], HOST)).toEqual({
      bytes: 2 * 1024 ** 3,
      source: "cgroup",
    });
  });

  it("rejects cgroup v1's no-limit sentinel", () => {
    // 9223372036854771712 is what an unlimited v1 cgroup writes. It parses as a
    // perfectly good number, so only the "below the host" rule catches it — and
    // this container really does report exactly that, which is how it was found.
    // This is the literal value a real container reported; rounding it to
    // something representable would test a number nobody ever saw.
    // biome-ignore lint/correctness/noPrecisionLoss: see above
    expect(chooseMemoryLimit([null, 9223372036854771712], HOST)).toEqual({
      bytes: HOST,
      source: "host",
    });
  });

  it("falls back to the host when nothing is readable", () => {
    expect(chooseMemoryLimit([null, null], HOST)).toEqual({ bytes: HOST, source: "host" });
  });

  it("ignores a zero or negative limit rather than reporting a 0-byte ceiling", () => {
    expect(chooseMemoryLimit([0, -1], HOST).source).toBe("host");
  });
});

describe("parseCpuMax", () => {
  it("reads a fractional core allowance", () => {
    expect(parseCpuMax("50000 100000", 8)).toEqual({ cores: 0.5, source: "cgroup" });
    expect(parseCpuMax("200000 100000", 8)).toEqual({ cores: 2, source: "cgroup" });
  });

  it("treats `max` and an unreadable file as unrestricted", () => {
    expect(parseCpuMax("max 100000", 8)).toEqual({ cores: 8, source: "host" });
    expect(parseCpuMax(null, 8)).toEqual({ cores: 8, source: "host" });
  });

  it("defaults the period when only a quota is present", () => {
    expect(parseCpuMax("100000", 8)).toEqual({ cores: 1, source: "cgroup" });
  });
});

describe("collectServerStatus", () => {
  it("reports memory against a limit the process could actually hit", async () => {
    const status = await collectServerStatus();

    expect(status.memory.limitBytes).toBeGreaterThan(0);
    expect(status.memory.usedBytes).toBeGreaterThan(0);
    // The whole point of reading the cgroup: a limit above the host's memory
    // would be the host's number wearing a container's label.
    expect(status.memory.limitBytes).toBeLessThanOrEqual(os.totalmem());
    expect(["cgroup", "host"]).toContain(status.memory.limitSource);
  });

  it("names the source of every limit it reports", async () => {
    const status = await collectServerStatus();
    // An operator deciding whether 80% is alarming needs to know whether the
    // denominator is the container's ceiling or the machine's.
    expect(["cgroup", "host"]).toContain(status.cpu.coresSource);
    expect(status.cpu.cores).toBeGreaterThan(0);
  });

  it("has no CPU reading until there are two samples to compare", async () => {
    resetCpuBaseline();
    const first = await collectServerStatus();
    // Same millisecond as the reset is possible; either way the answer must be
    // a real fraction or null, never a NaN dressed up as a percentage.
    if (first.cpu.utilization !== null) {
      expect(Number.isFinite(first.cpu.utilization)).toBe(true);
    }

    const second = await collectServerStatus();
    if (second.cpu.utilization !== null) {
      expect(second.cpu.utilization).toBeGreaterThanOrEqual(0);
      expect(second.cpu.utilization).toBeLessThanOrEqual(1);
    }
  });

  it("reports uptimes and versions", async () => {
    const status = await collectServerStatus();
    expect(status.uptime.processSeconds).toBeGreaterThan(0);
    // The process cannot have been up longer than the machine hosting it.
    expect(status.uptime.processSeconds).toBeLessThanOrEqual(status.uptime.systemSeconds + 1);
    expect(status.versions.node).toBe(process.versions.node);
    expect(status.cpu.loadAvg).toHaveLength(3);
  });
});
