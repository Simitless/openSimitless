/**
 * `@`-mentions inside a comment, as stored text.
 *
 * A mention has to survive being stored, re-read, rendered by a different
 * client, and — eventually — indexed as a backlink. That rules out storing the
 * label alone (renaming the record silently rewrites history) and storing bare
 * ids (nothing to show when the reader cannot see the target). So a mention
 * carries both, in one token:
 *
 *     @[Ada Lovelace](user:usr_01…)
 *     @[Runbook](entry:rec_01…:typ_01…)
 *
 * The label is what was true when it was written and is displayed as such; the
 * id is what a link resolves against. A record mention carries its **type** as
 * well, for the reason record embeds do (M60 P3): since M61 every type owns its
 * own table, so a row id alone names nothing findable.
 *
 * ## Why a text token rather than HTML
 *
 * A comment body is plain text — no editor, no sanitiser, no embed node. Text
 * with a token is the shape that stays safe when it reaches somewhere nobody
 * planned for: an email notification, a CSV export, a terminal. The renderer
 * decides what a mention looks like; the store never holds markup it would then
 * have to trust.
 */

import { ENTITY_ID_RE } from "@simitless/plugin-sdk";

export type MentionKind = "user" | "entry";

export interface Mention {
  kind: MentionKind;
  /** The mentioned user or record. */
  id: string;
  /** For `entry`, the type whose table holds it. */
  typeId?: string;
  /** What the writer saw when they wrote it. */
  label: string;
}

/**
 * A token, matched loosely and validated strictly.
 *
 * The label stops at `]` and the target at `)`, so nothing inside a mention can
 * run past its own token — a body full of brackets produces no matches rather
 * than one enormous one. Everything about the target is then checked against
 * `ENTITY_ID_RE` below; a token that does not validate is left as literal text,
 * which is the honest outcome for something a person typed by hand.
 */
const TOKEN = /@\[([^\]]{1,200})\]\(([^)\s]{1,120})\)/g;

/** Every valid mention in a body, in the order they appear. */
export function mentionsIn(body: string): Mention[] {
  const found: Mention[] = [];
  for (const match of body.matchAll(TOKEN)) {
    const label = match[1] as string;
    const parts = (match[2] as string).split(":");
    const [kind, id, typeId] = parts;
    if (kind === "user" && parts.length === 2 && id && ENTITY_ID_RE.test(id))
      found.push({ kind, id, label });
    else if (
      kind === "entry" &&
      parts.length === 3 &&
      id &&
      typeId &&
      ENTITY_ID_RE.test(id) &&
      ENTITY_ID_RE.test(typeId)
    )
      found.push({ kind, id, typeId, label });
  }
  return found;
}

/** The token for a mention — the one place the format is written. */
export function mentionToken(mention: Mention): string {
  const target =
    mention.kind === "entry" ? `entry:${mention.id}:${mention.typeId}` : `user:${mention.id}`;
  // A `]` in the label would end the token early and turn the rest into text.
  return `@[${mention.label.replaceAll("]", ")")}](${target})`;
}

/**
 * The body as it reads without markup — what an email or an export shows.
 *
 * Mentions become their labels with the `@` kept, because "ask @Ada" is what
 * the writer meant and "ask @[Ada](user:usr_01…)" is what the store holds.
 */
export function mentionsToText(body: string): string {
  return body.replaceAll(TOKEN, (_token, label: string) => `@${label}`);
}

/** The distinct users a body mentions — who to notify, each of them once. */
export function mentionedUserIds(body: string): string[] {
  return [
    ...new Set(
      mentionsIn(body)
        .filter((mention) => mention.kind === "user")
        .map((mention) => mention.id),
    ),
  ];
}
