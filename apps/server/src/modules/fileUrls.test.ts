import { describe, expect, it } from "vitest";
import {
  signConfigFileUrls,
  signFileUrl,
  signFileUrlsInRows,
  verifyFileSig,
} from "./fileUrls";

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

  it("signs the image thumbnail beside the main url (B13)", () => {
    const rows = [
      {
        id: "1",
        data: {
          photo: {
            url: "/files/ws1/pic.png",
            name: "pic.png",
            size: 10,
            mime: "image/png",
            thumb: { url: "/files/ws1/pic.thumb.jpg", width: 320, height: 200 },
          },
        },
      },
    ];
    const signed = signFileUrlsInRows(rows, now)[0]!;
    const photo = signed.data.photo as {
      url: string;
      thumb: { url: string; width: number; height: number };
    };
    expect(photo.url).toContain("?exp=");
    expect(photo.thumb.url.startsWith("/files/ws1/pic.thumb.jpg?exp=")).toBe(true);
    expect(photo.thumb.width, "thumb metadata survives signing").toBe(320);
    const { ws, name, exp, sig } = parse(photo.thumb.url);
    expect(verifyFileSig(ws, name, exp, sig, now)).toBe(true);
  });
});

describe("app-config icon signing", () => {
  it("signs a /files iconUrl so non-members can load the branding image", () => {
    const signed = signConfigFileUrls(
      { iconUrl: "/files/ws1/logo.png", brandColor: "#fff" },
      now,
    ) as { iconUrl: string; brandColor: string };
    expect(signed.iconUrl.startsWith("/files/ws1/logo.png?exp=")).toBe(true);
    expect(signed.brandColor, "other config keys pass through").toBe("#fff");
    const { ws, name, exp, sig } = parse(signed.iconUrl);
    expect(verifyFileSig(ws, name, exp, sig, now)).toBe(true);
  });

  it("leaves external and absent icons alone", () => {
    expect(signConfigFileUrls({ iconUrl: "https://cdn.example/x.png" }, now)).toEqual({
      iconUrl: "https://cdn.example/x.png",
    });
    expect(signConfigFileUrls({ brandColor: "#000" }, now)).toEqual({ brandColor: "#000" });
    expect(signConfigFileUrls(null, now)).toBeNull();
  });

  it("re-signs an already-signed url rather than double-encoding it", () => {
    const once = signConfigFileUrls({ iconUrl: "/files/ws1/logo.png" }, now) as {
      iconUrl: string;
    };
    const twice = signConfigFileUrls({ iconUrl: once.iconUrl }, now) as { iconUrl: string };
    const { ws, name, exp, sig } = parse(twice.iconUrl);
    expect(name, "the filename must not accumulate query junk").toBe("logo.png");
    expect(verifyFileSig(ws, name, exp, sig, now)).toBe(true);
  });
});
