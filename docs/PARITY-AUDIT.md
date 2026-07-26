# Legacy-UI parity audit (2026-07-18)

> **Superseded (2026-07-26)** by [LEGACY-COVERAGE.md](LEGACY-COVERAGE.md),
> a review of the legacy **source code** rather than its docs. This audit
> missed features living outside Meteor methods (and misread formulas and
> workflow triggers); where the two disagree, LEGACY-COVERAGE.md wins.
> Kept for the M51+ milestone history below.

Systematic comparison of the new platform against the legacy simitless-pro UI,
cross-referenced with the live legacy docs (docs.simitless.com/applications).
Ordered by the walkthrough the product owner asked for:
**platform → workspaces → apps → types → data → views → graphs → dashboards →
workflows → resale.**

Legend: ✅ present · 🟡 partial · ⬜ missing · 🔒 commercial (closed repo, out of
scope for the open platform).

Fill milestones are numbered **M51+** and executed in order below. This doc is the
checklist; MIGRATION.md tracks the shipped rows.

---

## 1. Platform  ✅ (near-complete)

| Legacy (docs `/platform/`) | New | Notes |
|---|---|---|
| Welcome page | ✅ `/welcome` WelcomePage | concept carousel, how-it-works, CTA |
| Top nav / home / search | ✅ Shell + SearchPalette (⌘K) | |
| Theme + language switch | ✅ ThemeAndLanguage | dark/light/system + LOCALES |
| Notifications | ✅ NotificationBell | |
| Workspace creation | ✅ WorkspacesPage | |
| About / hub / pricing / security | 🔒 marketing + pricing = commercial | |
| Workspace switcher widget | 🟡 via breadcrumb + `/` list | no dedicated switcher — acceptable |
| Welcome copy "52 field types / 21 views" | ✅ now derived live from the registry (52 field types, 22 views incl. table) | M51 — self-maintaining, no drift |

**Verdict:** done. Only a copy-count fix.

## 2. Workspaces  🟡

| Legacy (docs `/workspaces/`) | New | Gap |
|---|---|---|
| Settings: name | ✅ | |
| Settings: icon (whitelabel) | ✅ emoji icon | legacy is image upload ≤2MB |
| Settings: **postal address** | ✅ M51 (#54) | in `settings` JSONB |
| Settings: **website address** | ✅ M51 (#54) | |
| Settings: **support contact** | ✅ M51 (#54) | |
| Settings: **default language** | ✅ M51 (#54) | LOCALES dropdown |
| Delete workspace (name-confirm) | ✅ danger zone | |
| Roles viewer/member/admin/owner | ✅ MembersPanel | fixed 4 roles |
| **Custom workspace roles** | ⬜ | **M56** (rights engine) |
| **Granular workspace rights** (view/edit ws, manage rights, create apps, edit billing, edit selling, delete) | ⬜ | **M56**; billing/selling toggles 🔒 |
| Invitations (email, pre-set rights, revoke) | ✅ | |
| Access requests (approve/reject) | ✅ JoinRequestsPanel | |
| Presence | ✅ | |
| Plan / quotas / billing | 🔒 commercial | |

## 3. Applications + App Edition  🟡

| Legacy (docs `/applications/menu/`, `/edition/`) | New | Gap |
|---|---|---|
| Rename + icon | ✅ AppSettingsPanel | icon = emoji (legacy image ≤2MB) |
| **Description** | ✅ M52 (#55) | `config.description`, shown on app + public landing |
| **Default language + translations toggle** | ⬜ | deferred (per-app i18n; ROADMAP) |
| Main app screen picker (7+ layouts) | ✅ MainViewSection (11 app-views) | |
| Public/open access + passphrase | ✅ PublicAccessSection | |
| **Open: welcome message** | ✅ M52 (#55) | `config.welcomeMessage` on OpenAppPage |
| **Open: collect user data (Name/Email/Phone req/opt)** | 🟡 M52 (#55) config field | enforcement → M55/M48 portals |
| **Open: passphrase case/space sensitivity** | 🟡 M52 config field | wiring deferred |
| Open: marketplace publication | 🔒 commercial | |
| Restrict to members | ✅ RestrictedAccessSection | |
| Custom CSS | ✅ CustomCssSection | |
| SMTP (advanced) | ✅ AppSmtpPanel | |
| **App visual toggles** (hide breadcrumbs, hide footer, use app icon vs ws icon, branding color, greyscale breadcrumb) | ✅ M52 (#55) | brandColor + hide-footer + use-app-icon live; shell-level hide-breadcrumbs deferred |
| "Get tips/suggestions" AI toggle | 🟡 AI tools exist elsewhere | low priority |
| Export .zip / import / clone | ✅ (config carried) | |
| Delete app (name-confirm) | ✅ | |
| **App menu: View QR code** | ⬜ | deferred (needs `qrcode` in web bundle; ROADMAP) |
| **App menu: Terms & Conditions link** | ✅ M52 (#55) | `config.termsUrl` |
| **App menu: App Data Licence link** | ⬜ | **M53** (licences) |

## 4. Types / Data Structure  🟡 → ⬜ (largest gap; owner's core concern)

| Legacy (docs `/applications/types/…`) | New | Gap |
|---|---|---|
| Object vs field, nesting, linking | ✅ types tree + relation kinds | |
| Field ACL (visible-to / editable-by) | ✅ SchemaPanel + config.acl | |
| Required | ✅ | |
| **Display value (representative fields)** | 🟡 display.ts | verify config UI |
| **Display color per record/type** | ✅ M53c (#58) | `type.config.color` tints title + nav dot |
| **Object settings: default page size** | ✅ M54 (#59) | `config.pageSize` → list limit |
| **Object settings: popup form mode** (extensible / popup-only / fullscreen) | ⬜ | **M54** |
| **Object settings: read-only-first** (combined / edit-only / read-first) | ⬜ | **M54** |
| **Object settings: don't-open-on-creation** | ⬜ | **M54** |
| **Object settings: barcode direct access / show barcode** | 🟡 barcode kind exists | type-level toggle ⬜ **M54** |
| **Input-form-header toggles** (~15: hide save, no print, hide labels, move delete, hide title, hide footer, hide creation menu, hide copy options, hide copyright, hide links list, popup width XS–XL…) | ⬜ | **M54** |
| **Data-listing-display toggles** (~11: no title/print/export/import/search/bulk/view-switch/column-select/result-count/page-size, hide tree button) | ⬜ | **M54** |
| **Field settings: unit** | ⬜ | **M54** |
| **Field settings: default value** | ✅ M54 (#59) | `config.defaultValue` pre-fills on create |
| Field settings: calculation | ✅ calculation kind | |
| **Field settings: unique values** | ✅ M53b (#57) | server-enforced across the type |
| **Field settings: don't-record-history** | ⬜ | **M54** |
| **Field settings: read-only / hidden / inline-edition** | 🟡 inline exists in table | read-only/hidden toggles ⬜ **M54** |
| **Field form-positioning toggles** (hide field name, hide icon, hide validation glow, no frame, force width 1/12–12/12, don't pad, add line under) | ⬜ | **M54** |
| **Constraints: basic filter validation** | ✅ M53b (#57) | regex/pattern per field |
| **Constraints: conditional required** (disabled-when) | ✅ M53b (#57) | `requiredIf` condition list |
| **Constraints: conditional value availability** (unavailable-when) | ⬜ | deferred (select-specific; ROADMAP) |
| **Type-level user-rights override** (per-type view/edit/delete type + view/create/edit/delete/import/export data) | ✅ M53c (#58) | `type.config.acl.read/write` enforced in all entries handlers |
| **Owner-based rights** (view/edit/delete *own* data) | ✅ M55 (#60) | `config.rowLevel` — `created_by` now enforced (list filter + 403); RLS primitive for M48 |
| Settings history (3 months) | ✅ entries_history / audit | |

## 5. Data input + Data lists  🟡

| Legacy (docs `/applications/data/…`) | New | Gap |
|---|---|---|
| Table/list view + inline edit | ✅ EntriesTable | |
| Perspectives (saved searches) | ✅ | |
| Filter builder (per-type operators, AND/OR) | ✅ FilterBuilder | verify OR groups |
| Multi-column sort | 🟡 | verify multi-sort UI ⬜ **M54** |
| **Group by** | ✅ M54b (#61) | table view: group-by-field selector + grouped section headers |
| Column selection | ✅ | |
| Text search | ✅ | |
| Export CSV (all / this page) | ✅ exporters | |
| Import CSV (mapping, preview) | ✅ ImportPanel | |
| Bulk actions (delete, set field, email) | ✅ BulkBar | |
| View switch | ✅ | |
| **Data form: read/edit toggle button** | 🟡 EntryFormPanel | verify |
| **Data form: print button** | ⬜ | **M54** |
| **Data form: About / JSON mode / get-help / QR** | 🟡 EntryPage has About/history | QR/JSON ⬜ **M54** |
| **Data form: order menu (prev/next by order field)** | ⬜ | **M54** |
| **Data form: creation menu (same parent / select parent / duplicate ±parent)** | 🟡 | verify variants ⬜ **M54** |
| **Data form: data-licence indicator** | ✅ M53a (#56) | LicenceBadge on EntryPage |
| History drawer + restore | ✅ EntryPage | |
| Backlinks | ✅ | |
| Doc templates / transformation | ✅ DocTemplatesPanel | |
| **Transformation: templates as export format** | 🟡 | verify export-via-template |
| **Data Licenses (Open/Free/Custom catalogue, ~13, permissions matrix)** | ✅ M53a (#56) | app default + per-type override + record badge + app-menu link |
| Conversion (type→type) | ⬜ | backlog |

## 6. Main views  ✅ (near-complete)

11 app main-views + 12 data views + table registered. Legacy advertises ~21
views. Spot-check for any missing legacy view kind, else done. Low priority.

## 7. Graphs  🟡

Charting exists only inside dashboard widgets (ECharts, 10 graph types). No
standalone per-type **Graphs** page/route (legacy had one; its docs are "under
construction" so fidelity bar is low). **M57** (optional): standalone saveable
graphs per type reusing the dashboard widget engine.

## 8. Dashboards  ✅

DashboardsPage + widgets (stat/graph) + 10 graph types. Complete.

## 9. Workflows  ✅ (just completed)

Visual flowchart editor + edit-existing (M45a). Queued: action/trigger **plugins**
(M44 P1b), interactive human-in-the-loop step, inbound webhooks.

## 10. Resale  🔒 (commercial) + one open piece

Selling / products / prospects / landing-page builder / marketplace / invoicing =
**closed** (Commercial repo). The one **open** piece is **data licences** (content
licensing on app/type/record), covered by **M53**. Landing-pages-for-external-
end-users overlaps **M48 portals** (roadmapped).

---

## Fill sequence (executed in order)

- **M51 — Workspace parity**: profile fields (address, website, support contact,
  default language) + welcome copy-count fix.
- **M52 — App edition parity**: description, per-app language/translations, visual
  toggles (hide breadcrumbs/footer/use-app-icon/branding color), open welcome
  message + user-data collection + passphrase sensitivity, app-menu QR + T&C.
- **M53 — Types: constraints + type rights + licences** (owner's core concern):
  richer constraints (unique, conditional required, conditional value), type-level
  rights override, display color, data-licence catalogue on app/type/record + menu
  link + form indicator.
- **M54 — Type & field functional settings** ✅ (#59): default page size + field
  default value shipped. The cosmetic long tail (popup mode, ~30 header/listing
  hide-* toggles, unit display, field positioning, group-by, multi-sort, form
  print/QR, order nav, creation-menu variants) is **deferred as low-value polish**
  — revisit only if a template or user needs a specific toggle.
- **M55 — Owner-based row permissions (RLS)**: enforce `created_by` (view/edit/
  delete own) — shared engine with M48 external portals.
- **M56 — Custom roles + granular rights engine**: workspace + app + type custom
  roles and capability grants (unifies the legacy rights model at all scopes).
- **M57 (optional) — Standalone graphs** per type.
