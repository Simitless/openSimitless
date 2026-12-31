import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { requireAppAccess } from "../auth/appAccess";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { dataDbForWorkspace } from "../db/routing";
import { closesAt, openFirst } from "../modules/entries/closing";
import { displayValueOf, targetTypeIdOf } from "../modules/entries/display";
import { entryTableFor } from "../modules/entries/entryTable";
import { namesIn } from "../modules/entries/namesIn";
import { type Reader, readAccessOfType } from "../modules/entries/read";
import { readerFilter } from "../modules/entries/readerFilter";
import { fromStorage, storageKeyOf } from "../modules/entries/storageEncoding";
import type { FieldRow } from "../modules/entries/validate";
import { resolveRequestZone } from "../modules/requestZone";
import { registry } from "../plugins";

/** Requests drawn, and requests looked through to find the ones still open. */
const MAX_GROUPS = 100;
const MAX_LOOKED_AT = 1000;
const MAX_RECORDS = 5000;

/**
 * B171 — the answers to each request, side by side.
 *
 * Asked from the table of answers, because that is where the numbers are, and
 * led by the requests, because a request nobody has answered is the one that
 * matters most and has no answer to be found through.
 */
export default async function compareRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);

  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/compare",
    {
      schema: {
        summary: "Records side by side under the record they answer",
        description:
          "`groupFieldId` is the link to the request and `fieldIds` (comma-separated) the values to " +
          "return for each answer. Of the request's own table: `deadlineFieldId` keeps the open ones, " +
          "soonest first (`all=1` for every one, latest first); `choiceFieldId` and `expectedFieldId` " +
          "are returned with it. An answer the `filterTree` leaves out comes back with `hidden: true`.",
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const query = request.query as Partial<
        Record<
          | "typeId"
          | "groupFieldId"
          | "fieldIds"
          | "whoFieldId"
          | "deadlineFieldId"
          | "choiceFieldId"
          | "expectedFieldId"
          | "all"
          | "filterTree",
          string
        >
      >;
      const { typeId, groupFieldId } = query;
      if (!typeId || !groupFieldId)
        return reply.code(400).send({ error: "typeId and groupFieldId are required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const reader: Reader = { role: currentRole(request), userId: currentUserId(request) };
      const zone = await resolveRequestZone(request, workspaceId);

      const access = await readAccessOfType(db, workspaceId, typeId, reader);
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const groupField = access.fields.find((field) => field.id === groupFieldId);
      const requestType = groupField ? targetTypeIdOf(groupField) : null;
      if (!groupField || !requestType || groupField.kind === "multiselect")
        return reply.code(400).send({ error: "groupFieldId is not a single link" });
      const requests = await readAccessOfType(db, workspaceId, requestType, reader);
      if (requests.denied || !access.canRead(groupField.id))
        return reply.code(403).send({ error: "you don't have access to the requests" });
      const filter = readerFilter(access, query.filterTree, zone);
      if (!filter.ok) return reply.code(filter.status).send({ error: filter.error });

      // Named and not readable is left out rather than refused: a view is
      // shared, and a reader without one of its columns still has the others.
      const readable = (from: typeof access, id: string | undefined): FieldRow | undefined =>
        from.fields.find((field) => field.id === id && from.canRead(field.id));
      const shown = (query.fieldIds ?? "")
        .split(",")
        .map((id) => readable(access, id))
        .filter((field) => field !== undefined);
      const who = readable(access, query.whoFieldId);
      const deadline = readable(requests, query.deadlineFieldId);
      const choice = readable(requests, query.choiceFieldId);
      const expected = readable(requests, query.expectedFieldId);

      const requestTable = entryTableFor(requestType);
      // The latest deadlines first: the open ones are all among them, however
      // many years of closed ones there are behind.
      const order: SQL = deadline
        ? sql`nullif(${requestTable.data}->>${storageKeyOf(deadline)}, '') desc nulls last`
        : desc(requestTable.createdAt);
      const looked = await db
        .select({ id: requestTable.id, data: requestTable.data })
        .from(requestTable)
        .where(
          and(
            eq(requestTable.workspaceId, workspaceId),
            eq(requestTable.appId, appId),
            ...requests.rowConditions,
          ),
        )
        .orderBy(order, desc(requestTable.id))
        .limit(MAX_LOOKED_AT);
      const kept = openFirst(
        looked.map((row) => {
          const data = requests.scrub(fromStorage(requests.fields, row.data));
          return {
            id: row.id,
            data,
            closesAt: deadline ? closesAt(deadline, data[deadline.id], zone) : null,
          };
        }),
        new Date(),
        query.all === "1",
      );
      const groups = kept.slice(0, MAX_GROUPS);

      const table = entryTableFor(typeId);
      const link = sql<string>`${table.data}->>${storageKeyOf(groupField)}`;
      const found =
        groups.length === 0
          ? []
          : await db
              .select({
                id: table.id,
                data: table.data,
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
                  inArray(
                    link,
                    groups.map((group) => group.id),
                  ),
                ),
              )
              .orderBy(table.id)
              .limit(MAX_RECORDS + 1);
      const records = found.slice(0, MAX_RECORDS).map((row) => {
        const data = access.scrub(fromStorage(access.fields, row.data));
        const values = Object.fromEntries(
          // Hidden by the filter: who it is from, so that they are not listed
          // as having sent nothing, and not what they said.
          (row.passes ? shown : []).concat(who ?? []).map((field) => [field.id, data[field.id]]),
        );
        return {
          id: row.id,
          group: data[groupField.id] as string,
          data: values,
          ...(row.passes ? {} : { hidden: true }),
        };
      });
      const scope = { db, workspaceId, reader };
      const [names, expectedNames] = await Promise.all([
        namesIn(scope, who ? [...shown, who] : shown, records),
        namesIn(scope, expected ? [expected] : [], groups),
      ]);
      return {
        groups: groups.map((group) => ({
          id: group.id,
          label: displayValueOf(
            requests.fields,
            group.data,
            registry,
            group.id,
            zone,
            requests.config,
          ),
          closesAt: group.closesAt,
          chosen: choice ? (group.data[choice.id] ?? null) : null,
          expected: expected ? [group.data[expected.id] ?? []].flat() : [],
        })),
        records,
        names: {
          refs: { ...names.refs, ...expectedNames.refs },
          users: names.users,
        },
        truncated: kept.length > MAX_GROUPS || found.length > MAX_RECORDS,
      };
    },
  );
}
