import { and, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import {
  collectRefIds,
  displayValueOf,
  fullPathTypeIds,
  RELATION_KINDS,
  targetTypeIdOf,
  USER_KINDS,
} from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { labelUsers } from "../modules/authorNames";
import { labelEntries } from "../modules/entries/labelEntries";
import { type Reader, readAccessOfType } from "../modules/entries/read";
import { readerFilter } from "../modules/entries/readerFilter";
import { fromStorage, storageKeyOf } from "../modules/entries/storageEncoding";
import type { FieldRow } from "../modules/entries/validate";
import { resolveRequestZone } from "../modules/requestZone";
import { registry } from "../plugins";

/** What a screen can hold before it stops being read as a grid. */
const MAX_ROWS = 300;
const MAX_COLUMNS = 60;
/** How many records of an axis are named to find the first of them by name. */
const MAX_NAMED = 2000;
/** As many links as `collectRefIds` names in one go. */
const NAMED_AT_ONCE = 500;
/** More than one record can share a square, so squares do not bound this. */
const MAX_CELLS = 20_000;

interface Heading {
  key: string;
  label: string;
}

type Db = Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];

class Refused extends Error {
  constructor(
    readonly status: 400 | 403,
    message: string,
  ) {
    super(message);
  }
}

/** One link or one option: a field whose value names one row. */
function optionsOf(field: FieldRow): string[] | null {
  if (!["dropdownselect", "valueselect", "buttonselect"].includes(field.kind)) return null;
  const { options } = (field.config ?? {}) as { options?: unknown };
  return Array.isArray(options) ? options.map(String) : [];
}

/**
 * B170 — a table seen as a grid: one of its fields down, one across, and what
 * a third says where they meet.
 *
 * Its own route because of what is *not* in the table. A customer's sites and
 * the suppliers that could serve them are rows of two other tables, and the
 * grid's use is the squares where nothing is recorded yet; a list of the
 * records that exist cannot say which are missing.
 */
export default async function matrixRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/matrix",
    {
      schema: {
        summary: "A table as a grid of two of its fields",
        description:
          "`rowFieldId` and `columnFieldId` each name a single link or an option field; `valueFieldId` " +
          "is what each square holds. Headings are every record linked to could be, used or not. " +
          "`rowsBy` names a field of the row's own table and `rowsIn` the value to keep. A cell the " +
          "`filterTree` leaves out comes back with `hidden: true` and no value.",
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const query = request.query as Partial<
        Record<
          | "typeId"
          | "rowFieldId"
          | "columnFieldId"
          | "valueFieldId"
          | "rowsBy"
          | "rowsIn"
          | "filterTree",
          string
        >
      >;
      const { typeId, rowFieldId, columnFieldId, valueFieldId } = query;
      if (!typeId || !rowFieldId || !columnFieldId || !valueFieldId)
        return reply
          .code(400)
          .send({ error: "typeId, rowFieldId, columnFieldId and valueFieldId are required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const scope = {
        db,
        workspaceId,
        appId,
        reader: { role: currentRole(request), userId: currentUserId(request) },
        zone: await resolveRequestZone(request, workspaceId),
      };
      try {
        const access = await readAccessOfType(db, workspaceId, typeId, scope.reader);
        if (access.denied) throw new Refused(403, "you don't have access to this data type");
        const fieldOf = (id: string) => {
          const field = access.fields.find((candidate) => candidate.id === id);
          if (!field) throw new Refused(400, `unknown field ${id}`);
          if (!access.canRead(id))
            throw new Refused(403, `you don't have access to "${field.name}"`);
          return field;
        };
        const [rowField, columnField, valueField] = [
          fieldOf(rowFieldId),
          fieldOf(columnFieldId),
          fieldOf(valueFieldId),
        ];
        if (rowField.id === columnField.id)
          throw new Refused(400, "rows and columns must be two different fields");
        const filter = readerFilter(access, query.filterTree, scope.zone);
        if (!filter.ok) throw new Refused(filter.status, filter.error);

        const [rows, columns] = await Promise.all([
          headingsOf(scope, rowField, MAX_ROWS, query.rowsBy, query.rowsIn),
          headingsOf(scope, columnField, MAX_COLUMNS),
        ]);

        const table = entryTableFor(typeId);
        const at = (field: FieldRow) => sql<string>`${table.data}->>${storageKeyOf(field)}`;
        const [across, down] = [columns, rows].map((axis) =>
          axis.headings.map((heading) => heading.key),
        ) as [string[], string[]];
        const found =
          across.length === 0 || down.length === 0
            ? []
            : await db
                .select({
                  id: table.id,
                  data: table.data,
                  // Null, for a comparison with a value that is not there, is no.
                  passes: filter.condition
                    ? sql<boolean>`coalesce((${filter.condition}), false)`
                    : sql<boolean>`true`,
                })
                .from(table)
                .where(
                  and(
                    eq(table.workspaceId, workspaceId),
                    eq(table.appId, appId),
                    ...access.rowConditions,
                    inArray(at(rowField), down),
                    inArray(at(columnField), across),
                  ),
                )
                .orderBy(table.id)
                .limit(MAX_CELLS + 1);
        const cells = found.slice(0, MAX_CELLS).map((record) => {
          const data = access.scrub(fromStorage(access.fields, record.data));
          return {
            id: record.id,
            row: data[rowField.id],
            column: data[columnField.id],
            // Said to be there and not what it is: an empty square invites
            // somebody to add the record the filter is hiding.
            ...(record.passes ? { value: data[valueField.id] ?? null } : { hidden: true }),
          };
        });
        return {
          rows: rows.headings,
          columns: columns.headings,
          groups: rows.groups,
          truncated: {
            rows: rows.truncated,
            columns: columns.truncated,
            cells: found.length > MAX_CELLS,
          },
          cells,
          names: await namesIn(
            scope,
            valueField,
            cells.map((cell) => ("value" in cell ? cell.value : null)),
          ),
        };
      } catch (error) {
        if (error instanceof Refused)
          return reply.code(error.status).send({ error: error.message });
        throw error;
      }
    },
  );
}

interface Scope {
  db: Db;
  workspaceId: string;
  appId: string;
  reader: Reader;
  zone: string;
}

/**
 * What links and people in the squares are called. A cell only knows the names
 * its page of records came with, and the grid is not that page.
 */
async function namesIn(scope: Scope, field: FieldRow, values: unknown[]) {
  const names = { refs: {} as Record<string, string>, users: {} as Record<string, string> };
  if (!RELATION_KINDS.has(field.kind) && !USER_KINDS.has(field.kind)) return names;
  // In parts, because one call names so many and leaves the rest as ids.
  for (let at = 0; at < values.length; at += NAMED_AT_ONCE) {
    const { entryIdsByType, userIds } = collectRefIds(
      [field],
      values.slice(at, at + NAMED_AT_ONCE).map((value) => ({ data: { [field.id]: value } })),
    );
    const [refs, users] = await Promise.all([
      labelEntries(
        scope.db,
        scope.workspaceId,
        entryIdsByType,
        scope.reader.role,
        scope.reader.userId,
        fullPathTypeIds([field]),
      ),
      labelUsers(userIds),
    ]);
    Object.assign(names.refs, refs);
    Object.assign(names.users, users);
  }
  return names;
}

/** Every heading an axis can have, by name. */
async function headingsOf(
  scope: Scope,
  field: FieldRow,
  max: number,
  narrowBy?: string,
  narrowTo?: string,
): Promise<{ headings: Heading[]; truncated: boolean; groups: Heading[] | null }> {
  const options = optionsOf(field);
  if (options)
    return {
      headings: options.slice(0, max).map((option) => ({ key: option, label: option })),
      truncated: options.length > max,
      groups: null,
    };
  const target = targetTypeIdOf(field);
  // Several links would put one record in several squares, and editing one of
  // them would change the others.
  if (!target || !RELATION_KINDS.has(field.kind) || field.kind === "multiselect")
    throw new Refused(400, `"${field.name}" is not a single link or an option field`);
  const access = await readAccessOfType(scope.db, scope.workspaceId, target, scope.reader);
  if (access.denied)
    throw new Refused(403, `you don't have access to the records "${field.name}" links to`);

  let groups: Heading[] | null = null;
  let only: SQL | undefined;
  if (narrowBy) {
    const by = access.fields.find((candidate) => candidate.id === narrowBy);
    if (!by || !access.canRead(by.id)) throw new Refused(400, "rowsBy is not a field of the rows");
    groups = (await headingsOf(scope, by, MAX_NAMED)).headings;
    if (narrowTo) only = sql`${entryTableFor(target).data}->>${storageKeyOf(by)} = ${narrowTo}`;
  }
  const named = await namesOf(scope, target, access, only);
  return {
    headings: named.headings.slice(0, max),
    truncated: named.truncated || named.headings.length > max,
    groups,
  };
}

async function namesOf(
  scope: Scope,
  typeId: string,
  access: Awaited<ReturnType<typeof readAccessOfType>>,
  only: SQL | undefined,
): Promise<{ headings: Heading[]; truncated: boolean }> {
  const table = entryTableFor(typeId);
  const records = await scope.db
    .select({ id: table.id, data: table.data })
    .from(table)
    .where(
      and(
        eq(table.workspaceId, scope.workspaceId),
        eq(table.appId, scope.appId),
        ...access.rowConditions,
        only,
      ),
    )
    .orderBy(table.id)
    .limit(MAX_NAMED + 1);
  return {
    truncated: records.length > MAX_NAMED,
    headings: records
      .slice(0, MAX_NAMED)
      .map((record) => ({
        key: record.id,
        label: displayValueOf(
          access.fields,
          access.scrub(fromStorage(access.fields, record.data)),
          registry,
          record.id,
          scope.zone,
          access.config,
        ),
      }))
      // A label is made of several fields and formatted here, so the database
      // cannot order by it. Numeric, so that site 10 follows site 9.
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
  };
}
