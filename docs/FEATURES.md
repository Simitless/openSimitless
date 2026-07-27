# Feature inventory

Complete inventory of what the platform does today, with test coverage per
feature. Produced by the 2026-07 legacy audit: every Meteor method (~180) and
module of simitless-pro was enumerated and checked against this codebase.
Gaps found by that audit are listed at the end and tracked as milestones in
[MIGRATION.md](../MIGRATION.md).

Legend — **Unit**: vitest file covering the logic · **Live**: verified against
the running stack during the milestone (documented in the PR) · **CI**: the
whole suite runs on every push (GitHub Actions).

## 1. Authentication & accounts (M1, M18)

| Feature | Notes | Tests |
| --- | --- | --- |
| Email/password sign-up & sign-in | Better Auth, sessions, UUID ids | Live #2 |
| Password reset flow | request → email link → `/reset-password` page | Live #22 |
| Email verification | send-on-signup + resend from account page | Live #22 |
| Account settings | display name, change password (revokes other sessions) | Live #22 |
| Session-guarded API | `requireUser` on every route group | Live (all) |

## 2. Workspaces, membership & roles (M2, M18)

| Feature | Notes | Tests |
| --- | --- | --- |
| Workspace CRUD | create, rename (admin+), delete w/ data purge (owner) | Live #22 |
| Role hierarchy | viewer < member < admin < owner; viewers read-only; last-owner protection | Unit `acl.test.ts` · Live #22 |
| Member management | role changes, remove, self-leave; owner-only owner grants | Live #22 |
| Invitations | email invite w/ token + TTL, accept/revoke, roles | Unit `email.test.ts` · Live #8 |
| Per-field ACL (fieldLocker) | `config.acl.read/write`; scrubbed reads, rejected writes on every path | Unit `acl.test.ts` · Live #22 |
| Data-plane routing | per-workspace Postgres via `workspace_databases` ("bring your own DB") | Live (all) |

## 3. Applications & schema (M3, M10)

| Feature | Notes | Tests |
| --- | --- | --- |
| App create/list | per workspace | Live #4 |
| Types tree | tables → fields → nested sub-tables (`object` nodes), rename/delete | Live #4/#14 |
| Nested records | `entries.parent_id`, parent/child validation, cascade delete | Live #14 |
| Relations | objectselect/multiselect/objectsuggest + backlinks endpoint | Unit `display.test.ts` · Live #14 |
| Schema designer UI | field kinds, required, ACL selects, transform selects, sub-tables | Live #22/#25 |

## 4. Field types — 56 kinds, plugin-based (M3/M3b/M14, M11b)

All kinds ship as `@simitless/field-*` packages against the MIT plugin SDK;
every legacy field code is covered (verified against source in the 2026-07
review, [LEGACY-COVERAGE.md](LEGACY-COVERAGE.md) — which added the three
that had been missed: tel, parcel, password).

| Family | Kinds | Tests |
| --- | --- | --- |
| Text | text, textblock, richtext (sanitized), url, email, postal, web, tel, parcel, password (masked) | Unit `plugins.test.ts` (registry lock: 56 kinds) |
| Numbers | number, slider, rating, money, order, duration | Unit `plugins.test.ts`, `transforms.test.ts` |
| Choice | dropdownselect, valueselect, carouselselect, namedselect, indexselect, buttonselect, multinamedselect, valuesuggest, tags, categoriestags | Unit `plugins.test.ts` |
| Temporal | date, datetime, time, startend (+ recurrence rules), timezone | Unit `plugins.test.ts`, SDK `client.test.ts` · Live #25 |
| Boolean | checkbox, toggle, checkicon | Unit `plugins.test.ts` |
| People | userselect, userstags | Live #14 |
| Files/media | file, image, audio, video | Live #10 |
| Geo | latlng, latlngmap | Unit `plugins.test.ts` |
| Identifiers | identitext, identicode, barcode (camera scan) | Unit `plugins.test.ts` |
| Computed | calculation | Unit `evaluator.test.ts` (17) |
| Special | button, namedlink, webcontent, color, votes (voting/cumulvote) | Unit `plugins.test.ts` · Live #20 |
| Save-time transforms | text case/trim/slug; number round/floor/ceil/abs | Unit `transforms.test.ts` · Live #25 |
| **Kind conversion** (M59) | change a field's kind, values converted along (dry-run preview, lossy drops confirmed, per-row history, kind flipped after the sweep) | Unit `convertKind.test.ts` · e2e `convert-kind.spec.ts` |
| Stats panels | per-kind statistics (numbers, text, select, boolean, date, email, rating, color, duration, gps, file, tags, richtext) | Live #19/#25 |

## 5. Entries & data (M3, M10, M16, M17, M20)

| Feature | Notes | Tests |
| --- | --- | --- |
| CRUD + validation | plugin validate/normalize/generateDefault pipeline | Unit `validate.test.ts` · Live (all) |
| Full-text search | generated tsvector, websearch syntax | Live #4 |
| Filters | per-kind operators → SQL | Unit `filters.test.ts` |
| Display labels | first text-ish non-empty toText | Unit `display.test.ts` |
| History & restore | BEFORE-snapshots on every write path; restore any version | Live #21 |
| Soft edit locks | 30s TTL, in-memory or Redis (`REDIS_URL`) | Unit `locks.test.ts` · Live #20 |
| Per-user votes | `entry_votes`, aggregate on the entry | Live #20 |
| Bulk update/delete | validation + ACL per row, history recorded | Live #20/#22 |
| Entry quota | `MAX_ENTRIES_PER_WORKSPACE` on create/import | Live #24 |
| PDF sheet export | pdfkit, ACL-scrubbed | Live #24 |

## 6. Calculation engine (M8, M11, M11b)

| Feature | Notes | Tests |
| --- | --- | --- |
| Formula evaluator | safe Pratt parser (no eval), ~140 functions | Unit `evaluator.test.ts` |
| Cross-entry data | `parent()`, `ref()`, `refs()` resolved by the host | Unit `evaluator.test.ts` · Live #15 |
| Reverse references | `backlinks(relField, field)` aggregation | Unit `evaluator.test.ts` · Live #25 |
| Sentiment | `sentiment()`/`sentimentlabel()`, EN+FR lexicon, negators | Unit `evaluator.test.ts` |
| Dependency recompute | transitive, 3 hops, cycle-safe, row-capped | Live #25 |

## 7. Views & perspectives (M4, M12, M13) — 21 view kinds

table (built-in), cards, kanban, kanbanlist, calendar (recurrence-aware),
agenda (recurrence-aware), list families, gallery families, tableh, media
lists, tree, folder, map (interactive Leaflet), discussion (threaded replies
via self-relation), gantt — all 24 legacy display variants covered.

| Feature | Notes | Tests |
| --- | --- | --- |
| Perspectives | saved view + filters per table, view ConfigEditors | Live #9/#16/#17 |
| Recurrence expansion | shared `expandSpanOccurrences` SDK helper | Unit SDK `client.test.ts` |
| Public sharing | capability tokens, `/p/:token` read-only page, unauthenticated API | Live #19 |

## 8. Dashboards & graphs (M4) — stat + graph widgets (bar/line/pie), server aggregation. Live #9.

## 9. Import & export (M5, M20)

CSV import wizard (plugin deserialize, per-row errors — Unit `csv.test.ts`),
CSV export per table, zip export of the whole app, PDF entry sheets. Live #24.

## 10. Workflows (M5, M20) & guided wizards (M57)

| Feature | Notes | Tests |
| --- | --- | --- |
| Triggers | manual, entryCreated, entryUpdated, **schedule (cron)** | Unit `scheduler.test.ts` · Live #24 |
| Actions | createEntry, updateEntry, webhook (logged to `webhooks_log`) | Unit `engine.test.ts` |
| Templating | `{{fieldId}}` placeholders, cascade guard | Unit `engine.test.ts` |
| **Guided wizards** | human-guided stepped forms (the real legacy "workflow"): welcome/exit text, create/edit steps, silent creates, prefill wiring from earlier steps, run journal w/ strict in-order advance, cancel keeps position | Unit `wizards.test.ts` · e2e `wizards.spec.ts` |

## 11. Collaboration & realtime (M6, M16)

WS invalidation bus scoped to memberships, presence dots, edit-lock banner,
bulk bar. Live #20.

## 12. Email (M7, M16, M17, M22 — remainder tracked as M23)

| Feature | Notes | Tests |
| --- | --- | --- |
| Platform transport | nodemailer `SMTP_URL`, log-only fallback, `email_log` history | Live #21 |
| Invitation/reset/verification mails | | Unit `email.test.ts` · Live #22 |
| Record emails (CRM) | `{{fieldId}}` templates per record | Unit `emailTemplate.test.ts` · Live #20 |
| **Per-app SMTP, send-as-user** | app's own server, From = acting user, reply-to, self-copy, verify + test-send, admin-only settings | Unit `appSmtp.test.ts` · Live #26 (SMTP sink) |

## 13. Files & storage (M9, M20)

Local-disk driver (static serving) or S3-compatible driver (aws4fetch) with
presign-redirect URLs; upload endpoint w/ sanitized names. Live #24.

## 14. Notifications (M7) — in-app bell, mark-read, invitation notices. Live #8.

## 15. History & audit (M17) — `entries_history`, `user_actions`, `webhooks_log`, `email_log`. Live #21.

## 16. Polish (M19) — i18n EN/FR (~110 typed keys, auto-detect, switcher — Unit `i18n.test.ts`), dark theme (light/dark/system), onboarding welcome + quick tour, responsive/mobile pass. Live #23.

## 17. Ops & admin (M20)

Scheduled-workflow scanner, Sentry opt-in, quotas, platform admin (`/admin`
stats/activity/emails gated by `ADMIN_EMAILS`), `docs/OPERATIONS.md`, CI
(typecheck + tests on every push). Live #24.

## 18. Plugin SDK (`@simitless/plugin-sdk`, MIT)

Server field hooks (validate/deserialize/normalize/generateDefault/compute/
toText/operators), client contract (Input/Cell/ConfigEditor/Stats + contexts),
ViewPlugin, `expandSpanOccurrences`. Unit `index.test.ts`, `client.test.ts`.

---

## Audit findings — status after the follow-up milestones

Everything the 2026-07 audit surfaced has since shipped (each ✅ = merged PR,
live-verified), except the two items that depend on the legacy model dump:

| Gap found by the audit | Milestone | Status |
| --- | --- | --- |
| Platform email parity (i18n templates, notification emails, prefs/unsubscribe, quota alerts, broadcast) | M23 | ✅ #30 |
| App rename/icon/delete, JSON export/import, default perspective, recalculate, account deletion | M24 | ✅ #28 |
| Document templates / mail-merge (invoices, labels; barcode/color/image aware) | M25 | ✅ #29 (+ barcodes #32) |
| Public/open apps, join requests, per-app access, geocoding | M26 | ✅ #31 |
| Minor backlog (custom CSS, icons, storage quota, stats history, …) | M27 | ✅ #32 |
| Map shapes (leaflet-draw equivalent, `geoshape` kind) | M28 | ✅ #33 |
| Ops follow-ups (Playwright e2e, OTel, scheduler dedup) | M20b | ✅ #34 |
| 12 UI locales (en/fr/de/es/pt/sco/gd/cy/hu/sv/nb/fi) | M29 | ✅ #36 |
| Self-hosted management (users, workspaces, per-workspace quotas in /admin) | M30 | ✅ #37 |
| Anonymous guest accounts with claim-by-sign-up | M31 | ✅ #37 |
| Legacy app-model catalog (~100 models) + template gallery | M21 | ✅ `@simitless/templates` (68 models) + in-app gallery |
| Platform landing page with live template demos | M32 | ✅ public catalogue + per-template demo pages, one-click launch, sitemap/meta |

Intentionally out of scope: payments/Stripe, products/subscriptions,
invoicing/billing, product landing pages, prospects CRM, billing-user flows
(🔒 private per licensing decision — none of it exists in any repo yet);
Meteor-era plumbing (tracking sessions, keepactive, runAdminCode, geoip,
accounts-templates artifacts) marked 🚫 obsolete.
