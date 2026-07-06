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

/** Container kind in the types tree; not a plugin field type. */
export const OBJECT_KIND = "object";
