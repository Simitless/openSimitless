import { describe, expect, it } from "vitest";
import { signConfigFileUrls, signFileUrl, signFileUrlsInRows, verifyFileSig } from "./fileUrls";

const now = 1_700_000_000;

/** Read back either stored shape: the local driver's, or the S3 route's. */
function parse(url: string): { ws: string; name: string; exp: string; sig: string } {
  const [path = "", query = ""] = url.split("?");
  const rest = path.startsWith("/api/workspaces/")
    ? path.slice("/api/workspaces/".length).replace("/files/", "/")
    : path.slice("/files/".length);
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
    expect(verifyFileSig("ws1", "f.png", exp, `x${sig.slice(1)}`, now)).toBe(false);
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

/**
 * The S3 driver's URL shape, which nothing here used to sign.
 *
 * That is why a guest on a public app, a portal end-user or anyone opening a
 * share link saw broken images on an S3 deployment: the config and the rows
 * reached them, and every picture in them 401'd at the members-only redirect
 * route. Local disk never had the problem, so it only existed on the driver
 * with no test coverage.
 */
describe("the S3 route's urls sign too", () => {
  const s3Url = "/api/workspaces/ws1/files/app1/typ1/pic-1234abcd.png";

  it("signs a record's file value", () => {
    const rows = [{ id: "1", data: { photo: { url: s3Url, name: "pic.png" } } }];
    const photo = signFileUrlsInRows(rows, now)[0]?.data.photo as { url: string };
    expect(photo.url.startsWith(`${s3Url}?exp=`)).toBe(true);
    const { ws, name, exp, sig } = parse(photo.url);
    expect(ws).toBe("ws1");
    expect(name, "everything below the workspace is the signed name").toBe(
      "app1/typ1/pic-1234abcd.png",
    );
    expect(verifyFileSig(ws, name, exp, sig, now)).toBe(true);
  });

  it("signs an app icon", () => {
    const signed = signConfigFileUrls({ iconUrl: s3Url }, now) as { iconUrl: string };
    const { ws, name, exp, sig } = parse(signed.iconUrl);
    expect(signed.iconUrl.startsWith("/api/workspaces/ws1/files/")).toBe(true);
    expect(verifyFileSig(ws, name, exp, sig, now)).toBe(true);
  });

  it("keeps each url on the route it belongs to", () => {
    // A deployment that moved from local disk to S3 still has rows holding
    // `/files/…`. Re-pointing those at the S3 route would sign a URL for an
    // object that is not there — so the URL decides, not the configured
    // driver.
    const rows = [
      {
        id: "1",
        data: {
          fromS3: { url: s3Url },
          fromDisk: { url: "/files/ws1/app1/typ1/old-5678efab.png" },
        },
      },
    ];
    const signed = signFileUrlsInRows(rows, now)[0]!.data as Record<string, { url: string }>;
    expect(signed.fromS3?.url.startsWith("/api/workspaces/ws1/files/")).toBe(true);
    expect(signed.fromDisk?.url.startsWith("/files/ws1/")).toBe(true);
  });

  it("produces a signature the two routes both accept", () => {
    // One payload — `<workspaceId>/<path below it>` — so `verifyFileSig` is
    // the single answer to "who may read this object", whichever route asks.
    const disk = signFileUrl("ws1", "app1/typ1/x.png", now, 600, "static");
    const api = signFileUrl("ws1", "app1/typ1/x.png", now, 600, "api");
    expect(parse(disk).sig).toBe(parse(api).sig);
  });
});
