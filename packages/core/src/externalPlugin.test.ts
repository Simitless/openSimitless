import { describe, expect, it } from "vitest";
import {
  externalPluginManifestSchema,
  externalViewKind,
  manifestOffersSomething,
  parseExternalViewKind,
} from "./externalPlugin";

/**
 * The manifest is the whole install surface — the server stores what passes
 * here and nothing else, so the refusals ARE the security posture: no
 * javascript: URLs, no unbounded strings, no kind that could collide with a
 * built-in registry name.
 */

const valid = {
  name: "com.example.timeline",
  version: "1.0.0",
  displayName: "Timeline",
  views: [{ kind: "timeline", name: "Timeline", url: "https://plugins.example.com/view.html" }],
};

describe("externalPluginManifestSchema", () => {
  it("accepts the canonical shape, http and https alike", () => {
    expect(externalPluginManifestSchema.safeParse(valid).success).toBe(true);
    const local = {
      ...valid,
      views: [{ ...valid.views[0]!, url: "http://localhost:5990/view.html" }],
    };
    expect(externalPluginManifestSchema.safeParse(local).success).toBe(true);
  });

  it("refuses non-http(s) view URLs — javascript: and data: are code, not pages", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,<script>1</script>", "/relative"]) {
      const manifest = { ...valid, views: [{ ...valid.views[0]!, url }] };
      expect(externalPluginManifestSchema.safeParse(manifest).success, url).toBe(false);
    }
  });

  it("refuses a name that could not namespace a kind", () => {
    for (const name of ["", "UPPER", "has space", "a", "x".repeat(65)]) {
      expect(externalPluginManifestSchema.safeParse({ ...valid, name }).success, name).toBe(false);
    }
  });

  it("caps the view list", () => {
    const many = { ...valid, views: Array.from({ length: 11 }, () => valid.views[0]!) };
    expect(externalPluginManifestSchema.safeParse(many).success).toBe(false);
  });
});

/**
 * P2 — a plugin may write, and may replace a field's editor. Both are
 * declared in the manifest the admin reviewed at install; the host checks
 * the declaration rather than trusting a runtime request, so these refusals
 * are the whole of the capability model.
 */
describe("P2 manifest additions", () => {
  it("carries a per-view write declaration, absent meaning read-only", () => {
    const parsed = externalPluginManifestSchema.parse({
      ...valid,
      views: [
        { ...valid.views[0]!, write: true },
        { ...valid.views[0]!, kind: "chart" },
      ],
    });
    expect(parsed.views[0]?.write).toBe(true);
    expect(parsed.views[1]?.write, "absent is not the same as false to a reader").toBeUndefined();
  });

  it("accepts a widgets-only plugin, and defaults both lists", () => {
    const widgetsOnly = externalPluginManifestSchema.safeParse({
      name: "com.example.colour",
      version: "1.0.0",
      displayName: "Colour",
      widgets: [
        {
          kind: "wheel",
          name: "Colour wheel",
          url: "https://plugins.example.com/wheel.html",
          for: ["text"],
        },
      ],
    });
    expect(widgetsOnly.success).toBe(true);
    expect(widgetsOnly.success && widgetsOnly.data.views).toEqual([]);
    const viewsOnly = externalPluginManifestSchema.parse(valid);
    expect(viewsOnly.widgets).toEqual([]);
  });

  it("requires a widget to name at least one field kind it stands in for", () => {
    const manifest = {
      ...valid,
      widgets: [
        { kind: "wheel", name: "Wheel", url: "https://plugins.example.com/w.html", for: [] },
      ],
    };
    expect(externalPluginManifestSchema.safeParse(manifest).success).toBe(false);
  });

  it("rejects a manifest that offers nothing at all", () => {
    const empty = externalPluginManifestSchema.parse({
      name: "com.example.nothing",
      version: "1.0.0",
      displayName: "Nothing",
    });
    expect(manifestOffersSomething(empty)).toBe(false);
    expect(manifestOffersSomething(externalPluginManifestSchema.parse(valid))).toBe(true);
  });
});

describe("external view kinds", () => {
  it("round-trips through the ext: prefix, dots in the manifest name included", () => {
    const kind = externalViewKind("com.example.timeline", "timeline");
    expect(kind).toBe("ext:com.example.timeline:timeline");
    expect(parseExternalViewKind(kind)).toEqual({
      manifestName: "com.example.timeline",
      viewKind: "timeline",
    });
  });

  it("returns null for anything that is not an ext: kind", () => {
    for (const kind of ["table", "ext:", "ext:noview:", "ext::kind"]) {
      expect(parseExternalViewKind(kind), kind).toBeNull();
    }
  });
});
