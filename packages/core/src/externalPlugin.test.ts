import { describe, expect, it } from "vitest";
import {
  externalPluginManifestSchema,
  externalViewKind,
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

  it("requires at least one view and caps the list", () => {
    expect(externalPluginManifestSchema.safeParse({ ...valid, views: [] }).success).toBe(false);
    const many = { ...valid, views: Array.from({ length: 11 }, () => valid.views[0]!) };
    expect(externalPluginManifestSchema.safeParse(many).success).toBe(false);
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
