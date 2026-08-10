import { createContext, type ReactNode, useContext } from "react";
import type { EmbedTarget } from "./embed.js";

/**
 * M60 P2 — live data inside prose.
 *
 * ## Why the richtext field cannot do this alone
 *
 * A notebook page is a record, and its body is an ordinary `richtext` field.
 * That is the decision the whole feature rests on — versioning, collaboration,
 * sanitisation, translations, permissions, backup and search all came for free
 * from it. The cost is that the field plugin lives in a package that knows
 * nothing about tables, perspectives or dashboards, and must not: a field type
 * that imported the app's data screens would invert the dependency the plugin
 * boundary exists to keep.
 *
 * So the *host* supplies the rendering. The editor holds a `{kind, id}` pair
 * and asks; the app answers with a real component or with a refusal. A field
 * rendered outside a page — the same `richtext` in an ordinary table — has no
 * host, and gets the inert placeholder rather than an error.
 *
 * ## The stored id is a request, not a licence
 *
 * An embed node is authored HTML. It survives export, marketplace install,
 * translation and anyone who can write the field, which means the id inside it
 * is **untrusted input that happens to live in a document**. A page written by
 * an admin can name a table its reader cannot see; a page installed from the
 * marketplace can name a table in the workspace it came from.
 *
 * `resolve` is therefore the whole security surface, and it is the host's job
 * rather than the editor's: only the app knows which ids are its own. Anything
 * it does not recognise renders as "not available here" and is never fetched —
 * so a forged id cannot be used to probe for the existence of data, let alone
 * read it. Beyond that the ordinary ACL still applies to every request the
 * rendered component makes; this check only removes the class of leak where a
 * document names something the reader was never meant to reach at all.
 */

/** One thing the author can insert, as offered by the insert menu. */
export interface EmbedOption extends EmbedTarget {
  label: string;
  /** Optional grouping label — the table a record or perspective belongs to. */
  group?: string;
}

export interface EmbedHost {
  /** Everything this author may embed here, already filtered to what they can see. */
  options: EmbedOption[];
  /**
   * M60 P3 — find records to embed, by text.
   *
   * Records are the one embeddable thing that cannot be a list: a table has a
   * handful of perspectives and an app a handful of dashboards, but a table
   * has as many records as it has records. So this kind arrives by search
   * instead, and the host is the one that knows which records the author may
   * see — the same filtering `options` already does, just answered per query.
   *
   * Optional, so a host that offers no records simply does not set it and the
   * editor offers no record control. Returns `record` options, each carrying
   * the `typeId` its id needs to be resolvable.
   */
  searchRecords?: (query: string) => Promise<EmbedOption[]>;
  /**
   * Render one target, or `null` when the id is not this app's to render.
   * See the docblock: a `null` here is a refusal, not a loading state.
   */
  resolve: (target: EmbedTarget) => ReactNode | null;
}

const EmbedContext = createContext<EmbedHost | null>(null);

export function EmbedHostProvider({ host, children }: { host: EmbedHost; children: ReactNode }) {
  return <EmbedContext.Provider value={host}>{children}</EmbedContext.Provider>;
}

/** `null` where there is no host — an ordinary richtext field in a table. */
export function useEmbedHost(): EmbedHost | null {
  return useContext(EmbedContext);
}
