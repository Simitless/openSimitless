import type { TranslationKey } from "./en";

/**
 * Scots UI strings. Machine-authored first pass — please have a native
 * speaker review before promoting the locale in marketing material.
 */
export const sco: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Sign oot",
  "shell.loading": "Loadin…",
  "shell.notifications": "Notifications",
  "shell.markAllRead": "Mark aw as read",
  "shell.noNotifications": "Nae notifications.",

  "auth.signInTitle": "Sign in tae yer accoont",
  "auth.signUpTitle": "Mak yer accoont",
  "auth.forgotTitle": "Reset yer passwird",
  "auth.name": "Name",
  "auth.email": "Email",
  "auth.password": "Passwird (8 characters at least)",
  "auth.signIn": "Sign in",
  "auth.signUp": "Mak accoont",
  "auth.sendResetLink": "Send reset link",
  "auth.resetSent": "Gin that address haes an accoont, a link is on its wey.",
  "auth.toSignUp": "Nae accoont yet? Mak ane",
  "auth.toSignIn": "Awready got an accoont? Sign in",
  "auth.forgotLink": "Forgot yer passwird?",
  "auth.newPasswordTitle": "Pick a new passwird",
  "auth.newPassword": "New passwird (8 characters at least)",
  "auth.setNewPassword": "Set new passwird",
  "auth.resetDone": "Yer passwird haes been updatit. Ye can sign in wi it noo.",
  "auth.goToSignIn": "Gang tae sign in",
  "auth.invalidResetLink": "This reset link is no valid or no complete.",

  "workspaces.title": "Yer wirkspaces",
  "workspaces.newPlaceholder": "New wirkspace name",
  "workspaces.create": "Mak",
  "workspaces.welcomeTitle": "Walcome tae Simitless!",
  "workspaces.welcomeBody":
    "A wirkspace hauds yer apps, their data an the fowk ye share them wi. Mak yer first wirkspace tae get stairtit — ye can rename it ony time.",

  "workspace.apps": "apps",
  "workspace.settings": "Settins",
  "workspace.noApps": "Nae apps yet — mak ane ablow.",
  "workspace.searchApps": "Rake apps…",
  "workspace.allLabels": "Aw",
  "workspace.noAppsMatch": "Nae apps match.",
  "workspace.newAppPlaceholder": "New app name",
  "workspace.create": "Mak",

  "members.title": "Members",
  "members.you": "(yersel)",
  "members.online": "online",
  "members.offline": "offline",
  "members.leave": "Leave",
  "members.remove": "Remuive",
  "members.leaveConfirm": "Leave this wirkspace?",
  "members.removeConfirm": "Remuive {name} frae the wirkspace?",
  "members.pending": "Invites bidin",
  "members.revoke": "Revoke",
  "members.invite": "Invite",
  "members.role.viewer": "viewer",
  "members.role.member": "member",
  "members.role.admin": "admin",
  "members.role.owner": "awner",

  "wsSettings.title": "Wirkspace settins",
  "wsSettings.general": "General",
  "wsSettings.rename": "Rename",
  "wsSettings.saved": "Saved.",
  "wsSettings.profile": "Profile",
  "wsSettings.postalAddress": "Main postal address",
  "wsSettings.website": "Wabsite address",
  "wsSettings.supportContact": "Support contact",
  "wsSettings.defaultLanguage": "Defaut leid",
  "wsSettings.saveProfile": "Save profile",
  "wsSettings.yourRole": "Yer role:",
  "wsSettings.danger": "Danger zone",
  "wsSettings.dangerBody": "Deletin a wirkspace taks awa aw its apps, records an history for guid.",
  "wsSettings.delete": "Delete this wirkspace",
  "wsSettings.deleteConfirm": "Really delete “{name}” an AW its data? This canna be undone.",
  "wsSettings.notFound": "Wirkspace no fund.",

  "account.title": "Accoont settins",
  "account.profile": "Profile",
  "account.saveName": "Save name",
  "account.nameSaved": "Name updatit.",
  "account.email": "Email",
  "account.verified": "verified",
  "account.notVerified": "no verified",
  "account.resendVerification": "Send verification email again",
  "account.verificationSent": "Verification email sent.",
  "account.changePassword": "Chynge passwird",
  "account.currentPassword": "Current passwird",
  "account.passwordChanged": "Passwird chynged. The ither sessions war signed oot.",

  "breadcrumbs.appMenu": "Application menu",
  "app.dashboards": "Dashboards",
  "app.workflows": "Workflows",
  "app.newTablePlaceholder": "New data type name",
  "app.addTable": "Add data type",
  "app.noTables": "Nae data types yet — add ane tae define yer data.",
  "app.schema": "Schema",
  "app.import": "Import",
  "app.export": "Export CSV",

  // M60 P1: notebook pages
  "app.pages": "Pages",
  "app.newPage": "New page",
  "app.noPages": "Nae pages yet.",
  "page.title": "Title",
  "page.untitled": "Untitled",
  "page.body": "Body",
  "page.addSubpage": "+ Add sub-page",
  "page.subpages": "Sub-pages",
  "page.delete": "Delete page",
  "page.deleteConfirm": "Delete this page an its sub-pages?",
  "page.back": "Back tae the app",

  "entry.edit": "Edit",
  "entry.cancelEdit": "Cancel edit",
  "entry.delete": "Delete",
  "entry.save": "Save",
  "entry.cancel": "Cancel",
  "entry.history": "History",
  "entry.noHistory": "Nae recordit chynges.",
  "entry.restore": "Restore this version",
  "entry.referencedBy": "Referenced by",
  "entry.noFields": "Nae fields.",
  "entry.notFound": "Record no fund.",
  "entry.lockWarning":
    "Somebody else is editin this record the noo — savin micht owerwrite their chynges.",
  "entry.duplicate": "Mak a copy",
  "entry.close": "Steek",
  "entry.fullScreen": "Full screen",

  "tour.title": "Quick tour",
  "tour.step1": "Tables an fields bide in the Schema panel — design yer data there.",
  "tour.step2": "Records kythe in the middle: add, seek, filter an switch views.",
  "tour.step3": "Dashboards chart yer data; workflows pit it tae wark.",
  "tour.step4": "Invite yer colleagues frae the wirkspace page — roles control whit they can dae.",
  "tour.done": "Got it",

  "theme.toggle": "Theme",
  "theme.light": "Licht",
  "theme.dark": "Dark",
  "theme.system": "System",
  "lang.label": "Leid",
  "lang.suggest": "Cairry on in {language}?",
  "lang.switch": "Switch",
  "lang.keep": "Nae thanks",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Juist gie it a shot — nae accoont needit",
  "auth.acceptTermsPrefix": "A accept the",
  "auth.termsOfService": "Terms o Service",
  "auth.andThe": "an the",
  "auth.privacyPolicy": "Privacy Policy",
  "account.claimTitle": "Claim yer accoont",
  "account.claimBody":
    "Ye're uisin a guest accoont. Add an email an passwird tae keep yer data an sign in frae onywhere.",
  "account.claim": "Mak ma accoont",

  // AI assistant (M35)
  "ai.buildTitle": "Bigg wi AI",
  "ai.promptPlaceholder": "Describe the app ye need — tables, fields, relations…",
  "ai.generate": "Generate",
  "ai.generating": "Thinkin…",
  "ai.previewTitle": "Proponed app",
  "ai.previewHint": "naething is made yet — check the schema first",
  "ai.create": "Mak this app",
  "ai.discard": "Cast awa",
  "ai.notConfigured": "AI isna set up for this wirkspace.",
  "ai.configureLink": "Set up a provider in the wirkspace settins.",
  "ai.askTitle": "Speir at the AI",
  "ai.askPlaceholder": "Speir a question aboot this table's records…",
  "ai.askButton": "Speir",
  "ai.askRecords": "Foondit on the {count} maist recent records.",
  "ai.tierFree": "Answert bi the free model.",
  "ai.tierDegraded": "The day's AI allouance is aw uised up — this answer cam frae the free model.",
  "ai.fields": "fields",
  "ai.settingsTitle": "AI provider",
  "ai.provider": "Provider",
  "ai.model": "Model",
  "ai.baseUrl": "Endpoint URL",
  "ai.apiKey": "API key (toom keeps the ane stored)",
  "ai.save": "Save",
  "ai.clear": "Remuive settins",
  "ai.configured": "Set up: {provider} — {model}",
  "ai.fromPlatform":
    "AI is gien by this platform ({model}) — naethin tae set up. Eik yer ain key ablo tae uise yer ain provider an billin.",

  // Builder AI (M36)
  "ai.suggestFields": "Propone fields",
  "ai.suggestNone": "Nae new suggestions.",
  "ai.add": "Add",
  "ai.formulaTitle": "Formula frae a description",
  "ai.formulaPlaceholder": "e.g. price wi 20% VAT, roondit tae 2 decimals",
  "ai.formulaFieldName": "New field name",
  "ai.addCalculation": "Add calculation field",
  "ai.suggestMapping": "Propone mapping",
  "ai.draftTitle": "Draft a workflow wi AI",
  "ai.draftPlaceholder": "e.g. whan a record is made, POST it tae ma webhook",
  "ai.draftButton": "Draft",
  "ai.draftCreated": "Draft made disabled — leuk it ower, then enable.",

  // Global search (M42)
  "search.title": "Seek",
  "search.placeholder": "Seek apps, tables an records…",
  "search.noResults": "Nae results.",
  "search.hint": "Type at least 2 characters.",

  // UX shell (M43)
  "app.tables": "Data types",
  "app.appMenu": "App",
  "app.documents": "Documents",
  "app.email": "Email",
  "app.exportZip": "Export (.zip)",
  "app.terms": "Terms & Conditions",
  "app.dataLicence": "Data licence",

  // App main views (M44)
  "app.home": "Hame",

  // SaaS consent (B33)
  "terms.updated": "Oor terms haes been updatit.",
  "terms.review": "Tak a leuk at the terms",
  "terms.accept": "Accept",

  // Research consent (M37 phase 0)
  "research.title": "Resairch an betterment",
  "research.consent": "Help mak the app suggestions better",
  "research.consentHint":
    "Shares the shape o whit ye big — names o types an fields, an hou they jyne — niver the data inben them.",
  "research.accountHint":
    "Applies tae warkspaces ye mak frae nou on; the anes ye hae awready keep their ain settin.",
  "research.unanswered": "Ye haena answert this yet.",
  "research.workspaceConsent": "Gie this warkspace's structur",
  "research.withdrawHint":
    "Switchin this aff stops the gaitherin an dichts whit this warkspace haes awready gien.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Import frae v1",
  "importV1.working": "Importin…",
  "importV1.done": "Importit {tables} table(s), {fields} field(s) an {records} record(s).",
  "importV1.notCarried": "Whit didna come ower:",

  // Guest hand-over link (B38)
  "claim.title": "Tak ower this wark",
  "claim.explainer":
    "An assistant biggit this for ye. It flits tae yer accoont whan ye tak it — naethin is shared back.",
  "claim.accept": "Eik tae ma accoont",
  "claim.signInFirst": "Sign in or mak an accoont ablo tae tak it.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Plug-ins",
  "plugins.hint":
    "Plug-ins eik on extra views biggit by third pairties. Their pages rin in ilka member's brouser, in a sandbox, an juist see the records the member can awready see — anely instal soorces ye lippen til.",
  "plugins.empty": "Nae plug-ins instawed.",
  "plugins.install": "Instal",
  "plugins.uninstall": "Uninstal",
  "plugins.fetchFailed": "The manifest couldna be fetched: {error}",
  "plugins.viewMissing": "This view comes frae a plug-in that's no instawed ony mair.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Gang on wi {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Here the nou: {names}",
  "presence.someone": "Somebody else",

  // Force-released field claims (B47)
  "locks.revoked": "lowsed by an administrator",
  "locks.revokedDraft":
    "Yer unsaved chynge tae {fields} wis cuisten oot: an administrator lowsed the field sae somebody else could edit it.",
  "locks.title": "Wha's warkin",
  "locks.hint":
    "Fields haudit the nou by editors. Lowsin ane cuists oot the hauder's unsaved chynge — uise it whan a form left open is blockin ither fowk.",
  "locks.none": "Naebody's haudin a field the nou.",
  "locks.release": "Lowse",
  "locks.expiresIn": "rins oot in {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "in {table}",
  "locks.onRecord": "on a record in {table}",
  "locks.releaseConfirm":
    "Lowse {field}? Ony unsaved chynge {name} made tae yon field will be cuisten oot.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "edits records",
  "plugins.catalogue": "Available tae install",
  "plugins.choose": "Wale",
  "plugins.installed": "Installt",
  "plugins.about": "Read mair",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Directory provisionin (SCIM)",
  "scim.hint":
    "Lat yer directory eik on an tak awa this warkspace's memmers automatical. Takkin somebody awa in the directory ends thair memmership here — no thair accoont, that micht belang tae ither warkspaces.",
  "scim.endpoint": "Gie yer directory this URL:",
  "scim.empty": "Nae directory connection yet.",
  "scim.namePlaceholder": "Connection name (e.g. Entra, Okta)",
  "scim.create": "Mak token",
  "scim.tokenOnce":
    "Token for {name}. This is the ae time it's shawn — copy it intae yer directory the nou.",
  "scim.provisionsAs": "eiks on fowk as {role}",
  "scim.lastUsed": "hindmaist uised {when}",
  "scim.neverUsed": "no uised yet",
  "scim.revoke": "Revoke",
  "scim.revokeConfirm":
    "Revoke {name}? Yer directory will nae langer be able tae eik on or tak awa memmers, an the memmers the nou bide.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Load this perspective",
  "data.perspectiveSaveInto":
    "Rename an save the current filters, sort an display intae this perspective",
  "data.perspectiveDefault": "Defaut perspective",
  "data.perspectiveMakeDefault": "Mak defaut for awbody",
  "data.perspectiveSharedClickPrivate": "Shared wi the warkspace — clap tae mak it private",
  "data.perspectiveShare": "Share wi awbody in the warkspace",
  "data.perspectivePublicLink": "Public read-ainly link (onybody wi the link)",
  "data.perspectiveDelete": "Delete perspective",
  "data.perspectiveMenu": "Perspectives — saved views o this data",
  "data.perspectiveLabel": "Perspective",
  "data.perspectiveNamePrompt": "Name this perspective:",
  "data.displayAs": "Display as",
  "data.viewTable": "Table",
  "data.filterMenu": "Filter — nestit AND/OR condeetions",
  "data.filterClear": "Redd aw filters",
  "data.issuesTitle": "Records haudin a value thair field disnae tak ony mair",
  "data.issuesOnly": "Shaw jist thir records",
  "data.issuesStopOnly": "Devall shawin jist the records wi this fasherie",
  "data.fieldsSettings": "Fields, settins an access richts",
  "data.statsPanels": "Statistics panels",
  "data.importExport": "Import / export data",
  "data.recalculate": "Rackon aw the computit fields o this data type",
  "data.sharedView": "Shared view",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Clap tae edit in place",
  "data.codePlaceholder": "Code…",
  "data.findByCode": "Finnd a record by its code",
  "data.columnOptions": "Column optiouns",
  "data.systemColumn": "Seestem column",
  "data.pageFirst": "First page",
  "data.pagePrevious": "Previous page",
  "data.pageNext": "Neist page",
  "data.pageLast": "Hindmaist page",
  "data.pageNumber": "Page nummer",
  "data.rowsPerPage": "Raws per page",
  "data.searchPlaceholder": "Rake…",
  "data.groupBy": "Group raws by a field",
  "data.groupNone": "Nae groupin",
  "data.toggleColumns": "Shaw / hide columns",
  "data.sortBy": "Sort by:",
  "data.sortToggleDirection": "Swap the airt",
  "data.sortRemove": "Tak awa",
  "data.sortAdd": "Eik on a sort field",
  "data.sortAddOption": "＋ eik on sort…",
  "data.editRowInPlace": "Edit this raw's fields in place, wioot openin the record",
  "data.noFieldsYet": "This table haes nae fields yet.",
  "data.addFirstField": "Eik on the first field",
  "data.needsSchemaAccess": "Somebody wi schema access maun eik ane on afore data can gang in.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Yer perspectives",
  "data.perspectivesNoneYet": "Nane yet — save the current view ablow.",
  "data.perspectivesShared": "Shared wi the warkspace",
  "data.perspectiveSaveCurrent": "Save the current as a perspective…",
  "data.perspectiveDeleteConfirm": "Delete the perspective “{name}”?",
  "data.clearFilters": "Redd the filters",
  "data.filter": "Filter",
  "data.issuesHeading": "Values thair field disnae tak ony mair",
  "data.issuesRecordCount": "{count} record(s)",
  "data.issuesPartial": "Coontit in the first {scanned} records — thare micht be mair.",
  "data.exportAs": "Export {label}",
  "data.importFrom": "Import {label}",
  "data.recalculating": "Rackonin…",
  "data.recalculateProgress": "{updated}/{scanned} updatit",
  "data.recalculateAction": "Rackon again",
  "data.newEntry": "New entry",
  "data.publicLink": "Public link:",
  "data.copy": "Copy",
  "data.revoke": "Revoke",
  "data.statsDescribingOne": "Descrivin the 1 waled record.",
  "data.statsDescribingMany": "Descrivin the {count} waled records.",
  "data.statsDescribingPartial":
    "Descrivin {count} o the {total} waled records — the lave are on ither pages.",
  "data.statsDescribeAll": "Descrive aw",
  "data.statsNone": "Nae fields wi statistics on this data type.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Somebody else",
  "data.noMatch": "Nae match",
  "data.save": "Save",
  "data.cancel": "Cancel",
  "data.metaCreated": "Creatit",
  "data.metaModified": "Chynged",
  "data.sortAscending": "Sort risin",
  "data.sortDescending": "Sort faain",
  "data.sortClear": "Redd the sort",
  "data.ungroup": "Ungroup",
  "data.groupByThisField": "Group by this field",
  "data.hideColumn": "Hide column",
  "data.editField": "Edit field",
  "data.countResult": "result",
  "data.countResults": "results",
  "data.countRecord": "record",
  "data.countRecords": "records",
  "data.pagePrefix": "Page",
  "data.pageOfTotal": "o {total}",
  "data.rowOnPageSelected": "The 1 raw on this page is waled.",
  "data.rowsOnPageSelected": "The {count} raws on this page are waled.",
  "data.selectAllMatchingOne": "Wale the 1 matchin record",
  "data.selectAllMatching": "Wale aw {total} matchin records",
  "data.selectAllCapped": "(cappit at the first {cap})",
  "data.search": "Rake",
  "data.groupByField": "Group by {name}",
  "data.columns": "Columns",
  "data.columnsHidden": "{count} hidden",
  "data.columnsData": "Data",
  "data.columnsMetadata": "Metadata",
  "data.columnsAll": "Aw",
  "data.columnsNone": "Nane",
  "data.showRows": "Shaw",
  "data.perPage": "per page",
  "data.sortClearAll": "redd",
  "data.openRecord": "Open",
  "data.viewRecord": "View",
  "data.editRecord": "Edit",
  "data.quickEdit": "Quick edit",
  "data.formAccordion": "Form",
  "data.formAccordionTitle":
    "Open the hail edit form in an accordion ablow this raw — ilka field, in context",
  "data.deleteRecord": "Delete",
  "data.noResultsFor": "Nae results for “{query}”.",
  "data.noEntriesYet": "Nae entries yet.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Help anent the sync schedule",
  "schema.helpConnectorMatch": "Help anent the connector match field",
  "schema.helpDeliveryMatch": "Help anent the delivery match field",
  "schema.helpCommaDecimals": "Help anent comma decimals",
  "schema.helpNumberBase": "Help anent the nummer base",
  "schema.helpListSeparator": "Help anent the leet separator",
  "schema.helpCreateLink": "Help anent the public create link",
  "schema.helpReadOnly": "Help anent read-ainly",
  "schema.helpHelperField": "Help anent helper fields",
  "schema.helpIndexing": "Help anent indexin",
  "schema.helpInlineEdit": "Help anent inline editin",
  "schema.helpFieldEditor": "Help anent the field editor",
  "schema.helpTranslatable": "Help anent owerset-able",
  "schema.helpValuePattern": "Help anent the value pattren",
  "schema.helpPortalVisibility": "Help anent portal veesibility",
  "schema.helpClosedPeriods": "Help anent steekit periods",
  "schema.helpRecordLabel": "Help anent the record label",
  "schema.helpRecordColour": "Help anent the record colour",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Sync automatical on this schedule, written as cron — {example} for ilka oor. Blank means haund-wrocht ainly.",
  "schema.proseConnectorMatch":
    "A synced raw whase value here is thare else updates that record insteid o pittin in anither.",
  "schema.proseDeliveryMatch":
    "A delivery whase value here is thare else updates that record insteid o makkin anither. Ainly fields ye map abuin can be waled.",
  "schema.proseCommaDecimals":
    "Tak the comma as the decimal separator, sae “1 234,56” turns intae 1234.56.",
  "schema.proseNumberBase":
    "Read hail nummers in this base (2–36) — 16 for hexadecimal, 2 for binary. Blank means decimal.",
  "schema.proseListSeparator": "Sinder leet items on this string insteid o on commas.",
  "schema.proseCreateLink":
    "A saicret URL onybody can uise tae send the ae record tae this table — nae accoont needit, an nae access tae the lave o the app.",
  "schema.proseReadOnly":
    "Naebody can chynge values efter creation — admins forby. For machine-managed or write-aince data.",
  "schema.proseHelperFieldA":
    "Hauds the value, hides the field: aff the form, oot the column leet. For the wirkin pairts o a rackonin — a subtotal a formula needs, a code an import cairries.",
  "schema.proseHelperFieldStrong": "No a privacy settin",
  "schema.proseHelperFieldB":
    ": the value is aye in exports an in the API. Tae haud it back frae fowk, set the field's read permission insteid.",
  "schema.proseIndexing":
    "Haud an index on this field sae filterin an sortin bide swipper as the table growes. Biggit in the backgrund; ye can wirk on.",
  "schema.proseInlineEdit":
    "Edit this field's value straucht in the table by clappin its cell (auld-farrant inline edition). No offert on read-ainly or rackont fields.",
  "schema.proseFieldEditor":
    "Whit control fowk uise tae fill this field in. A plugin's editor chynges ainly that — whit gets stored is aye this field kind's ain value, validatit the same gate, an readable by exports, formulas an the API whether the plugin is installt or no.",
  "schema.proseTranslatable":
    "Records can cairry owersettins o this field in the app's content leids (M58); the stored value bides in the defaut leid.",
  "schema.proseValuePattern":
    "Values maun match this regular expression, checkit as ye type an again whan the record is saved.",
  "schema.prosePortalVisibility":
    "Ootside portal uisers — fowk wi nae sate in this warkspace — can send in records here an see the anes they sent, an nae mair.",
  "schema.proseClosedPeriods":
    "Records datit on or afore the steekin day are sattelt: nae edits, nae deletes, an naething new datit intae the period — sub-table raws sattle wi thair parent. Steekin a month is muivin the day forrit; openin it again is muivin it back, an baith land in the app's config historie.",
  "schema.proseRecordLabel":
    "The fields that mak up ilka record's display label — awgates a record is named raither nor shawn hail. Clap them in the order ye want them read.",
  "schema.proseRecordColour":
    "The field whase value tints ilka record whaur a view shaws ane — a folder tile's border, for ensaumple. Aither a colour field, or ony option field that haes colours set on its options (“blockit” is reid). Read frae the field ilka time it is shawn, sae chyngin the field chynges the colour straucht awa.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Data type",
  "schema.rename": "Rename",
  "schema.fieldName": "Field name",
  "schema.required": "requirit",
  "schema.unique": "unique",
  "schema.readOnly": "read-ainly",
  "schema.helperField": "helper field",
  "schema.indexed": "indexed",
  "schema.inlineEdit": "inline edit",
  "schema.builtInEditor": "biggit-in editor",
  "schema.translatable": "owerset-able",
  "schema.editableBy": "editable by",
  "schema.visibleTo": "veesible tae",
  "schema.viewableBy": "viewable by",
  "schema.save": "Save",
  "schema.cancel": "Cancel",
  "schema.delete": "Delete",
  "schema.addField": "Eik on field",
  "schema.editFieldTitle": "Edit this field's settins an access",
  "schema.uniqueValues": "unique values",
  "schema.requiredConditionally": "requirit, condeetional",
  "schema.roleRestricted": "role-restrictit field",
  "schema.valuePatternPlaceholder": "pattren (regex)",
  "schema.defaultPlaceholder": "defaut",
  "schema.prefillsNewRecords": "Pre-fills new records",
  "schema.strandedWarning":
    "⚠ Savin this wad lea {count}{more} record(s) haudin a value this field wadna tak ony mair — for ensaumple “{sample}”. Naething is deletit: they bide, flaggit, an shaw in the table's issues leet.",
  "schema.subTypes": "Sub-types",
  "schema.noSubTypes": "Nane — records o a sub-type bide inben a parent record.",
  "schema.addSubType": "Eik on sub-type",
  "schema.newSubTypeName": "New sub-type name",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "colour",
  "schema.reset": "reset",
  "schema.pageSize": "page size",
  "schema.hideDisplayOnly": "Hide (display ainly — no access control)",
  "schema.recordOpening": "Record openin (auld-farrant popup editor)",
  "schema.opensAs": "opens as",
  "schema.popupMode": "popup mode",
  "schema.popupWidth": "popup braidth",
  "schema.hideOnRecordView": "Hide on the record view (popup or hail-page)",
  "schema.showAsTab": "shaw as a tab on the parent record (insteid o a stackit section)",
  "schema.membersSeeOwn": "members see ainly thair ain records",
  "schema.membersEditOwn": "members edit ainly thair ain records",
  "schema.portalVisible": "portal-veesible (ootside uisers)",
  "schema.closedPeriod": "Steekit period",
  "schema.closedThrough": "steekit throu",
  "schema.recordsPerParent": "Records per parent (auld-farrant object constraints)",
  "schema.childCountHint":
    "“At maist” refuises the record that wad gang ower it; “at least” refuises the delete that wad faw ablow it — a parent haes nae bairns whan it is made, sae a fluir can ainly be enforced on the wey doun.",
  "schema.recordLabel": "Record label",
  "schema.recordLabelHint":
    "Wale the fields (in order) that name ilka record awgates — relations, rakin, breid-crumbs. No set = automatic (first text field wi a value).",
  "schema.recordColour": "Record colour",
  "schema.noColourSources":
    "Eik on a colour field tae this table, or set colours on an option field's options, tae uise this.",
  "schema.dataLicence": "Data licence",
  "schema.overrideForTable": "Owerride for this table",
  "schema.dataConnectors": "Data connectors",
  "schema.connectorsHint":
    "Poo raws frae an ootside soorce intae this table. Soorce columns map tae fields by name. A match field turns a repeat sync o the same value intae an update insteid o a new raw; a schedule syncs automatical insteid o ainly on demand.",
  "schema.syncNow": "Sync nou",
  "schema.addConnector": "Eik on connector",
  "schema.matchOn": "match on",
  "schema.syncSchedulePlaceholder": "cron (aff)",
  "schema.syncSchedule": "Sync schedule",
  "schema.matchField": "Match field",
  "schema.deliveryMatchField": "Delivery match field",
  "schema.inboundWebhook": "Incomin webhook",
  "schema.webhookHint":
    "A URL an ootside seestem (n8n, Zapier, Stripe…) POSTs JSON tae, makkin or updatin the ae record here — nae accoont, nae form.",
  "schema.incomingKeyPlaceholder": "incomin JSON key (customer.email)",
  "schema.revoke": "revoke",
  "schema.rotate": "rotate",
  "schema.mintNewSecret": "Mak a new saicret — the auld link devalls warkin",
  "schema.publicCreateLink": "Public create link",
  "schema.createLink": "Mak link",
  "schema.portalUsersSee": "portal uisers see",
  "schema.acceptSubmissions": "tak in submissions",
  "schema.remove": "tak awa",
  "schema.valuePlaceholder": "value",
  "schema.valueOrMePlaceholder": "value or {{me.email}}",
  "schema.optionLabelsIn": "option labels in",
  "schema.saveLabels": "Save labels",
  "schema.changeKindTo": "chynge kind tae",
  "schema.commaDecimals": "comma decimals",
  "schema.radixPlaceholder": "radix",
  "schema.numberBase": "Nummer base",
  "schema.separatorPlaceholder": "separator",
  "schema.listSeparator": "Leet separator",
  "schema.previewConversion": "Preview conversion",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Value pattren",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "match on {name}",
  "schema.addRule": "＋ eik on rule",
  "schema.portalRulesA": "Rules jyne wi AND. Values may refer tae the signed-in uiser:",
  "schema.portalRulesB": "The classic set-up: an email field that",
  "schema.portalRulesEquals": "equals",
  "schema.portalRulesC": "shaws ilka customer the raws a makker filed unner thair address.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "save",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "New {table}",
  "createLink.intro": "Fill in the form ablow — whit ye send gaes straucht intae the warkspace.",
  "createLink.thanks": "Thank ye — whit ye sent haes been recordit.",
  "createLink.again": "Send anither",
  "createLink.loading": "Loadin…",
  "createLink.gone":
    "This form isnae available. The link micht hae been taen back, or the address micht be incomplete.",
  "share.loading": "Loadin…",
  "share.poweredBy": "Pouered by Simitless",
  "share.readOnly": "{table} · read-ainly",
  "share.noEntries": "Nae entries.",
  "share.viewGone":
    "This view isnae available. It micht hae been unpublished, or the address micht be incomplete.",
  "share.pageGone":
    "This page isnae available. It micht hae been unpublished, or the address micht be incomplete.",
  "invite.loading": "Loadin the invite…",
  "invite.join": "Jyne {workspace}",
  "invite.asRole": "Ye've been inveetit as {role}.",
  "invite.accept": "Tak the invite",
  "invite.needsAccount": "Sign in or mak an accoont ablow tae tak it.",
  "invite.spentAccepted":
    "This invite haes been uised aareadies. Sign in an the warkspace shid be waitin on ye.",
  "invite.spentDeclined": "This invite wis turnt doun. Speir at whaiver sent it for a new ane.",
  "invite.spentExpired": "This invite haes rin oot. Speir at whaiver sent it for a new ane.",
  "invite.unknown": "This invite link isnae guid. Speir at whaiver sent it for a new ane.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Loadin…",
  "portal.pages": "Pages",
  "portal.allPages": "← Aa the pages",
  "portal.checkInbox": "Luik in yer inbox",
  "portal.checkInboxBody":
    "Gin {email} can be uised here, we hae sent it a link. Follae the link tae sign in.",
  "portal.backToLogin": "Back tae signin in",
  "portal.signInOrCreate": "Sign in, or mak an accoont tae git stertit.",
  "portal.signInOnly": "Sign in tae cairry on.",
  "portal.createAccount": "Mak accoont",
  "portal.logIn": "Sign in",
  "portal.logOut": "Sign oot",
  "portal.yourName": "Yer name",
  "portal.email": "Email",
  "portal.password": "Passwird (8+ chairacters)",
  "portal.emailMeALink": "Email me a link",
  "portal.noPassword": "Nae passwird? Email me a sign-in link insteid",
  "portal.usePassword": "Uise a passwird insteid",
  "portal.submit": "Send",
  "portal.save": "Save",
  "portal.cancel": "Cancel",
  "portal.edit": "Edit",
  "portal.emptyOwn": "Ye hivnae eikit onythin on yet.",
  "portal.emptyAll": "Naethin here yet.",
  "portal.verifyTitle": "Please verifee yer email address.",
  "portal.verifyBody":
    "We hae sent a verification link tae yer inbox. Aince ye confirm it, yer records will kythe here.",
  "portal.noTables": "This portal haes nae data types yet.",
  "portal.unavailable":
    "This portal isnae available. The link micht hae been taen doun, or the address micht be incomplete.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Loadin…",
  "openApp.poweredBy": "Pouered by Simitless",
  "openApp.openApp": "Open the app →",
  "openApp.protected": "This app is beildit",
  "openApp.passphrase": "Passphrase",
  "openApp.open": "Open",
  "openApp.introduceYourself":
    "The publisher o this app speirs at veesitors tae introduce theirsels.",
  "openApp.captureName": "Name",
  "openApp.captureEmail": "Email",
  "openApp.capturePhone": "Phone",
  "openApp.continue": "Cairry on",
  "openApp.requestJoin": "Speir tae jyne this warkspace",
  "openApp.joinSent": "Request sent — an admin will luik at it.",
  "openApp.signInToRequest": "Sign in tae speir for access",
  "openApp.contentLanguage": "Content leid",
  "openApp.langDefault": "defaut",
  "openApp.submitEntry": "+ Send an entry",
  "openApp.entryRecorded": "Thank ye — yer entry haes been recordit.",
  "openApp.noRecords": "Nae records yet.",
  "openApp.footer": "Public read-ainly view · pouered by Simitless ·",
  "openApp.termsLink": "Terms an data licence",
  "legal.publicOnly": "This page is anerly available for public apps.",
  "legal.title": "Terms o uiss an data licence",
  "legal.composedA": "Pit thegither automatically frae whit",
  "legal.composedB": " declares.",
  "legal.theApp": "The application",
  "legal.noDescription": "(nae description set yet)",
  "legal.operator": "Operator",
  "legal.aWorkspace": "A Simitless warkspace",
  "legal.administeredBy": ", rin by {name}",
  "legal.contactOperator": ". Contact the operator throu the application itsel.",
  "legal.access": "Access",
  "legal.publiclyReadable": "This application can be read by aabody.",
  "legal.visitorsMaySubmit":
    "Veesitors can send in new records an aa; whit is sent gaes throu the operator's data structur an micht be moderatit or taen awa.",
  "legal.membersOnlyWrite": "Anerly members o the warkspace can eik on or chynge records.",
  "legal.dataLicence": "Data licence",
  "legal.providedUnder": "The data published here is gien unner",
  "legal.attribution": "Attribution is needit.",
  "legal.noCommercial": "Commercial uiss isnae alloued.",
  "legal.noModified": "Giein it oot chynged isnae alloued.",
  "legal.shareAlike": "Data made frae it maun keep the same licence.",
  "legal.noLicence":
    "Nae explicit data licence is set — aa richts held by the operator gin naethin else is said.",
  "legal.operatorTerms": "Operator terms",
  "legal.additionalTerms": "The operator pits oot mair terms:",
  "legal.platform": "Platform",
  "legal.hosted":
    "Hostit on Simitless. The platform hauds the data for the operator an disnae claim richts ower it.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menu",
  "shell.closeMenu": "Steek the menu",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (in {field})",
  "presence.reading": "{name} (readin)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Default view",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Yer data",
  "portal.download": "Doonload a copy",
  "portal.eraseMe": "Tak awa ma access",
  "portal.eraseConfirm":
    "Tak awa yer access tae this app? Records ye pit in bide wi the app's awner, nae langer linkit tae yer accoont.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Fowk in {org}",
  "portal.orgAdmin": "admin",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Pit in the sax-figure code frae yer authenticator app.",
  "auth.twoFactorCode": "Sax-figure code",
  "auth.twoFactorVerify": "Verify",
  "auth.twoFactorHint": "Tint yer phone? Pit in ane o yer recovery codes insteid.",
  "auth.twoFactorBad": "That code wisnae accepit.",
  "account.twoFactor": "Twa-factor authentication",
  "account.twoFactorBody":
    "Speir a code frae yer authenticator app forby yer passwird whan ye sign in.",
  "account.twoFactorEnabled": "Twa-factor authentication is on.",
  "account.twoFactorTurnOn": "Turn on twa-factor",
  "account.twoFactorTurnOff": "Turn aff twa-factor",
  "account.twoFactorScan":
    "Scan this in yer authenticator app, or paste the address intae it, syne confirm wi the code it shaws.",
  "account.twoFactorCode": "Sax-figure code",
  "account.twoFactorConfirm": "Confirm code",
  "account.twoFactorCodesTitle": "Recovery codes",
  "account.twoFactorCodesBody":
    "Haud thir somewhaur sauf. Ilk ane signs ye in the ance gin ye tine yer phone, an they're shawn juist the nou.",
  "account.twoFactorOn": "Twa-factor authentication is on nou.",
  "account.twoFactorOff": "Twa-factor authentication is aff nou.",
  "account.twoFactorFailed": "That passwird wisnae accepit.",
  "account.twoFactorBadCode": "That code wisnae accepit.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Passkeys",
  "account.passkeysBody":
    "Sign in wi yer fingerprent, yer face or a security key. A passkey canna be phished: the brouser checks the site afore it'll uise ane.",
  "account.passkeyName": "Gie this passkey a name",
  "account.passkeyAdd": "Add a passkey",
  "account.passkeyAdded": "Passkey addit.",
  "account.passkeyFailed": "That passkey couldna be addit.",
  "account.passkeyRemove": "Tak awa",
  "account.passkeyNone": "Nae passkeys yet.",
  "account.passkeySynced": "synced",
  "account.passkeyThisDevice": "this device anerly",
  "account.passkeyUnnamed": "Unnamed passkey",
  "account.passkeyOnlyOne":
    "This is yer ae passkey. Add anither on a different device — a passkey that bides on the ae device is tint wi it.",
  "auth.passkeySignIn": "Sign in wi a passkey",
  "auth.passkeyFailed": "That passkey didna sign ye in.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Confirm it's you",
  "stepUp.body":
    "This hands ower a hantle o data at the ae time, sae we speir again. Yer answer stauns for {minutes} meenits.",
  "stepUp.confirm": "Confirm",
  "stepUp.cancel": "Cancel",
  "stepUp.failed": "That wisnae accepit.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Devices",
  "account.devicesBody":
    "Brousers this accoont has signed in frae. A new ane gets an email, sae ye find oot gin somebody else uises yer passwird. Forgettin ane means the neist sign-in frae it is treatit as new.",
  "account.deviceForget": "Forget",
  "account.deviceNone": "Nae devices recordit yet.",
  "account.deviceUnknownNetwork": "unkent network",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Verify wi yer identity provider",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Yer chynge wisnae saved — the server couldnae be raxed. Check yer connection an gie it anither shot.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "No sent yet — ye seem tae be aff the wab. It'll gang when the connection's back; haud this tab open.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Wale this record",
  "data.selectAllRows": "Wale ilka record on this page",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Table name",
  "schema.fieldKindLabel": "Field kind",
  "schema.connectorKindLabel": "Connector kind",
  "schema.mapToFieldLabel": "Field this key maps tae",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Warkspace name",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Role for this member",
  "members.roleForInviteLabel": "Role for the body ye're inbyin",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Hauden on this device",
  "capture.notRecordsYet":
    "Set doun wi nae connection. Thir arenae records till the server taks thaim.",
  "capture.waiting": "{count} waitin tae be sent.",
  "capture.refused": "{count} wisnae taken",
  "capture.retry": "Try again",
  "capture.discard": "Cowp it",
  "capture.taken": "Hauden on this device — it'll be sent whan ye're back online.",
  "capture.unavailable": "This brouser canna haud onythin aff-line, sae savin needs a connection.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Whaur ye are",
  "app.tablesNav": "Data types in this application",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Actions",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "This chynges whaur yer sign-in an passwird resets gang, sae we speir again first. Yer answer staunds for {minutes} minutes.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "We cannae find that page",
  "notFound.body":
    "The address micht be mistyped, the page micht hae been renamed or taen awa, or ye michtna hae access tae it.",
  "notFound.home": "Gang tae ma wirkspaces",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Edit app",
  "build.done": "Duin editin",
  "build.banner": "Ye're editin this app. The fowk that uise it dinnae see thir controls.",
  "app.nothingYet": "Naethin's been set up here yet.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Description — shawn unner the field's name",
  "schema.fieldUnit": "Unit (kg, €, h)",
  "schema.fieldHelp": "Help — langer guidance, shawn unner the input",
  "schema.fieldDefault": "Default value for new records",
  "schema.moveEarlier": "Earlier",
  "schema.moveLater": "Later",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Chynges are saved as ye mak them.",
  "autosave.pending": "Savin in a meenit…",
  "autosave.saving": "Savin…",
  "autosave.saved": "Aw chynges saved.",
  "autosave.failed": "No saved yet.",
  "autosave.done": "Duin",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Display",
  "data.moreActions": "Mair actions for this record",
  "data.confirmDeleteRecord": "Delete this record?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Width on the form",
  "schema.widthHalf": "Hauf the raw",
  "schema.widthFull": "The hale raw",
  "schema.widthThird": "A third o the raw",
  "schema.fieldSection": "Stairt a new section here, cried",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Stairt a new tab here, cried",
  "schema.hideLabel": "Hide the name on the form",
  "form.tabHasError": "Something on this tab needs lookin at",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "A fixed value",
  "schema.defaultNone": "Nae default",
  "schema.defaultToday": "The day the record is made",
  "schema.defaultYesterday": "The day afore",
  "schema.defaultTomorrow": "The day efter",
  "schema.defaultNow": "The meenit the record is made",
  "schema.defaultCurrentUser": "Whaever maks the record",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Hauf an oor, stertin whan the record is made",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Time zone",
  "wsSettings.zoneUnset": "No set (read as UTC)",
  "wsSettings.defaultZoneHint":
    "Whase calendar “the day” means whan naebody is at a screen: a workflow, a webhook, a saved rule. Awbody still sees dates an times in their ain zone.",
  "wsSettings.useMyZone": "Uise mine ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Custom domains",
  "domains.intro":
    "Open this frae an address o yer ain. Add a domain, pruive it is yours (a DNS TXT record, or a file on the site), syne pynt it at this platform.",
  "domains.failed": "Verification failed",
  "domains.wholeWorkspace": "The hale workspace",
  "domains.appGone": "an app that nae langer exists",
  "domains.opens": "Opens",
  "domains.verified": "verified",
  "domains.failing": "check failin",
  "domains.failingUntil": "check failin, expires in {days} days",
  "domains.expired": "expired",
  "domains.pending": "pendin",
  "domains.recheck": "Re-check",
  "domains.verify": "Verify",
  "domains.remove": "Remuive",
  "domains.dnsRecord": "DNS TXT record",
  "domains.orHttp": "or serve that value as plain text at",
  "domains.lastCheck": "Last check: {error}",
  "domains.name": "Domain name",
  "domains.add": "Add domain",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Rins on {zone} time",
  "schedule.zoneUnset": "Rins on UTC time: this wirkspace haes nae time zone set",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Lea this record whaur it is. The domain is checked again ilka day, an this is the pruif that keeps wirkin ance it pynts here.",
  "domains.httpUntil": "The file anely wirks till the domain pynts here.",
  "domains.pointHere": "Pynt it here:",
  "domains.pointApex":
    "For a domain wi nae subdomain (example.com), whaur a CNAME isna allowed, uise an ALIAS or ANAME record tae {target}, or an A record tae its address.",
  "domains.verifiedKeep": "Keep the TXT record, that is checked ilka day:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "live",
  "domains.notReaching": "no pyntin here yet",
  "domains.reachHint":
    "This name is yours, but this site disnae answer on it yet. Add the record ablow, syne check again. A new record can tak a while tae be seen aawhere.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Yer accoont is managed on {platform}",
  "confined.body":
    "{domain} is the address o ae warkspace. Signin in here opens that warkspace an naething else. Yer password, twa-step verification, notifications an ither warkspaces are on {platform}.",
  "confined.open": "Open ma accoont on {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Sign in throu {platform}",
  "handover.doorHint":
    "For a passkey or yer organisation's sign-in, or gin ye're signed in there awready.",
  "handover.failed": "Thon sign-in couldnae be feenished. Gie it anither shot.",
  "handover.signInFor": "Sign in tae cairry on tae {domain}",
  "handover.askTitle": "Sign in tae {domain}?",
  "handover.askBody":
    "{domain} is run by ane o oor customers. Gin ye cairry on, it'll ken ye as {email}.",
  "handover.continue": "Cairry on as {email}",
  "handover.cancel": "Dinnae sign in there",
  "handover.working": "Signin ye in tae {domain}…",
  "handover.unknownDomain": "{domain} isnae a site we serve, sae there's naething tae sign in tae.",
  "handover.incomplete":
    "This link isnae hale. Gang back tae the site ye cam frae an chuise tae sign in again.",
  "handover.error": "We couldnae sign ye in tae {domain}. Gang back tae it an gie it anither shot.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint": "Ye sign in, or mak an accoont, on {platform} an come straucht back here.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "A new password is set on {platform}, no here.",
  "auth.resetElsewhereLink": "Cairry on on {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Afore this, we need tae check it's still yersel. That's done on {platform}, an ye come straucht back here.",
  "stepUp.elsewhereContinue": "Cairry on on {platform}",
  "handover.proofTitle": "Confirm it's yersel, for {domain}",
  "handover.proofBody":
    "{domain} asked us tae check it's still yersel afore it hauns ower somethin. Aince ye've confirmed, ye gang straucht back there.",
  "handover.proofButton": "Confirm it's yersel",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Nae access tae {app}",
  "portal.noAccessBody": "Ye're signed in as {email}. Thon accoont hasnae been gien access here.",
  "portal.noAccessHint":
    "Gin ye wis gien access unner anither address, sign oot an sign in wi thon ane.",
  "portal.useAnotherAccount": "Sign oot an uise anither accoont",

  // B138 — a portal that could not be read
  "portal.loadFailed": "This page couldnae be loadit. Check yer connection an gie it anither shot.",
  "portal.retry": "Gie it anither shot",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "throu {domain}",

  // Portal invitations (B147)
  "portal.invitedAs": "This invite is for {email}. Sign in wi thon address tae get in.",
  "portal.noAccessUnconfirmed":
    "This address hasnae been confirmed yet. Gin ye wis invitit here, confirm it first: signin in wi a link sent tae it by email daes that.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Invite fowk",
  "portalInvite.noPortal":
    "Tae invite fowk, first shaw a table in the portal: in the table's settins, tick ‘veesible in the portal’.",
  "portalInvite.addressesLabel": "Email addresses tae invite",
  "portalInvite.addressesPlaceholder":
    "Email addresses — ane tae a line or pairtit wi commas, up tae {max} at a time",
  "portalInvite.orgLabel": "Organisation for the fowk invitit",
  "portalInvite.noOrg": "nae organisation",
  "portalInvite.roleLabel": "Role in the organisation",
  "portalInvite.roleAdmin": "organisation admin",
  "portalInvite.resultMailed":
    "Invitit: {count}. The portal's address is bein emailed tae ilk ane.",
  "portalInvite.resultNotMailed": "Invitit: {count}. Nae email wis sent.",
  "portalInvite.resultAlready": "Invitit already: {list}.",
  "portalInvite.resultHasAccess": "Haes access already: {list}.",
  "portalInvite.resultInvalid": "No an email address: {list}.",
  "portalInvite.addressMail": "Invitit fowk sign in at:",
  "portalInvite.addressNoMail":
    "This server sends nae email. Tell the fowk ye invite tae sign in, wi the address ye invitit, at:",
  "portalInvite.copied": "Copied ✓",
  "portalInvite.pendingTitle": "Invitit, no signed in yet ({count})",
  "portalInvite.emailedOn": "emailed {date}",
  "portalInvite.notEmailed": "no emailed",
  "portalInvite.send": "Send email",
  "portalInvite.sendAgain": "Send again",
  "portalInvite.revokeConfirm": "Tak back the invite for {email}?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Last updatit {date}",
  "stamp.title": "Pit oot {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "workflow “{name}”",
  "history.byDeletedAutomation": "a workflow that's been deleted",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "connector “{name}”",
  "history.byDeletedConnector": "a connector that's been deleted",
  "history.byWebhook": "incomin webhook",
  "history.byForm": "public create link",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Ye're tryin Simitless wi nae account. Aw ye mak here is kept the meenit ye mak ane.",
  "guest.keep": "Keep ma wark",
  "guest.signOutConfirm":
    "Ye've no made an account yet. Gin ye sign oot, ye'll no can come back tae this warkspace. Sign oot onywey?",

  // B168: a record's timeline
  "timeline.title": "Timeline",
  "timeline.all": "Awthing",
  "timeline.changes": "Chynges",
  "timeline.comments": "Comments",
  "timeline.emails": "Emails",
  "timeline.related": "Linkit records",
  "timeline.created": "Record makkit",
  "timeline.changed": "Record chynged",
  "timeline.restored": "Aulder version pit back",
  "timeline.emptied": "toomed",
  "timeline.emailTo": "Email tae {address}",
  "timeline.emailHidden":
    "An email aboot this record. Its text isna shawn, acause it micht quote a field hidden frae ye.",
  "timeline.emailFailed": "No sent",
  "timeline.emailLogged": "No sent: nae mail server is set up",
  "timeline.earlier": "Shaw aulder",
  "timeline.empty": "Naething here yet.",
  "schema.timelineDate": "Date on ither records' timelines",
  "schema.timelineAdded": "whan the record wis addit",
  "schema.timelineNever": "dinna shaw them there",
  "schema.timelineHint":
    "A record o this table shaws on the timeline o ilka record it links tae or sits unner.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Keep baith sides in step",
  "twoWay.intro":
    "Chynges made here are written tae the service, an chynges made there are brocht in. A record deletit on the tae side bides on the tither.",
  "twoWay.field": "Field",
  "twoWay.column": "Column in the service",
  "twoWay.direction": "Whit wey",
  "twoWay.off": "No synced",
  "twoWay.both": "Baith weys",
  "twoWay.in": "Anely brocht in",
  "twoWay.out": "Anely sent",
  "twoWay.match": "Records are the same whan this is the same",
  "twoWay.prefer": "Whan baith sides chynged the same field",
  "twoWay.preferThere": "Keep the service's value",
  "twoWay.preferHere": "Keep the value here",
  "twoWay.save": "Save",
  "twoWay.preview": "See whit a sync wad dae",
  "twoWay.stop": "Anely bring records in",
  "twoWay.wouldDo": "Naething haes been written yet. A sync wad dae this:",
  "twoWay.nothing": "Baith sides agree areadies",
  "twoWay.inserted": "Addit here: {count}",
  "twoWay.updated": "Chynged here: {count}",
  "twoWay.sentNew": "Addit tae the service: {count}",
  "twoWay.sentChanged": "Chynged in the service: {count}",
  "twoWay.conflicts": "Fields chynged on baith sides: {count}",
  "twoWay.gone": "Deletit on the tae side, keepit on the tither: {count}",
  "twoWay.unclear": "Left oot, for whit they are matched on is tuim or shared: {count}",
  "twoWay.waiting": "Left for the neist sync: {count}",
  "twoWay.failed": "Refused: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Details",
  "recordPage.numbers": "Key feegurs",
  "recordPage.timeline": "Timeline",
  "recordPage.comments": "Comments",
  "recordPage.history": "History",
  "recordPage.links": "Referenced by",
  "recordPage.none": "Naething here yet.",
  "recordPage.add": "Add ane",
  "recordPage.all": "Shaw aw {count}",
  "recordPage.fewer": "Shaw fewer",
  "recordPage.arrange": "Arrange this page",
  "recordPage.columns": "Columns",
  "recordPage.column": "Column {number}",
  "recordPage.top": "Athort the tap",
  "recordPage.narrow": "Nairra",
  "recordPage.wide": "Braid",
  "recordPage.addBlock": "Add a block…",
  "recordPage.blockTitle": "Title o the block",
  "recordPage.place": "Whaur {name} gangs",
  "recordPage.up": "Shift {name} up",
  "recordPage.down": "Shift {name} doun",
  "recordPage.remove": "Remuive {name}",
  "recordPage.folded": "Sterts fauldit",
  "recordPage.chooseFields": "Fields",
  "recordPage.restHint": "Tick nane tae shaw ilka field that nae ither block shaws.",
  "recordPage.firstHint": "Tick nane tae shaw the first fower.",
  "recordPage.order": "Order o {name}",
  "recordPage.newest": "Uisual order",
  "recordPage.save": "Save the page",
  "recordPage.cancel": "Cancel",
  "recordPage.standard": "Back tae the staunart page",
  "data.compact": "Compact raws",

  // B179 — issued records
  "issue.button": "Issue",
  "issue.confirm": "Issue it",
  "issue.draft": "A draft. It gets its nummer whan it’s issued.",
  "issue.warning":
    "It gets the neist nummer an canna be chynged or deletit ony mair. A mistak is syne pit richt wi anither record, like a credit note.",
  "issue.done": "Issued as {number}. Whit it says canna chynge ony mair.",
  "issue.rule": "Issued records",
  "issue.ruleHelp": "Help aboot issued records",
  "issue.ruleProse":
    "For invoices, credit notes an onything else that’s nummered an syne fixed. An issued record gets the neist nummer wi nae gap. Efter that anerly the fields tickit here can chynge, an it canna be deletit. Its formulas keep the value they haed.",
  "issue.numberIn": "Nummer in",
  "issue.never": "records arena issued",
  "issue.dateIn": "date in",
  "issue.prefix": "stairts wi",
  "issue.digits": "digits",
  "issue.first": "first nummer",
  "issue.open": "Can aye chynge efterwart",
  "recordPage.copies": "Copied intae a new ane",

  "issue.unnumbered": "Draft",
  // B180 — themes
  "theme.title": "Theme",
  "theme.hint": "Whit this app leuks like, awhaur it's seen.",
  "theme.choose": "Pick a theme",
  "theme.close": "Shut",
  "theme.build": "Chynge it tae yer taste",
  "theme.buildClose": "Hide the chyces",
  "theme.remove": "Nae theme",
  "theme.onlyYou": "Anely you see this till ye save it.",
  "theme.save": "Save the theme",
  "theme.cancel": "Cancel",
  "theme.inLight": "In licht mode",
  "theme.inDark": "In daurk mode",
  "theme.colours": "Colours",
  "theme.main": "Main colour",
  "theme.accent": "Saicont colour",
  "theme.page": "Page backgrund",
  "theme.panel": "Panels",
  "theme.text": "Text",
  "theme.readable":
    "Text an links are made daurker whaur they couldna be read. Daurk mode is wrocht oot frae thir colours.",
  "theme.lightened": "Backgrunds hae tae be licht, sae this ane wis made lichter.",
  "theme.borders": "Borders",
  "theme.border": "Lines",
  "theme.border.none": "Nane",
  "theme.border.light": "Licht",
  "theme.border.strong": "Strang",
  "theme.borderWidth": "Thickness",
  "theme.borderWidth.thin": "Thin",
  "theme.borderWidth.thick": "Thick",
  "theme.ownBorderColor": "A colour o their ain",
  "theme.borderColor": "Border colour",
  "theme.shapes": "Shapes",
  "theme.corners": "Corners",
  "theme.corners.square": "Square",
  "theme.corners.slight": "A wee bit roond",
  "theme.corners.normal": "Ordinar",
  "theme.corners.round": "Gey roond",
  "theme.depth": "Depth",
  "theme.depth.flat": "Flat",
  "theme.depth.soft": "Saft shaddas",
  "theme.depth.deep": "Deep shaddas",
  "theme.spacing": "Spacin",
  "theme.spacing.compact": "Ticht",
  "theme.spacing.normal": "Ordinar",
  "theme.spacing.roomy": "Roomie",
  "theme.letters": "Letters",
  "theme.fontText": "Font for text",
  "theme.fontTitle": "Font for titles",
  "theme.font.system": "The reader's ain",
  "theme.font.serif": "Serif",
  "theme.font.mono": "Typewriter",
  "theme.size": "Size",
  "theme.size.small": "Wee",
  "theme.size.normal": "Ordinar",
  "theme.size.large": "Muckle",
  "theme.sampleTitle": "Customers",
  "theme.sampleText": "Visit on Tysday",
  "theme.sampleNote": "Chynged the day",
  "theme.sampleButton": "Add",
  "theme.sampleTag": "New",
};
