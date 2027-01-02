import { dataSchema } from "@simitless/core";
import type { RemoteColumn } from "@simitless/plugin-sdk";
import { and, eq, isNull } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { entryTableFor } from "../entries/entryTable";
import type { FieldRow } from "../entries/validate";
import type { SyncableConnector } from "./match";
import { type FieldPair, isLinkKind } from "./merge";

/**
 * B176 — a link between two records, told to a service that has its own ids.
 *
 * "This contact works at that company" can travel only where the company is
 * itself kept in step with the same service: that connector's links say which
 * record there is which record here. So a link is compared and written as the
 * part of it both sides can name (`known`), and what only one side knows
 * (`rest`) is never lost: it is put back when that side is written. Otherwise
 * a contact linked to a company not brought in yet would lose it there the
 * first time anybody here added a second one.
 *
 * Once the missing record is known, `known` grows on the side that had it, and
 * the merge takes that for what it is: a change to bring over.
 */

const { connectors, connectorLinks } = dataSchema;

export interface SplitLinks {
  /** Ids of records here, in an order that does not depend on the side. */
  known: string[];
  /** Ids only this side can name, in its own terms. */
  rest: string[];
}

const idsOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter(
    (id): id is string => typeof id === "string" && id !== "",
  );

/** One field's links, translated both ways. Pure. */
export class LinkPair {
  private readonly toRemote = new Map<string, string>();
  constructor(
    readonly pair: FieldPair,
    /** The field holds one record and not a list. */
    readonly single: boolean,
    /** Service's id → record here, for the table the field links to. */
    private readonly toEntry: Map<string, string>,
  ) {
    for (const [remoteId, entryId] of toEntry) this.toRemote.set(entryId, remoteId);
  }

  splitHere(value: unknown): SplitLinks {
    const ids = [...new Set(idsOf(value))];
    return {
      known: ids.filter((id) => this.toRemote.has(id)).sort(),
      rest: ids.filter((id) => !this.toRemote.has(id)),
    };
  }

  splitThere(value: unknown): SplitLinks {
    const ids = [...new Set(idsOf(value))];
    return {
      known: ids.flatMap((id) => this.toEntry.get(id) ?? []).sort(),
      rest: ids.filter((id) => !this.toEntry.has(id)),
    };
  }

  /** What the field here is to hold. */
  forHere(known: unknown, rest: string[]): unknown {
    const ids = idsOf(known);
    if (this.single) return ids[0] ?? rest[0] ?? null;
    const all = [...ids, ...rest];
    return all.length > 0 ? all : null;
  }

  /** What the column there is to hold. */
  forThere(known: unknown, rest: string[]): unknown {
    const all = [...idsOf(known).flatMap((id) => this.toRemote.get(id) ?? []), ...rest];
    return all.length > 0 ? all : null;
  }
}

/** Whether a connector's settings are the ones a column says its records are behind. */
const isBehind = (config: unknown, wanted: Record<string, string>) =>
  Object.entries(wanted).every(
    ([key, value]) =>
      String((config as Record<string, unknown>)[key] ?? "")
        .trim()
        .toLowerCase() === value.toLowerCase(),
  );

/** The chosen fields that are links, each with its translation. Throws when one has none. */
export async function linkPairsOf(
  db: DataDb,
  connector: SyncableConnector,
  pairs: FieldPair[],
  fieldById: Map<string, FieldRow>,
  columns: RemoteColumn[] | null,
): Promise<LinkPair[]> {
  const found: LinkPair[] = [];
  for (const pair of pairs) {
    const field = fieldById.get(pair.fieldId);
    if (!field || !isLinkKind(field.kind)) continue;
    const target = (field.config as { targetTypeId?: unknown } | null)?.targetTypeId;
    const wanted = columns?.find((column) => column.name === pair.column)?.links ?? {};
    const candidates =
      typeof target !== "string"
        ? []
        : (
            await db
              .select({ id: connectors.id, config: connectors.config })
              .from(connectors)
              .where(
                and(
                  eq(connectors.workspaceId, connector.workspaceId),
                  eq(connectors.kind, connector.kind),
                  eq(connectors.typeId, target),
                ),
              )
          ).filter(
            (row) => (row.config as Record<string, unknown>).twoWay && isBehind(row.config, wanted),
          );
    const [other, ...more] = candidates;
    if (typeof target !== "string" || !other)
      throw new Error(
        `"${field.name}": the table it links to has to be kept in step with this service as well`,
      );
    if (more.length > 0)
      throw new Error(
        `"${field.name}": the table it links to is kept in step more than once, so its records cannot be told apart`,
      );
    // A record gone from either side is nobody's link any more.
    const records = entryTableFor(target);
    const rows = await db
      .select({ remoteId: connectorLinks.remoteId, entryId: connectorLinks.entryId })
      .from(connectorLinks)
      .innerJoin(records, eq(records.id, connectorLinks.entryId))
      .where(and(eq(connectorLinks.connectorId, other.id), isNull(connectorLinks.gone)));
    found.push(
      new LinkPair(
        pair,
        field.kind !== "multiselect",
        new Map(rows.map((row) => [row.remoteId, row.entryId])),
      ),
    );
  }
  return found;
}
