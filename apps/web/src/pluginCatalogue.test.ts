import { describe, expect, it } from "vitest";
import { readPluginCatalogue } from "./pluginCatalogue";

/**
 * A catalogue is a list of bookmarks fetched from wherever a deployment
 * points, so it is untrusted input twice over: the document, and every row
 * in it. These refusals are the whole of its safety — an entry only ever
 * pre-fills the install box, and the manifest it names is validated again
 * when the install actually happens.
 */

const entry = {
  name: "com.example.timeline",
  displayName: "Timeline",
  description: "A timeline view",
  manifestUrl: "https://plugins.example.com/plugin.json",
};

describe("readPluginCatalogue", () => {
  it("reads the canonical shape and defaults an absent description", () => {
    const { description: _dropped, ...noDescription } = entry;
    expect(readPluginCatalogue({ entries: [entry, noDescription] })).toEqual([
      { ...entry, homepage: undefined },
      { ...noDescription, description: "", homepage: undefined },
    ]);
  });

  it("drops a javascript: bookmark — it would be pre-filled into a form", () => {
    const read = readPluginCatalogue({
      entries: [{ ...entry, manifestUrl: "javascript:alert(1)" }, entry],
    });
    expect(read.map((row) => row.name)).toEqual([entry.name]);
  });

  it("drops a javascript: homepage while keeping the entry itself", () => {
    const [read] = readPluginCatalogue({
      entries: [{ ...entry, homepage: "javascript:alert(1)" }],
    });
    expect(read?.name).toBe(entry.name);
    expect(read?.homepage, "a bad link is dropped, not rendered").toBeUndefined();
  });

  it("drops one malformed row rather than the whole catalogue", () => {
    const read = readPluginCatalogue({ entries: [{ name: "" }, "nope", null, entry] });
    expect(
      read.map((row) => row.name),
      "a bad row must not take discovery away from the good ones",
    ).toEqual([entry.name]);
  });

  it("returns nothing for a document that is not a catalogue at all", () => {
    for (const document of [null, "nope", 42, {}, { entries: "x" }, []]) {
      expect(readPluginCatalogue(document), JSON.stringify(document)).toEqual([]);
    }
  });
});
