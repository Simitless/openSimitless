/**
 * B32 — server status for the admin live-ops screen.
 *
 * Legacy's equivalent (`tools/serverstats/`: cpu.js, memory.js, uptime.js,
 * load_avg.js, versions.js) read Node's `os` module directly and reported the
 * host's numbers. That was right for the VM it ran on and is *wrong* here: the
 * platform ships in a container, where `os.totalmem()` reports the machine's
 * memory rather than the cgroup limit the process will actually be killed at.
 * An operator reading "4 GB of 64 GB used" while the container OOMs at 4 GB is
 * being actively misled, so the cgroup limit wins wherever one is readable and
 * the response says which source it used.
 */
import { readFile } from "node:fs/promises";
import os from "node:os";

/** Cumulative CPU time across all cores, in milliseconds. */
interface CpuSample {
  at: number;
  busy: number;
  total: number;
}

function sampleCpu(): CpuSample {
  let busy = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    for (const [mode, ms] of Object.entries(cpu.times)) {
      total += ms;
      if (mode !== "idle") busy += ms;
    }
  }
  return { at: Date.now(), busy, total };
}

/**
 * The baseline for the next reading. Legacy kept a background sampler alive for
 * a minute after each call and tore it down on a timer; a stored previous
 * sample gives the same answer for free, and the number it yields — "average
 * utilization since you last asked" — is the one a polling screen wants.
 */
let previousCpu: CpuSample = sampleCpu();

/** Read a single-value cgroup file, or null when it is absent/unparseable. */
async function readCgroupNumber(path: string): Promise<number | null> {
  try {
    const raw = (await readFile(path, "utf8")).trim();
    if (raw === "max" || raw === "-1") return null; // no limit set
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Pick the memory ceiling from what the cgroup files offered, in order, with
 * the host as the floor. Separated from the reading because the interesting
 * part is the rule, not the IO: cgroup v2 writes the word `max` for "no limit"
 * but **v1 writes a sentinel near 2^63**, which is a number and would sail
 * through any "is it a number" check as a 8-exabyte limit. Anything at or above
 * the host's own memory is not a limit, whatever file it came from.
 */
export function chooseMemoryLimit(
  candidates: (number | null)[],
  hostBytes: number,
): { bytes: number; source: "cgroup" | "host" } {
  for (const limit of candidates) {
    if (limit !== null && limit > 0 && limit < hostBytes) return { bytes: limit, source: "cgroup" };
  }
  return { bytes: hostBytes, source: "host" };
}

/** The memory ceiling this process is really held to: cgroup v2, then v1, then the host. */
async function memoryLimit(): Promise<{ bytes: number; source: "cgroup" | "host" }> {
  const candidates = await Promise.all(
    ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"].map(
      readCgroupNumber,
    ),
  );
  return chooseMemoryLimit(candidates, os.totalmem());
}

/** Bytes currently charged to the cgroup, when the kernel exposes it. */
async function memoryUsed(limitSource: "cgroup" | "host"): Promise<number> {
  if (limitSource === "cgroup") {
    for (const path of [
      "/sys/fs/cgroup/memory.current",
      "/sys/fs/cgroup/memory/memory.usage_in_bytes",
    ]) {
      const used = await readCgroupNumber(path);
      if (used !== null && used > 0) return used;
    }
  }
  return os.totalmem() - os.freemem();
}

/**
 * `cpu.max` is "<quota> <period>" — `200000 100000` means two cores' worth, and
 * that, not the host's core count, is what a load average should be read
 * against. `max` in the quota slot means unrestricted.
 */
export function parseCpuMax(
  raw: string | null,
  hostCores: number,
): {
  cores: number;
  source: "cgroup" | "host";
} {
  const [quota, period] = (raw ?? "").trim().split(/\s+/);
  if (quota && quota !== "max") {
    const cores = Number(quota) / Number(period || 100_000);
    if (Number.isFinite(cores) && cores > 0) return { cores, source: "cgroup" };
  }
  return { cores: hostCores, source: "host" };
}

/** How many cores this process may actually use. */
async function cpuAllowance(): Promise<{ cores: number; source: "cgroup" | "host" }> {
  const hostCores = os.availableParallelism?.() ?? os.cpus().length;
  const raw = await readFile("/sys/fs/cgroup/cpu.max", "utf8").catch(() => null);
  return parseCpuMax(raw, hostCores);
}

export interface ServerStatus {
  cpu: {
    /** 0–1 across all cores since the previous call; null on the first one. */
    utilization: number | null;
    cores: number;
    coresSource: "cgroup" | "host";
    /** Host-wide on Linux — a container cannot see its own load average. */
    loadAvg: [number, number, number];
    windowMs: number;
  };
  memory: {
    limitBytes: number;
    usedBytes: number;
    limitSource: "cgroup" | "host";
    processRssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
  };
  uptime: { systemSeconds: number; processSeconds: number };
  versions: { node: string; v8: string; platform: string; arch: string };
}

export async function collectServerStatus(): Promise<ServerStatus> {
  const current = sampleCpu();
  const busyDelta = current.busy - previousCpu.busy;
  const totalDelta = current.total - previousCpu.total;
  const windowMs = current.at - previousCpu.at;
  // A second reading in the same millisecond has no window to average over, and
  // dividing by a zero delta would report a confident NaN.
  const utilization = totalDelta > 0 ? busyDelta / totalDelta : null;
  previousCpu = current;

  const [limit, allowance] = await Promise.all([memoryLimit(), cpuAllowance()]);
  const used = await memoryUsed(limit.source);
  const memory = process.memoryUsage();
  const [one, five, fifteen] = os.loadavg();

  return {
    cpu: {
      utilization,
      cores: allowance.cores,
      coresSource: allowance.source,
      loadAvg: [one ?? 0, five ?? 0, fifteen ?? 0],
      windowMs,
    },
    memory: {
      limitBytes: limit.bytes,
      usedBytes: used,
      limitSource: limit.source,
      processRssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      heapTotalBytes: memory.heapTotal,
    },
    uptime: { systemSeconds: os.uptime(), processSeconds: process.uptime() },
    versions: {
      node: process.versions.node,
      v8: process.versions.v8,
      platform: process.platform,
      arch: process.arch,
    },
  };
}

/** Test seam: forget the CPU baseline so the next reading starts a new window. */
export function resetCpuBaseline(): void {
  previousCpu = sampleCpu();
}
