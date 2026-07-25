import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { evaluateFormula } from "../evaluator";

const data = {
  "f-here": { lat: 48.8566, lng: 2.3522 }, // Paris
  "f-there": { lat: 51.5074, lng: -0.1278 }, // London
  "f-text": "hello",
};
const run = (formula: string) => evaluateFormula(formula, data);

describe("encoding", () => {
  it("round-trips URLs and base64", () => {
    expect(run('encodeurl("a b&c=d")')).toBe("a%20b%26c%3Dd");
    expect(run('decodeurl("a%20b%26c")')).toBe("a b&c");
    expect(run('decodeurl(encodeurl("é/?#&=+"))')).toBe("é/?#&=+");
    // A malformed escape degrades to the input rather than erroring the cell.
    expect(run('decodeurl("%zz")')).toBe("%zz");
    expect(run('base64encode("hello")')).toBe("aGVsbG8=");
    expect(run('base64decode("aGVsbG8=")')).toBe("hello");
    expect(run('base64decode(base64encode("héllo ✓"))')).toBe("héllo ✓");
  });

  it("hashes stably, matching node:crypto", () => {
    expect(run("sha256({{f-text}})")).toBe(createHash("sha256").update("hello").digest("hex"));
    expect(run("md5({{f-text}})")).toBe(createHash("md5").update("hello").digest("hex"));
    expect(run("sha1({{f-text}})")).toBe(createHash("sha1").update("hello").digest("hex"));
    // Determinism is the whole point — a stored digest must not drift.
    expect(run("sha256({{f-text}})")).toBe(run("sha256({{f-text}})"));
  });
});

describe("JSON", () => {
  it("parses, stringifies and validates", () => {
    expect(run('getfield(jsonparse("{\\"a\\": 1}"), "a")')).toBe(1);
    expect(run('jsonparse("nope")')).toBeNull();
    expect(run('isjson("{\\"a\\": 1}")')).toBe(true);
    expect(run('isjson("nope")')).toBe(false);
    expect(run("jsonstringify({{f-here}})")).toBe('{"lat":48.8566,"lng":2.3522}');
    // A missing field reads as null, and null stringifies to valid JSON.
    expect(run("jsonstringify({{missing}})")).toBe("null");
  });
});

describe("validators", () => {
  it("recognises plausible emails, urls and phone numbers", () => {
    expect(run('isemail("ops@simitless.com")')).toBe(true);
    expect(run('isemail("a@b")')).toBe(false); // no TLD
    expect(run('isemail("not an email")')).toBe(false);
    expect(run('isurl("https://simitless.com/a?b=c")')).toBe(true);
    expect(run('isurl("simitless.com")')).toBe(false); // no scheme
    expect(run('isurl("javascript:alert(1)")')).toBe(false); // http(s) only
    expect(run('isphone("+33 6 12 34 56 78")')).toBe(true);
    expect(run('isphone("(555) 010-1234")')).toBe(true);
    expect(run('isphone("12345")')).toBe(false); // too few digits
    expect(run('isphone("call me")')).toBe(false);
  });
});

describe("bases and bits", () => {
  it("converts between bases and rejects impossible radixes", () => {
    expect(run("tobase(255, 16)")).toBe("ff");
    expect(run("tobase(5, 2)")).toBe("101");
    expect(run("tobase(5, 1)")).toBeNull();
    expect(run('frombase("ff", 16)')).toBe(255);
    expect(run('frombase("zzz", 16)')).toBeNull();
  });

  it("does 32-bit bitwise maths for flag masks", () => {
    expect(run("bitand(12, 10)")).toBe(8);
    expect(run("bitor(12, 10)")).toBe(14);
    expect(run("bitxor(12, 10)")).toBe(6);
    expect(run("bitshiftleft(1, 4)")).toBe(16);
    expect(run("bitshiftright(16, 4)")).toBe(1);
  });
});

describe("geo extras", () => {
  it("computes a bearing, a midpoint and a radius test", () => {
    // Paris → London is roughly north-north-west.
    expect(run("bearing({{f-here}}, {{f-there}})") as number).toBeCloseTo(330.0, 0);
    const mid = run("midpoint({{f-here}}, {{f-there}})") as { lat: number; lng: number };
    expect(mid.lat).toBeCloseTo(50.19, 1);
    expect(mid.lng).toBeCloseTo(1.12, 1);
    // The two cities are ~344 km apart.
    expect(run("withinradius({{f-here}}, {{f-there}}, 400)")).toBe(true);
    expect(run("withinradius({{f-here}}, {{f-there}}, 100)")).toBe(false);
    // Consistent with the existing distance() function.
    expect(run("distance({{f-here}}, {{f-there}})") as number).toBeCloseTo(343.5, 0);
  });

  it("returns null when a point is not a point", () => {
    expect(run('bearing("nope", {{f-there}})')).toBeNull();
    expect(run("midpoint({{missing}}, {{f-there}})")).toBeNull();
    expect(run("withinradius({{f-here}}, {{missing}}, 10)")).toBeNull();
  });
});
