import { describe, expect, it } from "vitest";
import { indexesFor, indexName, isIndexRequested } from "./fieldIndexes";
import type { FieldRow } from "./validate";

const field = (kind: string, config: Record<string, unknown> = {}): FieldRow => ({
  id: "typ_01kym9wg83ewntrgwz5vhydrfz",
  kind,
  name: "F",
  config,
  storageKey: "a",
});

describe("index names", () => {
  it("derives the name from the field id", () => {
    // Derived, never stored — the same rule table names follow, so a name and
    // the thing it names cannot drift apart.
    expect(indexName("typ_01kym9wg83ewntrgwz5vhydrfz", "value")).toBe(
      "ix_typ_01kym9wg83ewntrgwz5vhydrfz_v",
    );
  });

  it("stays inside Postgres's identifier limit", () => {
    // 63 bytes, and a longer name is silently TRUNCATED rather than rejected —
    // two truncated names would collide two fields onto one index.
    expect(indexName(`typ_${"a".repeat(50)}`, "sort").length).toBeLessThanOrEqual(63);
  });

  it("refuses anything that is not a field id", () => {
    // The result goes straight into DDL.
    for (const bad of ["", "entries", 'typ_x"; DROP TABLE types; --', "typ_UPPER"]) {
      expect(() => indexName(bad, "value"), bad).toThrow(/refusing to build an index name/);
    }
  });
});

describe("which indexes a field wants", () => {
  it("gives a numeric field ONE index, serving both filter and sort", () => {
    // The payoff for filters and sorts emitting the same guarded expression
    // (DESIGN-STORAGE.md §5).
    const indexes = indexesFor(field("number"), null);
    expect(indexes).toHaveLength(1);
    expect(indexes[0]?.expression).toContain("::numeric");
  });

  it("gives a text field TWO, because its filter and sort compare differently", () => {
    const indexes = indexesFor(field("text"), null);
    expect(indexes.map((index) => index.purpose)).toEqual(["value", "sort"]);
    expect(indexes[0]?.expression).toBe("data->>'a'");
    expect(indexes[1]?.expression).toBe("lower(data->>'a')");
  });

  it("adds a trigram index for `contains` only where pg_trgm exists", () => {
    // Data migrations may not create extensions, so the index degrades to
    // absent rather than making the whole build fail on a database without it.
    expect(indexesFor(field("text"), null).map((i) => i.purpose)).not.toContain("text");
    const withTrigram = indexesFor(field("text"), '"public".gin_trgm_ops');
    expect(withTrigram.at(-1)).toMatchObject({ using: "gin", opclass: '"public".gin_trgm_ops' });
  });

  it("SCHEMA-QUALIFIES the trigram operator class", () => {
    // A bare `gin_trgm_ops` is unresolvable on a data connection: `public` is
    // deliberately off its search_path (routing.ts), and that is where
    // `CREATE EXTENSION pg_trgm` puts the operator class. The DDL then raises
    // 42704 — and since the trigram index is built last, that throw used to
    // skip the ANALYZE the other two indexes depend on to be usable at all.
    const [trigram] = indexesFor(field("text"), '"ext".gin_trgm_ops').slice(-1);
    expect(trigram?.opclass).toMatch(/^"[^"]+"\.gin_trgm_ops$/);
  });

  it("never emits a bind parameter, which an index cannot take", () => {
    for (const kind of ["text", "number"]) {
      for (const index of indexesFor(field(kind), '"public".gin_trgm_ops')) {
        expect(index.expression, `${kind}/${index.purpose}`).not.toMatch(/\$\d/);
      }
    }
  });
});

describe("the field-editor toggle (§10 Q1)", () => {
  it("is off unless explicitly set", () => {
    expect(isIndexRequested(field("text"))).toBe(false);
    expect(isIndexRequested(field("text", { indexed: "yes" }))).toBe(false);
    expect(isIndexRequested(field("text", { indexed: true }))).toBe(true);
  });
});
