# @simitless/plugin-sdk

Typed contracts for extending [Simitless](https://simitless.com) — the no-code
data platform. Field kinds, views, exporters, importers, connectors, workflow
steps, dashboard widgets and email transports are all plugins written against
this package, including every one the platform ships with.

**MIT**, deliberately, while the platform itself is AGPL: an addon you write is
yours to licence however you like.

## A field kind

```ts
import { defineFieldType, definePlugin, valid, invalid } from "@simitless/plugin-sdk";
import { z } from "zod";

const siret = defineFieldType({
  kind: "siret",
  name: "SIRET",
  operators: ["eq", "neq", "contains", "empty", "notEmpty"],
  value: z.string().regex(/^\d{14}$/, "a SIRET is 14 digits"),
  config: z.object({ headOfficeOnly: z.boolean().optional() }),
  validate: (value, config) =>
    config.headOfficeOnly && !value.endsWith("00001")
      ? invalid("not a head office")
      : valid,
  toText: (value) => value.replace(/(\d{3})(\d{3})(\d{3})(\d{5})/, "$1 $2 $3 $4"),
});

export default definePlugin({
  name: "@acme/field-siret",
  version: "1.0.0",
  fieldTypes: [siret],
});
```

`defineFieldType` infers the hook signatures from the two zod schemas, so the
platform parses a value and a config at the boundary and every hook below is
typed rather than asserted. A malformed config is refused where it is written
instead of throwing somewhere downstream.

## What is in here

**`@simitless/plugin-sdk`** — the contracts and the pure helpers: field types,
views, app views, exporters, importers, connectors, workflow triggers and
actions, widgets, email transports; entry validation, the cell envelope, entity
ids, time-zone conversion, ReDoS-safe regex, embed parsing.

**`@simitless/plugin-sdk/client`** — the React side: `HelpTip`, `DisplayZone`,
`DateFormatContext`, `EmbedContext`, and the client-side view/field props. React
is an optional peer, so a server-only plugin never pulls it in.

## Writing one

Every hook is documented where it is declared, so the shipped `.d.ts` files are
the reference — `FieldTypePlugin`, `ExporterPlugin`, `ConnectorPlugin`,
`WorkflowTriggerPlugin`, `WorkflowActionPlugin`, `DocumentRendererPlugin`,
`FormulaFunctionPlugin` and `EmailTransportPlugin` here, `ViewPlugin`,
`AppViewPlugin`, `ImporterPlugin` and `WidgetPlugin` in `/client` because they
carry React. Start from the example above and let the two zod schemas drive the
types.

The 53 plugins the platform ships with are the fuller reference — `field-*` for
kinds, `view-*` for views — and so is `docs/DESIGN-FIELD-TYPES.md`, which is
where the reasoning for each hook lives. Both are in the platform repository,
which is not public yet; ask at [simitless.com](https://simitless.com).

A deployment loads plugins from its own registry, so getting yours in front of
one is a conversation with whoever runs it.

## Licence

MIT.
