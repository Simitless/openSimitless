/** Loosely typed — Notion's property union has ~20 members and this only reads a handful of keys per branch. */
export type NotionProperty = { type: string } & Record<string, unknown>;

interface RichTextItem {
  plain_text?: string;
}

function joinRichText(items: unknown): string {
  return Array.isArray(items)
    ? items.map((item: RichTextItem) => item.plain_text ?? "").join("")
    : "";
}

/**
 * Notion's property value is a type-tagged, often deeply nested shape (a
 * select is `{select: {name}}`, a formula is `{formula: {type, string?,
 * number?, ...}}`) — this reduces each to the plain scalar/string a maker's
 * field actually wants, the same job `rowsToEntryData` leaves to a connector
 * rather than the host, since only the connector knows its source's shape.
 * Pure, so it is unit-testable without hitting Notion's API.
 */
export function flattenNotionProperty(prop: NotionProperty): unknown {
  switch (prop.type) {
    case "title":
    case "rich_text":
      return joinRichText(prop[prop.type]);
    case "number":
      return prop.number ?? null;
    case "checkbox":
      return Boolean(prop.checkbox);
    case "select":
    case "status": {
      const value = prop[prop.type] as { name?: string } | null;
      return value?.name ?? null;
    }
    case "multi_select": {
      const values = prop.multi_select as { name?: string }[] | undefined;
      return (values ?? []).map((value) => value.name ?? "").join(", ");
    }
    case "date": {
      const value = prop.date as { start?: string; end?: string | null } | null;
      if (!value?.start) return null;
      return value.end ? `${value.start}..${value.end}` : value.start;
    }
    case "url":
    case "email":
    case "phone_number":
    case "created_time":
    case "last_edited_time":
      return prop[prop.type] ?? null;
    case "people": {
      const people = prop.people as { name?: string; id: string }[] | undefined;
      return (people ?? []).map((person) => person.name ?? person.id).join(", ");
    }
    case "created_by":
    case "last_edited_by": {
      const person = prop[prop.type] as { name?: string; id: string } | undefined;
      return person?.name ?? person?.id ?? null;
    }
    case "files": {
      const files = prop.files as { name?: string }[] | undefined;
      return (files ?? []).map((file) => file.name ?? "").join(", ");
    }
    case "relation": {
      const relations = prop.relation as { id: string }[] | undefined;
      return (relations ?? []).map((relation) => relation.id).join(", ");
    }
    case "unique_id": {
      const value = prop.unique_id as { prefix?: string | null; number?: number } | undefined;
      if (value === undefined) return null;
      return value.prefix ? `${value.prefix}-${value.number}` : (value.number ?? null);
    }
    case "formula":
    case "rollup": {
      const inner = prop[prop.type] as
        | { type?: string; string?: string; number?: number; boolean?: boolean; date?: unknown }
        | undefined;
      if (!inner) return null;
      if (inner.type === "string") return inner.string ?? null;
      if (inner.type === "number") return inner.number ?? null;
      if (inner.type === "boolean") return Boolean(inner.boolean);
      if (inner.type === "date") return flattenNotionProperty({ type: "date", date: inner.date });
      return null; // rollup "array" and anything else unhandled
    }
    default:
      return null;
  }
}
