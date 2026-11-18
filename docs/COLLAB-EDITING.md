# Collaborative editing — design (field locks + rich-text multi-cursor)

Status: **design only** (2026-07-18). Not built yet. Records the plan agreed with
the product owner after auditing the legacy `fieldLocker` against the current
per-entry lock. Transport decision for rich text: **relay Yjs over the existing
Fastify WebSocket** (no new service).

---

## 1. What legacy did (the faithful spec)

Legacy `simitless-pro` had **per-field pessimistic locks** — `tools/fieldLocker`
+ the `editLocks` Mongo collection:

- On input **focus** → `lockField(inputId)` upserts one `editLocks` doc:
  `{ inputId, userId, userName, connectionId }`.
- On **blur** → `unlockField(inputId)` removes it.
- Reactive publications (`userLock` / `userLocks`) stream lock state to every
  client; a field someone else holds renders **`🔒 Name`** and becomes
  `readonly` for others.
- Granularity is the **input instance** (record × field). Two people could edit
  *different fields of the same record at the same time*.

It's small, robust, and has run in production for ~5 years. It is the reference.

## 2. What we have now (the gap)

`M16` shipped `useEntryLock` (`apps/web/src/useEntryLock.ts`) + `locks.ts`:

- TTL-based advisory lock (30 s TTL, renewed every 20 s), acquire-on-mount /
  release-on-unmount. In-memory, or Redis when `REDIS_URL` is set.
- **Keyed by `entryId` only** — it locks the *whole record*.
- Wired **only into `EntryPage`** (the full-record form). The inline table editor
  (`EntriesTable`) has **no lock at all**.

Two regressions vs legacy:

1. **Not field-granular** — opening a record blocks colleagues from *every* field,
   where legacy blocked only the field in focus.
2. **Coverage gap** — inline table editing is unprotected.

## 3. Plan

Two parts. Part A restores legacy parity; Part B is the owner-requested upgrade
for rich text.

### Part A — field-level locks (parity, no new deps)

**Lock key** becomes `entryId:fieldId` (fall back to `entryId` for whole-record
surfaces like the public submit form). Reuse `locks.ts` unchanged — it already
keys on an opaque string; only the caller changes.

**Presence over the WS bus.** Today locks are polled via `acquireLock`. Move
lock/unlock announcements onto the existing realtime bus (`apps/server/src/realtime.ts`
+ `useRealtime` on the client) so peers see holders live without polling:

- `lock.acquire { workspaceId, appId, entryId, fieldId, userId, userName }`
- `lock.release { …, fieldId }`
- heartbeat renew every ~15 s; server sweeps on TTL as today (covers crashes /
  closed tabs, which `blur` may miss).

**Client hook** `useFieldLock(entryId, fieldId)` → `{ heldByOther, holderName }`.
The field input shows a `🔒 holderName` tag and goes read-only when held by
someone else. Applied in:

- `EntryFormPanel` / `EntryPage` — per field.
- `EntriesTable` inline `EntryEditorRow` — per field of the edited row.

**ACL interaction.** A user who can't write a field (field ACL, type ACL, or
owner-RLS) never acquires its lock — the existing `canWriteField` /
`typeAccessDenied` / `ownRowsOnly` checks gate lock acquisition too, so locks
never imply access.

**Effort:** small–medium, contained, no dependencies.

### Part B — rich-text multi-cursor (Google-Docs style)

Our `field-richtext` plugin is **TipTap** (`@tiptap/react` + `starter-kit`), i.e.
ProseMirror — the ideal base for real-time collaborative editing.

**For the `richtext` kind only, skip the pessimistic lock** and run a shared
CRDT document:

- `yjs` (MIT) doc per `entry:field`.
- `@tiptap/extension-collaboration` binds the editor to the Yjs doc
  (`@tiptap/y-tiptap` under the hood — TipTap 3's fork of `y-prosemirror`).
- `@tiptap/extension-collaboration-caret` renders each peer's live caret +
  name/colour (awareness). It was `-collaboration-cursor` before TipTap 3.

All MIT / AGPL-compatible. The paid TipTap product is only their *hosted* sync
backend — **we self-host**, so no paid dependency and no fair-code trap (contrast
the n8n decision).

**Transport — relay Yjs over the existing Fastify WS (chosen).** No second
service; keeps self-hosting one process.

- A room = `y:{workspaceId}:{appId}:{entryId}:{fieldId}`.
- The server relays two message types per room: **doc updates** (opaque Yjs
  binary, fan-out to other room members) and **awareness** (cursors/presence).
  The server does not need to understand Yjs to relay — it's a dumb, ACL-gated
  fan-out. (Optional later: load `yjs` server-side to keep an authoritative doc
  and compute the HTML snapshot server-side.)
- **Auth/ACL:** joining a room requires the same write check as Part A.

  This originally read "read-only viewers may receive awareness + updates but
  their editor is non-editable", and that is **wrong** — corrected 2026-08-08
  after an e2e spec caught it. A room is not a read-only view of the text: every
  participant's keystrokes go into the one shared document. A viewer who joins
  appears live on every other editor's screen, and the next member to press Save
  serialises that document — the viewer's text included — and PATCHes it. The
  viewer's own PATCH would have been refused; the member's is not. Text nobody
  could write directly arrives through somebody else's save, under their name.

  Field ACLs did not cover it on their own: they are unset by default, so
  `canWriteField` said yes to a viewer on an ordinary field, and the workspace
  role gate that refuses every other viewer write lives in
  `requireWorkspaceMember` — an HTTP preHandler a WebSocket upgrade never
  reaches. `authorizeCollabJoin` now restates it (`roleAtLeast(role, "member")`,
  honouring a custom role's base role the way `session.ts` does). A refused
  viewer still reads the record, and the editor degrades to the single-user one
  exactly as it does when a room is unreachable.

**Persistence (unchanged storage contract).** The field value stays sanitized
**HTML** in `entries.data` — history, exports, doc-templates and search keep
working with no schema change:

- On save (or debounced while editing), **the client of the person who typed**
  serialises the Yjs doc to HTML via the TipTap editor and PATCHes the entry as
  usual (goes through `sanitize-html` + validation like today). A client that
  only received the change does not: until B98 every client did, and one
  sentence was saved once per participant.
- When an editor leaves a room having watched the field change, it flushes a
  snapshot **if the stored value is behind the document it holds** — so the
  stored value reflects the latest state even if the person who typed never
  saved it (a tab closed inside the debounce). The last to leave is one such
  editor, which is what keeps the rule below true.
- In-flight Yjs state lives only in the relay (and peers). We are **not** adding a
  `yUpdates` table in v1 — a reconnecting client rehydrates from the stored HTML +
  live peers. (A future v2 could persist the Yjs update log for true offline
  merge; noted, not now.)

**A room must not outlive the people in it.** That rehydrate-from-stored-HTML
contract only holds while the room is genuinely gone once empty, and it is worth
being explicit about how it is enforced, because the default is the opposite:

- `y-websocket` removes a document from its module-level map only inside
  `if (conns.size === 0 && persistence !== null)`. With no persistence layer
  registered that branch never runs and rooms are immortal — the map grows for
  the life of the process, and each stale room is an unreconciled second copy of
  a value whose home is Postgres. `app.ts` therefore registers a **no-op**
  persistence layer: we want the eviction, not a second store.
- Consequence if it regresses: a write made outside the editor — a workflow
  action, an importer, an AI draft, an M58 translation, a plain API `PATCH` — is
  invisible to the next person to open the field, and their first keystroke
  saves the stale text back over it.

**Seed the document, not the view, and seed it before the editor binds.** The
stored HTML is written into the Y fragment (`prosemirrorToYXmlFragment`, parsed
against the editor's own schema so embeds survive) *before* the editor mounts.
Seeding through `editor.commands.setContent` instead makes the seed and
y-tiptap's sync render two writers to one document with no ordering between
them, and the render wins often enough to show an empty editor on a record that
has content.

**Authorise before the upgrade.** The `/ws/collab/:room` join is checked in a
`preValidation` hook, so the socket handler is synchronous. Doing the session and
ACL lookups *inside* the handler leaves a gap between the socket opening and the
`message` listener being attached, and Yjs sends its opening sync step
immediately — that message is dropped, and `provider.synced` then stays false for
the life of the connection. Edits still flow, so this fails quietly: only code
that asks "has this room synced yet?" notices, and seeding is exactly that.

**Effort:** medium. New client deps (`yjs`, `@tiptap/y-tiptap`,
`@tiptap/extension-collaboration`, `-collaboration-caret`); a WS room-relay on
the server; snapshot-on-save/leave.

## 4. Coexistence

| Field kind | Concurrency model |
|---|---|
| rich text | CRDT multi-cursor (Part B) |
| everything else | field-level lock (Part A) |

A record with a rich-text field and a number field lets one user type live in the
rich text while another edits the number — the two models run side by side,
keyed the same way (`entry:field`).

## 5. Edge cases / open items

- **Crash / closed tab:** TTL sweep (locks) and awareness timeout (Yjs) both
  self-heal; `blur`/`unload` best-effort release is an optimisation, not relied on.
- **Offline / reconnect:** v1 rehydrates from stored HTML; brief edits made while
  disconnected may be lost — acceptable for v1, revisit with a persisted update
  log if users need it.
- **Quota / abuse:** cap room size and message rate; a room is workspace-scoped so
  existing membership + ACL gate it.
- **Mobile:** cursors degrade gracefully to "N people editing".
- **Non-goal:** collaborative editing of *structure* (schema, views) — records only.

## 6. Suggested milestones

- **Mα — field-level locks (Part A):** re-key to `entry:field`, WS presence,
  `🔒 Name` tag + read-only, applied in EntryPage + inline table editor. Faithful
  legacy parity.
- **Mβ — rich-text CRDT (Part B):** Yjs + TipTap collaboration/-cursor, WS
  room-relay, HTML snapshot on save/last-leave, ACL-gated rooms.

Build Mα first (self-contained), then Mβ.
