import { describe, expect, it } from "vitest";
import { signFileUrl, signFileUrlsInRows, verifyFileSig } from "./fileUrls";

const now = 1_700_000_000;

function parse(url: string): { ws: string; name: string; exp: string; sig: string } {
  const [path = "", query = ""] = url.split("?");
  const rest = path.slice("/files/".length);
  const slash = rest.indexOf("/");
  const params = new URLSearchParams(query);
  return {
    ws: rest.slice(0, slash),
    name: decodeURIComponent(rest.slice(slash + 1)),
    exp: params.get("exp") ?? "",
    sig: params.get("sig") ?? "",
  };
}

describe("file URL signing", () => {
  it("round-trips a valid signature within the TTL", () => {
    const url = signFileUrl("ws1", "abc-photo.png", now, 600);
    const { ws, name, exp, sig } = parse(url);
    expect(ws).toBe("ws1");
    expect(name).toBe("abc-photo.png");
    expect(verifyFileSig("ws1", "abc-photo.png", exp, sig, now + 599)).toBe(true);
  });

  it("rejects an expired signature", () => {
    const url = signFileUrl("ws1", "f.png", now, 600);
    const { exp, sig } = parse(url);
    expect(verifyFileSig("ws1", "f.png", exp, sig, now + 601)).toBe(false);
  });

  it("rejects a tampered signature, file, or workspace", () => {
    const url = signFileUrl("ws1", "f.png", now, 600);
    const { exp, sig } = parse(url);
    expect(verifyFileSig("ws1", "f.png", exp, "x" + sig.slice(1), now)).toBe(false);
    expect(verifyFileSig("ws1", "other.png", exp, sig, now)).toBe(false);
    expect(verifyFileSig("ws2", "f.png", exp, sig, now)).toBe(false);
  });

  it("rejects missing params", () => {
    expect(verifyFileSig("ws1", "f.png", undefined, undefined, now)).toBe(false);
  });

  it("signs only local file-shaped values, re-signing stored (unsigned) urls", () => {
    const rows = [
      {
        id: "1",
        data: {
          photo: { url: "/files/ws1/pic.png", name: "pic.png", size: 10, mime: "image/png" },
          website: "https://example.com/x.png", // external — untouched
          title: "hello", // scalar — untouched
        },
      },
    ];
    const signed = signFileUrlsInRows(rows, now)[0]!;
    const photo = signed.data.photo as { url: string };
    expect(photo.url.startsWith("/files/ws1/pic.png?exp=")).toBe(true);
    expect(signed.data.website).toBe("https://example.com/x.png");
    expect(signed.data.title).toBe("hello");
    // The signed url verifies.
    const { ws, name, exp, sig } = parse(photo.url);
    expect(verifyFileSig(ws, name, exp, sig, now)).toBe(true);
  });
});
