import Ajv2020 from "ajv/dist/2020";
import type { FastifyInstance } from "fastify";
import { beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "./app";
import { registry } from "./plugins";

/**
 * The limit for the two pieces of work here that are CPU-bound and synchronous:
 * building the app, and compiling every component as a JSON Schema.
 *
 * Each takes about a quarter of a second alone, and the default is five. That is
 * a wide margin on a developer's machine and not on CI, where `turbo run
 * typecheck test build` runs the web build, sixty typechecks and the whole unit
 * suite at once on a small runner: the same test passed on one run and timed
 * out on the next, on identical code, and four busy loops per core is enough to
 * make it five times slower locally. The test asserts that the schemas compile,
 * not how fast, so the limit only has to be longer than a loaded machine needs
 * and shorter than a hang.
 */
const SLOW_UNDER_LOAD = 60_000;

/**
 * The per-kind components of DESIGN-FIELD-TYPES.md §6, checked by compiling
 * them and running real values through them rather than by reading them.
 *
 * The document is published for machines: a client generator, an MCP tool, an
 * agent. A component that looks right and rejects every value it describes is
 * worse than no component, and that is not hypothetical — see the `oneOf` test
 * below, which is the shape §6 asks for and the shape that cannot work until
 * the values carry a tag.
 */
describe("field-type components in the OpenAPI document", () => {
  let app: FastifyInstance;
  let schemas: Record<string, unknown>;
  let ajv: Ajv2020;

  beforeAll(async () => {
    app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/openapi.json" });
    expect(response.statusCode).toBe(200);
    schemas = response.json().components.schemas;
    // One instance, registered once. Building it per `compile()` call made the
    // whole-catalogue test quadratic — 117 components × 117 registrations —
    // which passed locally in ~2s and timed out on CI.
    ajv = new Ajv2020({ strict: false, allErrors: false });
    for (const [name, schema] of Object.entries(schemas))
      ajv.addSchema(schema as object, `#/components/schemas/${name}`);
  }, SLOW_UNDER_LOAD);

  /** Compile against the shared instance; ajv caches by `$ref`. */
  function compile(root: unknown) {
    return ajv.compile(root as object);
  }

  it("names a value and a config component for every registered kind", () => {
    const missing = registry
      .listFieldTypes()
      .map((type) => type.kind.charAt(0).toUpperCase() + type.kind.slice(1))
      .flatMap((name) =>
        [`${name}Value`, `${name}Config`].filter((component) => !(component in schemas)),
      );
    expect(missing).toEqual([]);
  });

  it(
    "compiles every component as JSON Schema 2020-12",
    () => {
      const broken = Object.keys(schemas).filter((name) => {
        try {
          compile({ $ref: `#/components/schemas/${name}` });
          return false;
        } catch {
          return true;
        }
      });
      expect(broken).toEqual([]);
    },
    SLOW_UNDER_LOAD,
  );

  it("leaves no $ref dangling and no component unreachable", () => {
    const document = JSON.stringify(schemas);
    const referenced = new Set(
      [...document.matchAll(/"#\/components\/schemas\/([A-Za-z0-9_]+)"/g)].map((m) => m[1]!),
    );
    expect([...referenced].filter((name) => !(name in schemas))).toEqual([]);
  });

  it("accepts a real value of every shape through FieldValue", () => {
    const validate = compile({ $ref: "#/components/schemas/FieldValue" });
    const samples: [string, unknown][] = [
      ["text", "hello"],
      ["number", 42],
      ["tags", ["a", "b"]],
      ["boolean", true],
      ["rating", 4],
      ["indexselect", 2],
      ["latlng", { lat: 48.85, lng: 2.35 }],
      ["startend", { start: "2026-07-31T09:00", end: "2026-07-31T10:00" }],
      ["file", { url: "/files/a.png", name: "a.png" }],
      ["namedlink", { url: "https://example.com", name: "Home" }],
      ["geoshape", { type: "LineString", coordinates: [] }],
    ];
    expect(samples.filter(([, value]) => !validate(value)).map(([kind]) => kind)).toEqual([]);
  });

  /**
   * The reason `FieldValue` is `anyOf` and not the `oneOf` §6 asks for.
   *
   * `oneOf` demands exactly one member match. 56 kinds share 22 distinct value
   * shapes — sixteen store a plain string — and `button` and `calculation`
   * accept anything at all, so every value matches at least two members. The
   * discriminated form needs a `kind` on the wire, which is the `Cell` sweep.
   */
  it("would reject every value if the union were oneOf", () => {
    const union = schemas.FieldValue as { anyOf: unknown[] };
    const validate = compile({ oneOf: union.anyOf });
    const values: unknown[] = ["hello", 42, ["a"], true, { lat: 1, lng: 2 }];
    expect(values.filter((value) => validate(value))).toEqual([]);
  });

  /**
   * The claim the whole `Cell` sweep rests on: a tag makes the union
   * discriminable where the untagged one could not be. `FieldValue` still
   * cannot be a `oneOf` — 56 kinds, 22 shapes — and `Cell` now can, because
   * every variant pins `kind` to a different constant.
   */
  it("makes the union discriminable — Cell as oneOf accepts exactly one variant", () => {
    const validate = compile({ $ref: "#/components/schemas/Cell" });
    const cells: [string, unknown][] = [
      ["text", { kind: "text", value: "hello" }],
      ["number", { kind: "number", value: 42 }],
      ["tags", { kind: "tags", value: ["a"] }],
      ["latlng", { kind: "latlng", value: { lat: 1, lng: 2 } }],
      ["an invalid cell", { kind: "number", value: null, invalid: true, raw: "x", error: "why" }],
      ["a null value", { kind: "text", value: null }],
    ];
    expect(cells.filter(([, cell]) => !validate(cell)).map(([what]) => what)).toEqual([]);
  });

  it("rejects a cell whose value does not match its kind", () => {
    const validate = compile({ $ref: "#/components/schemas/Cell" });
    // `tags` stores a list of strings, so a bare string is not one of them.
    expect(validate({ kind: "tags", value: "not-a-list" })).toBe(false);
    expect(validate({ kind: "nosuchkind", value: 1 })).toBe(false);
  });

  it("names every registered kind in the discriminator mapping", () => {
    const cell = schemas.Cell as {
      oneOf: unknown[];
      discriminator: { propertyName: string; mapping: Record<string, string> };
    };
    expect(cell.discriminator.propertyName).toBe("kind");
    const kinds = registry.listFieldTypes().map((type) => type.kind);
    expect(kinds.filter((kind) => !(kind in cell.discriminator.mapping))).toEqual([]);
    expect(cell.oneOf.length).toBe(kinds.length);
  });

  it("describes a record's data map as field id → value", () => {
    const validate = compile({ $ref: "#/components/schemas/EntryData" });
    expect(validate({ typ_a: "hello", typ_b: 42, typ_c: ["x"] })).toBe(true);
    expect(validate("not a map")).toBe(false);
  });
});
