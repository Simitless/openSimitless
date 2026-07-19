import { z } from "zod";

export const slugSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes only");

export const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(200),
  slug: slugSchema,
});

export const createApplicationSchema = z.object({
  name: z.string().min(1).max(200),
  slug: slugSchema,
});

export const createTypeSchema = z.object({
  parentId: z.uuid().nullish(),
  kind: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  config: z.record(z.string(), z.unknown()).default({}),
  sortOrder: z.number().int().default(0),
});

export const entryDataSchema = z.record(z.string(), z.unknown());

export const createEntrySchema = z.object({
  typeId: z.uuid(),
  data: entryDataSchema,
});

export const updateEntrySchema = z.object({
  data: entryDataSchema,
});

export const filterSchema = z.object({
  fieldId: z.uuid(),
  op: z.string().min(1).max(32),
  value: z.unknown().optional(),
});
export type EntryFilter = z.infer<typeof filterSchema>;

export const perspectiveConfigSchema = z
  .object({
    visibleFieldIds: z.array(z.uuid()).optional(),
    groupByFieldId: z.uuid().optional(),
    dateFieldId: z.uuid().optional(),
    filters: z.array(filterSchema).optional(),
  })
  .loose();

export const createPerspectiveSchema = z.object({
  typeId: z.uuid(),
  name: z.string().min(1).max(200),
  viewKind: z.string().min(1).max(64).default("table"),
  config: perspectiveConfigSchema.default({}),
});

export const updatePerspectiveSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  viewKind: z.string().min(1).max(64).optional(),
  config: perspectiveConfigSchema.optional(),
});

export const dashboardWidgetSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["stat", "graph"]),
  title: z.string().max(200).default(""),
  typeId: z.uuid(),
  config: z
    .object({
      agg: z.enum(["count", "sum", "avg", "min", "max"]).default("count"),
      fieldId: z.uuid().optional(),
      groupByFieldId: z.uuid().optional(),
      graphType: z.enum(["bar", "line", "pie"]).optional(),
    })
    .loose()
    .default({ agg: "count" }),
});

export const createDashboardSchema = z.object({
  name: z.string().min(1).max(200),
  widgets: z.array(dashboardWidgetSchema).default([]),
});

export const updateDashboardSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  widgets: z.array(dashboardWidgetSchema).optional(),
});

/** Container kind in the types tree; not a plugin field type. */
export const OBJECT_KIND = "object";
