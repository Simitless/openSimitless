/** English UI strings. Keys are dot-namespaced by surface. */
export const en = {
  // Shell / chrome
  "shell.signOut": "Sign out",
  "shell.loading": "Loading…",
  "shell.notifications": "Notifications",
  "shell.markAllRead": "Mark all read",
  "shell.noNotifications": "No notifications.",

  // Auth
  "auth.signInTitle": "Sign in to your account",
  "auth.signUpTitle": "Create your account",
  "auth.forgotTitle": "Reset your password",
  "auth.name": "Name",
  "auth.email": "Email",
  "auth.password": "Password (min. 8 characters)",
  "auth.signIn": "Sign in",
  "auth.signUp": "Create account",
  "auth.sendResetLink": "Send reset link",
  "auth.resetSent": "If that address has an account, a reset link is on its way.",
  "auth.toSignUp": "No account yet? Create one",
  "auth.toSignIn": "Already have an account? Sign in",
  "auth.forgotLink": "Forgot your password?",
  "auth.newPasswordTitle": "Choose a new password",
  "auth.newPassword": "New password (min. 8 characters)",
  "auth.setNewPassword": "Set new password",
  "auth.resetDone": "Your password has been updated. You can sign in with it now.",
  "auth.goToSignIn": "Go to sign in",
  "auth.invalidResetLink": "This reset link is invalid or incomplete.",

  // Workspaces list
  "workspaces.title": "Your workspaces",
  "workspaces.newPlaceholder": "New workspace name",
  "workspaces.create": "Create",
  "workspaces.welcomeTitle": "Welcome to Simitless!",
  "workspaces.welcomeBody":
    "A workspace holds your apps, their data and the people you share them with. Create your first workspace to get started — you can rename it any time.",

  // Workspace page
  "workspace.apps": "apps",
  "workspace.settings": "Settings",
  "workspace.noApps": "No apps yet — create one below.",
  "workspace.searchApps": "Search apps…",
  "workspace.allLabels": "All",
  "workspace.noAppsMatch": "No apps match.",
  "workspace.newAppPlaceholder": "New app name",
  "workspace.create": "Create",

  // Members
  "members.title": "Members",
  "members.you": "(you)",
  "members.online": "online",
  "members.offline": "offline",
  "members.leave": "Leave",
  "members.remove": "Remove",
  "members.leaveConfirm": "Leave this workspace?",
  "members.removeConfirm": "Remove {name} from the workspace?",
  "members.pending": "Pending invitations",
  "members.revoke": "Revoke",
  "members.invite": "Invite",
  "members.role.viewer": "viewer",
  "members.role.member": "member",
  "members.role.admin": "admin",
  "members.role.owner": "owner",

  // Workspace settings
  "wsSettings.title": "Workspace settings",
  "wsSettings.general": "General",
  "wsSettings.rename": "Rename",
  "wsSettings.saved": "Saved.",
  "wsSettings.profile": "Profile",
  "wsSettings.postalAddress": "Main postal address",
  "wsSettings.website": "Website address",
  "wsSettings.supportContact": "Support contact",
  "wsSettings.defaultLanguage": "Default language",
  "wsSettings.saveProfile": "Save profile",
  "wsSettings.yourRole": "Your role:",
  "wsSettings.danger": "Danger zone",
  "wsSettings.dangerBody":
    "Deleting a workspace permanently removes all its applications, records and history.",
  "wsSettings.delete": "Delete this workspace",
  "wsSettings.deleteConfirm": 'Really delete "{name}" and ALL of its data? This cannot be undone.',
  "wsSettings.notFound": "Workspace not found.",

  // Account settings
  "account.title": "Account settings",
  "account.profile": "Profile",
  "account.saveName": "Save name",
  "account.nameSaved": "Name updated.",
  "account.email": "Email",
  "account.verified": "verified",
  "account.notVerified": "not verified",
  "account.resendVerification": "Resend verification email",
  "account.verificationSent": "Verification email sent.",
  "account.changePassword": "Change password",
  "account.currentPassword": "Current password",
  "account.passwordChanged": "Password changed. Other sessions were signed out.",

  // App page chrome
  "breadcrumbs.appMenu": "Application menu",
  "app.dashboards": "Dashboards",
  "app.workflows": "Workflows",
  "app.newTablePlaceholder": "New data type name",
  "app.addTable": "Add data type",
  "app.noTables": "No data types yet — add one to define your data.",
  "app.schema": "Schema",
  "app.import": "Import",
  "app.export": "Export CSV",

  // M60 P1: notebook pages
  "app.pages": "Pages",
  "app.newPage": "New page",
  "app.noPages": "No pages yet.",
  "page.title": "Title",
  "page.untitled": "Untitled",
  "page.body": "Body",
  "page.addSubpage": "+ Add sub-page",
  "page.subpages": "Sub-pages",
  "page.delete": "Delete page",
  "page.deleteConfirm": "Delete this page and its sub-pages?",
  "page.back": "Back to app",

  // Entry page
  "entry.edit": "Edit",
  "entry.cancelEdit": "Cancel edit",
  "entry.delete": "Delete",
  "entry.save": "Save",
  "entry.cancel": "Cancel",
  "entry.history": "History",
  "entry.noHistory": "No recorded changes.",
  "entry.restore": "Restore this version",
  "entry.referencedBy": "Referenced by",
  "entry.noFields": "No fields.",
  "entry.notFound": "Entry not found.",
  "entry.lockWarning":
    "Someone else is editing this record right now — saving may overwrite their changes.",
  "entry.duplicate": "Duplicate",
  "entry.close": "Close",
  "entry.fullScreen": "Full screen",

  // Onboarding tour
  "tour.title": "Quick tour",
  "tour.step1": "Data types and fields live in the Schema panel — design your data there.",
  "tour.step2": "Records appear in the middle: add, search, filter and switch views.",
  "tour.step3": "Dashboards chart your data; Workflows automate it.",
  "tour.step4": "Invite teammates from the workspace page — roles control what they can do.",
  "tour.done": "Got it",

  // Theme & language
  "theme.toggle": "Theme",
  "theme.light": "Light",
  "theme.dark": "Dark",
  "theme.system": "System",
  "lang.label": "Language",
  "lang.suggest": "Continue in {language}?",
  "lang.switch": "Switch",
  "lang.keep": "No thanks",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Just try it — no account needed",
  "auth.acceptTermsPrefix": "I accept the",
  "auth.termsOfService": "Terms of Service",
  "auth.andThe": "and the",
  "auth.privacyPolicy": "Privacy Policy",
  "account.claimTitle": "Claim your account",
  "account.claimBody":
    "You're using a guest account. Add an email and password to keep your data and sign in from anywhere.",
  "account.claim": "Create my account",

  // AI assistant (M35)
  "ai.buildTitle": "Build with AI",
  "ai.promptPlaceholder": "Describe the app you need — data types, fields, relations…",
  "ai.generate": "Generate",
  "ai.generating": "Thinking…",
  "ai.previewTitle": "Proposed app",
  "ai.previewHint": "nothing is created yet — review the schema first",
  "ai.create": "Create this app",
  "ai.discard": "Discard",
  "ai.notConfigured": "AI is not configured for this workspace.",
  "ai.configureLink": "Configure a provider in the workspace settings.",
  "ai.askTitle": "Ask AI",
  "ai.askPlaceholder": "Ask a question about this data type's records…",
  "ai.askButton": "Ask",
  "ai.askRecords": "Based on the {count} most recent records.",
  "ai.tierFree": "Answered by the free model.",
  "ai.tierDegraded": "Today's AI allowance is used up — this answer came from the free model.",
  "ai.fields": "fields",
  "ai.settingsTitle": "AI provider",
  "ai.provider": "Provider",
  "ai.model": "Model",
  "ai.baseUrl": "Endpoint URL",
  "ai.apiKey": "API key (blank keeps the stored one)",
  "ai.save": "Save",
  "ai.clear": "Remove configuration",
  "ai.configured": "Configured: {provider} — {model}",
  "ai.fromPlatform":
    "AI is provided by this platform ({model}) — nothing to set up. Add your own key below to use your own provider and billing instead.",

  // Builder AI (M36)
  "ai.suggestFields": "Suggest fields",
  "ai.suggestNone": "No new suggestions.",
  "ai.add": "Add",
  "ai.formulaTitle": "Formula from a description",
  "ai.formulaPlaceholder": "e.g. price with 20% VAT, rounded to 2 decimals",
  "ai.formulaFieldName": "New field name",
  "ai.addCalculation": "Add calculation field",
  "ai.suggestMapping": "Suggest mapping",
  "ai.draftTitle": "Draft a workflow with AI",
  "ai.draftPlaceholder": "e.g. when a record is created, POST it to my webhook",
  "ai.draftButton": "Draft",
  "ai.draftCreated": "Draft created disabled — review it, then enable.",

  // Global search (M42)
  "search.title": "Search",
  "search.placeholder": "Search apps, data types and records…",
  "search.noResults": "No results.",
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
  "app.home": "Home",

  // SaaS consent (B33)
  "terms.updated": "Our terms have been updated.",
  "terms.review": "Review the terms",
  "terms.accept": "Accept",

  // Research consent (M37 phase 0)
  "research.title": "Research & improvement",
  "research.consent": "Help improve app suggestions",
  "research.consentHint":
    "Shares the shape of what you build — type and field names, and how they connect — never the data inside them.",
  "research.accountHint":
    "Applies to workspaces you create from now on; existing ones keep their own setting.",
  "research.unanswered": "You haven't answered this yet.",
  "research.workspaceConsent": "Contribute this workspace's structure",
  "research.withdrawHint":
    "Turning this off stops collection and deletes what this workspace already contributed.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Import from v1",
  "importV1.working": "Importing…",
  "importV1.done": "Imported {tables} table(s), {fields} field(s) and {records} record(s).",
  "importV1.notCarried": "What did not come across:",

  // Guest hand-over link (B38)
  "claim.title": "Take over this work",
  "claim.explainer":
    "An assistant built this for you. It moves to your account when you take it — nothing is shared back.",
  "claim.accept": "Add to my account",
  "claim.signInFirst": "Sign in or create an account below to take it.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Plugins",
  "plugins.hint":
    "Plugins add extra views built by third parties. Their pages run in every member's browser, in a sandbox, and are shown the records the member can already see — install only sources you trust.",
  "plugins.empty": "No plugins installed.",
  "plugins.install": "Install",
  "plugins.uninstall": "Uninstall",
  "plugins.fetchFailed": "The manifest could not be fetched: {error}",
  "plugins.viewMissing": "This view comes from a plugin that is no longer installed.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Continue with {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Here now: {names}",
  "presence.someone": "Someone else",

  // Force-released field claims (B47)
  "locks.revoked": "released by an administrator",
  "locks.revokedDraft":
    "Your unsaved change to {fields} was discarded: an administrator released the field so somebody else could edit it.",
  "locks.title": "Who is working",
  "locks.hint":
    "Fields currently held by editors. Releasing one discards the holder's unsaved change — use it when a form left open is blocking other people.",
  "locks.none": "Nobody is holding a field right now.",
  "locks.release": "Release",
  "locks.expiresIn": "expires in {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "in {table}",
  "locks.onRecord": "on a record in {table}",
  "locks.releaseConfirm":
    "Release {field}? Any unsaved change {name} made to that field will be discarded.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "edits records",
  "plugins.catalogue": "Available to install",
  "plugins.choose": "Choose",
  "plugins.installed": "Installed",
  "plugins.about": "Learn more",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Directory provisioning (SCIM)",
  "scim.hint":
    "Let your directory add and remove this workspace's members automatically. Removing somebody in the directory ends their membership here — not their account, which may belong to other workspaces.",
  "scim.endpoint": "Give your directory this URL:",
  "scim.empty": "No directory connection yet.",
  "scim.namePlaceholder": "Connection name (e.g. Entra, Okta)",
  "scim.create": "Create token",
  "scim.tokenOnce":
    "Token for {name}. This is the only time it is shown — copy it into your directory now.",
  "scim.provisionsAs": "adds people as {role}",
  "scim.lastUsed": "last used {when}",
  "scim.neverUsed": "never used yet",
  "scim.revoke": "Revoke",
  "scim.revokeConfirm":
    "Revoke {name}? Your directory will no longer be able to add or remove members, and the current members stay.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Load this perspective",
  "data.perspectiveSaveInto":
    "Rename & save the current filters/sort/display into this perspective",
  "data.perspectiveDefault": "Default perspective",
  "data.perspectiveMakeDefault": "Make default for everyone",
  "data.perspectiveSharedClickPrivate": "Shared with the workspace — click to make private",
  "data.perspectiveShare": "Share with everyone in the workspace",
  "data.perspectivePublicLink": "Public read-only link (anyone with the link)",
  "data.perspectiveDelete": "Delete perspective",
  "data.perspectiveMenu": "Perspectives — saved views of this data",
  "data.perspectiveLabel": "Perspective",
  "data.perspectiveNamePrompt": "Name this perspective:",
  "data.displayAs": "Display as",
  "data.viewTable": "Table",
  "data.filterMenu": "Filter — nested AND/OR conditions",
  "data.filterClear": "Clear all filters",
  "data.issuesTitle": "Records holding a value their field no longer accepts",
  "data.issuesOnly": "Show only these records",
  "data.issuesStopOnly": "Stop showing only the records with this issue",
  "data.fieldsSettings": "Fields, settings & access rights",
  "data.statsPanels": "Statistics panels",
  "data.importExport": "Import / export data",
  "data.recalculate": "Re-evaluate all computed fields of this data type",
  "data.sharedView": "Shared view",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Click to edit in place",
  "data.codePlaceholder": "Code…",
  "data.findByCode": "Find a record by its code",
  "data.columnOptions": "Column options",
  "data.systemColumn": "System column",
  "data.pageFirst": "First page",
  "data.pagePrevious": "Previous page",
  "data.pageNext": "Next page",
  "data.pageLast": "Last page",
  "data.pageNumber": "Page number",
  "data.rowsPerPage": "Rows per page",
  "data.searchPlaceholder": "Search…",
  "data.groupBy": "Group rows by a field",
  "data.groupNone": "No grouping",
  "data.toggleColumns": "Show / hide columns",
  "data.sortBy": "Sort by:",
  "data.sortToggleDirection": "Toggle direction",
  "data.sortRemove": "Remove",
  "data.sortAdd": "Add a sort field",
  "data.sortAddOption": "＋ add sort…",
  "data.editRowInPlace": "Edit this row's fields in place, without opening the record",
  "data.noFieldsYet": "This table has no fields yet.",
  "data.addFirstField": "Add the first field",
  "data.needsSchemaAccess": "Somebody with schema access needs to add one before data can go in.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Your perspectives",
  "data.perspectivesNoneYet": "None yet — save the current view below.",
  "data.perspectivesShared": "Shared with the workspace",
  "data.perspectiveSaveCurrent": "Save current as perspective…",
  "data.perspectiveDeleteConfirm": "Delete the perspective “{name}”?",
  "data.clearFilters": "Clear filters",
  "data.filter": "Filter",
  "data.issuesHeading": "Values their field no longer accepts",
  "data.issuesRecordCount": "{count} record(s)",
  "data.issuesPartial": "Counted in the first {scanned} records — there may be more.",
  "data.exportAs": "Export {label}",
  "data.importFrom": "Import {label}",
  "data.recalculating": "Recalculating…",
  "data.recalculateProgress": "{updated}/{scanned} updated",
  "data.recalculateAction": "Recalculate",
  "data.newEntry": "New entry",
  "data.publicLink": "Public link:",
  "data.copy": "Copy",
  "data.revoke": "Revoke",
  "data.statsDescribingOne": "Describing the 1 selected record.",
  "data.statsDescribingMany": "Describing the {count} selected records.",
  "data.statsDescribingPartial":
    "Describing {count} of the {total} selected records — the rest are on other pages.",
  "data.statsDescribeAll": "Describe all",
  "data.statsNone": "No fields with statistics on this data type.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Someone else",
  "data.noMatch": "No match",
  "data.save": "Save",
  "data.cancel": "Cancel",
  "data.metaCreated": "Created",
  "data.metaModified": "Modified",
  "data.sortAscending": "Sort ascending",
  "data.sortDescending": "Sort descending",
  "data.sortClear": "Clear sort",
  "data.ungroup": "Ungroup",
  "data.groupByThisField": "Group by this field",
  "data.hideColumn": "Hide column",
  "data.editField": "Edit field",
  "data.countResult": "result",
  "data.countResults": "results",
  "data.countRecord": "record",
  "data.countRecords": "records",
  "data.pagePrefix": "Page",
  "data.pageOfTotal": "of {total}",
  "data.rowOnPageSelected": "The 1 row on this page is selected.",
  "data.rowsOnPageSelected": "The {count} rows on this page are selected.",
  "data.selectAllMatchingOne": "Select the 1 matching record",
  "data.selectAllMatching": "Select all {total} matching records",
  "data.selectAllCapped": "(capped at the first {cap})",
  "data.search": "Search",
  "data.groupByField": "Group by {name}",
  "data.columns": "Columns",
  "data.columnsHidden": "{count} hidden",
  "data.columnsData": "Data",
  "data.columnsMetadata": "Metadata",
  "data.columnsAll": "All",
  "data.columnsNone": "None",
  "data.showRows": "Show",
  "data.perPage": "per page",
  "data.sortClearAll": "clear",
  "data.openRecord": "Open",
  "data.viewRecord": "View",
  "data.editRecord": "Edit",
  "data.quickEdit": "Quick edit",
  "data.formAccordion": "Form",
  "data.formAccordionTitle":
    "Open the full edit form in an accordion below this row — every field, in context",
  "data.deleteRecord": "Delete",
  "data.noResultsFor": "No results for “{query}”.",
  "data.noEntriesYet": "No entries yet.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Help about the sync schedule",
  "schema.helpConnectorMatch": "Help about the connector match field",
  "schema.helpDeliveryMatch": "Help about the delivery match field",
  "schema.helpCommaDecimals": "Help about comma decimals",
  "schema.helpNumberBase": "Help about the number base",
  "schema.helpListSeparator": "Help about the list separator",
  "schema.helpCreateLink": "Help about the public create link",
  "schema.helpReadOnly": "Help about read-only",
  "schema.helpHelperField": "Help about helper fields",
  "schema.helpIndexing": "Help about indexing",
  "schema.helpInlineEdit": "Help about inline edit",
  "schema.helpFieldEditor": "Help about the field editor",
  "schema.helpTranslatable": "Help about translatable",
  "schema.helpValuePattern": "Help about the value pattern",
  "schema.helpPortalVisibility": "Help about portal visibility",
  "schema.helpClosedPeriods": "Help about closed periods",
  "schema.helpRecordLabel": "Help about the record label",
  "schema.helpRecordColour": "Help about the record colour",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Sync automatically on this schedule, written as cron — {example} for hourly. Blank means manual only.",
  "schema.proseConnectorMatch":
    "A synced row whose value here already exists updates that record instead of inserting another.",
  "schema.proseDeliveryMatch":
    "A delivery whose value here already exists updates that record instead of creating another. Only fields you map above can be picked.",
  "schema.proseCommaDecimals":
    "Treat the comma as the decimal separator, so “1 234,56” converts to 1234.56.",
  "schema.proseNumberBase":
    "Parse whole numbers in this base (2–36) — 16 for hexadecimal, 2 for binary. Blank means decimal.",
  "schema.proseListSeparator": "Split list items on this string instead of on commas.",
  "schema.proseCreateLink":
    "A secret URL anyone can use to submit one record to this table — no account needed, and no access to the rest of the app.",
  "schema.proseReadOnly":
    "Nobody can change values after creation — including admins. For machine-managed or write-once data.",
  "schema.proseHelperFieldA":
    "Keeps the value, hides the field: off the form, out of the column list. For the working parts of a calculation — a subtotal a formula needs, a code an import carries.",
  "schema.proseHelperFieldStrong": "Not a privacy setting",
  "schema.proseHelperFieldB":
    ": the value is still in exports and in the API. To withhold it from people, set the field's read permission instead.",
  "schema.proseIndexing":
    "Keep an index on this field so filtering and sorting stay fast as the table grows. Built in the background; you can keep working.",
  "schema.proseInlineEdit":
    "Edit this field's value directly in the table by clicking its cell (legacy inline edition). Not offered on read-only or calculated fields.",
  "schema.proseFieldEditor":
    "Which control people use to fill this field in. A plugin's editor changes only that — what gets stored is still this field kind's own value, validated the same way, and readable by exports, formulas and the API whether the plugin is installed or not.",
  "schema.proseTranslatable":
    "Records can carry translations of this field in the app's content languages (M58); the stored value stays the default language.",
  "schema.proseValuePattern":
    "Values must match this regular expression, checked as you type and again when the record is saved.",
  "schema.prosePortalVisibility":
    "External portal users — people with no seat in this workspace — can submit records here and see the ones they submitted, nothing more.",
  "schema.proseClosedPeriods":
    "Records dated on or before the closing day are settled: no edits, no deletes, and nothing new dated into the period — sub-table rows settle with their parent. Closing a month is moving the day forward; reopening is moving it back, and both land in the app's config history.",
  "schema.proseRecordLabel":
    "The fields that compose each record's display label — everywhere a record is named rather than shown in full. Click them in the order you want them read.",
  "schema.proseRecordColour":
    "The field whose value tints each record where a view shows one — a folder tile's border, for instance. Either a colour field, or any option field that has colours set on its options (“blocked” is red). Read from the field every time it is shown, so changing the field changes the colour immediately.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Data type",
  "schema.rename": "Rename",
  "schema.fieldName": "Field name",
  "schema.required": "required",
  "schema.unique": "unique",
  "schema.readOnly": "read-only",
  "schema.helperField": "helper field",
  "schema.indexed": "indexed",
  "schema.inlineEdit": "inline edit",
  "schema.builtInEditor": "built-in editor",
  "schema.translatable": "translatable",
  "schema.editableBy": "editable by",
  "schema.visibleTo": "visible to",
  "schema.viewableBy": "viewable by",
  "schema.save": "Save",
  "schema.cancel": "Cancel",
  "schema.delete": "Delete",
  "schema.addField": "Add field",
  "schema.editFieldTitle": "Edit this field's settings & access",
  "schema.uniqueValues": "unique values",
  "schema.requiredConditionally": "required, conditionally",
  "schema.roleRestricted": "role-restricted field",
  "schema.valuePatternPlaceholder": "pattern (regex)",
  "schema.defaultPlaceholder": "default",
  "schema.prefillsNewRecords": "Pre-fills new records",
  "schema.strandedWarning":
    "⚠ Saving this would leave {count}{more} record(s) holding a value this field would no longer accept — for example “{sample}”. Nothing is deleted: they stay, flagged, and show in the table's issues list.",
  "schema.subTypes": "Sub-types",
  "schema.noSubTypes": "None — records of a sub-type live inside a parent record.",
  "schema.addSubType": "Add sub-type",
  "schema.newSubTypeName": "New sub-type name",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "colour",
  "schema.reset": "reset",
  "schema.pageSize": "page size",
  "schema.hideDisplayOnly": "Hide (display only — not access control)",
  "schema.recordOpening": "Record opening (legacy popup editor)",
  "schema.opensAs": "opens as",
  "schema.popupMode": "popup mode",
  "schema.popupWidth": "popup width",
  "schema.hideOnRecordView": "Hide on the record view (popup or full-page)",
  "schema.showAsTab": "show as a tab on the parent record (instead of a stacked section)",
  "schema.membersSeeOwn": "members see only their own records",
  "schema.membersEditOwn": "members edit only their own records",
  "schema.portalVisible": "portal-visible (external users)",
  "schema.closedPeriod": "Closed period",
  "schema.closedThrough": "closed through",
  "schema.recordsPerParent": "Records per parent (legacy object constraints)",
  "schema.childCountHint":
    "“At most” refuses the record that would exceed it; “at least” refuses the delete that would drop below it — a parent has no children when it is created, so a floor can only be enforced on the way down.",
  "schema.recordLabel": "Record label",
  "schema.recordLabelHint":
    "Pick the fields (in order) that name each record everywhere — relations, search, breadcrumbs. Unset = automatic (first text field with a value).",
  "schema.recordColour": "Record colour",
  "schema.noColourSources":
    "Add a colour field to this table, or set colours on an option field's options, to use this.",
  "schema.dataLicence": "Data licence",
  "schema.overrideForTable": "Override for this table",
  "schema.dataConnectors": "Data connectors",
  "schema.connectorsHint":
    "Pull rows from an external source into this table. Source columns map to fields by name. A match field turns a repeat sync of the same value into an update instead of a new row; a schedule syncs automatically instead of only on demand.",
  "schema.syncNow": "Sync now",
  "schema.addConnector": "Add connector",
  "schema.matchOn": "match on",
  "schema.syncSchedulePlaceholder": "cron (off)",
  "schema.syncSchedule": "Sync schedule",
  "schema.matchField": "Match field",
  "schema.deliveryMatchField": "Delivery match field",
  "schema.inboundWebhook": "Inbound webhook",
  "schema.webhookHint":
    "A URL an external system (n8n, Zapier, Stripe…) POSTs JSON to, creating or updating one record here — no account, no form.",
  "schema.incomingKeyPlaceholder": "incoming JSON key (customer.email)",
  "schema.revoke": "revoke",
  "schema.rotate": "rotate",
  "schema.mintNewSecret": "Mint a new secret — the old link stops working",
  "schema.publicCreateLink": "Public create link",
  "schema.createLink": "Create link",
  "schema.portalUsersSee": "portal users see",
  "schema.acceptSubmissions": "accept submissions",
  "schema.remove": "remove",
  "schema.valuePlaceholder": "value",
  "schema.valueOrMePlaceholder": "value or {{me.email}}",
  "schema.optionLabelsIn": "option labels in",
  "schema.saveLabels": "Save labels",
  "schema.changeKindTo": "change kind to",
  "schema.commaDecimals": "comma decimals",
  "schema.radixPlaceholder": "radix",
  "schema.numberBase": "Number base",
  "schema.separatorPlaceholder": "separator",
  "schema.listSeparator": "List separator",
  "schema.previewConversion": "Preview conversion",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Value pattern",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "match on {name}",
  "schema.addRule": "+ add rule",
  "schema.portalRulesA": "Rules combine with AND. Values may reference the signed-in user:",
  "schema.portalRulesB": "The classic setup: an email field",
  "schema.portalRulesEquals": "equals",
  "schema.portalRulesC": "shows each customer the rows a maker filed under their address.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "save",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "New {table}",
  "createLink.intro": "Fill in the form below — your submission goes straight into the workspace.",
  "createLink.thanks": "Thank you — your submission was recorded.",
  "createLink.again": "Submit another",
  "createLink.loading": "Loading…",
  "createLink.gone":
    "This form is not available. The link may have been revoked, or the address may be incomplete.",
  "share.loading": "Loading…",
  "share.poweredBy": "Powered by Simitless",
  "share.readOnly": "{table} · read-only",
  "share.noEntries": "No entries.",
  "share.viewGone":
    "This view is not available. The link may have been unpublished, or the address may be incomplete.",
  "share.pageGone":
    "This page is not available. The link may have been unpublished, or the address may be incomplete.",
  "invite.loading": "Loading invitation…",
  "invite.join": "Join {workspace}",
  "invite.asRole": "You've been invited as {role}.",
  "invite.accept": "Accept invitation",
  "invite.needsAccount": "Sign in or create an account below to accept it.",
  "invite.spentAccepted":
    "This invitation has already been used. Sign in and you should find the workspace waiting.",
  "invite.spentDeclined": "This invitation was declined. Ask whoever sent it for a new one.",
  "invite.spentExpired": "This invitation has expired. Ask whoever sent it for a new one.",
  "invite.unknown": "This invitation link is not valid. Ask whoever sent it for a new one.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Loading…",
  "portal.pages": "Pages",
  "portal.allPages": "← All pages",
  "portal.checkInbox": "Check your inbox",
  "portal.checkInboxBody":
    "If {email} can be used here, we have sent it a link. Follow the link to log in.",
  "portal.backToLogin": "Back to log in",
  "portal.signInOrCreate": "Sign in, or create an account to get started.",
  "portal.signInOnly": "Sign in to continue.",
  "portal.createAccount": "Create account",
  "portal.logIn": "Log in",
  "portal.logOut": "Log out",
  "portal.yourName": "Your name",
  "portal.email": "Email",
  "portal.password": "Password (8+ characters)",
  "portal.emailMeALink": "Email me a link",
  "portal.noPassword": "No password? Email me a sign-in link instead",
  "portal.usePassword": "Use a password instead",
  "portal.submit": "Submit",
  "portal.save": "Save",
  "portal.cancel": "Cancel",
  "portal.edit": "Edit",
  "portal.emptyOwn": "You haven't added anything yet.",
  "portal.emptyAll": "Nothing here yet.",
  "portal.verifyTitle": "Please verify your email address.",
  "portal.verifyBody":
    "We've sent a verification link to your inbox. Once you confirm it, your records will appear here.",
  "portal.noTables": "This portal has no data types yet.",
  "portal.unavailable":
    "This portal is not available. The link may have been taken down, or the address may be incomplete.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Loading…",
  "openApp.poweredBy": "Powered by Simitless",
  "openApp.openApp": "Open the app →",
  "openApp.protected": "This app is protected",
  "openApp.passphrase": "Passphrase",
  "openApp.open": "Open",
  "openApp.introduceYourself": "The publisher of this app asks visitors to introduce themselves.",
  "openApp.captureName": "Name",
  "openApp.captureEmail": "Email",
  "openApp.capturePhone": "Phone",
  "openApp.continue": "Continue",
  "openApp.requestJoin": "Request to join this workspace",
  "openApp.joinSent": "Request sent — an admin will review it.",
  "openApp.signInToRequest": "Sign in to request access",
  "openApp.contentLanguage": "Content language",
  "openApp.langDefault": "default",
  "openApp.submitEntry": "+ Submit an entry",
  "openApp.entryRecorded": "Thanks — your entry was recorded.",
  "openApp.noRecords": "No records yet.",
  "openApp.footer": "Public read-only view · powered by Simitless ·",
  "openApp.termsLink": "Terms & data licence",
  "legal.publicOnly": "This page is only available for public apps.",
  "legal.title": "Terms of use & data licence",
  "legal.composedA": "Automatically composed from what",
  "legal.composedB": " declares.",
  "legal.theApp": "The application",
  "legal.noDescription": "(no description set yet)",
  "legal.operator": "Operator",
  "legal.aWorkspace": "A Simitless workspace",
  "legal.administeredBy": ", administered by {name}",
  "legal.contactOperator": ". Contact the operator through the application itself.",
  "legal.access": "Access",
  "legal.publiclyReadable": "This application is publicly readable.",
  "legal.visitorsMaySubmit":
    "Visitors may also submit new records; submissions go through the operator's data structure and may be moderated or removed.",
  "legal.membersOnlyWrite": "Only workspace members can add or change records.",
  "legal.dataLicence": "Data licence",
  "legal.providedUnder": "The data published here is provided under",
  "legal.attribution": "Attribution is required.",
  "legal.noCommercial": "Commercial use is not permitted.",
  "legal.noModified": "Modified redistribution is not permitted.",
  "legal.shareAlike": "Derived data must keep the same licence.",
  "legal.noLicence":
    "No explicit data licence is set — all rights reserved by the operator unless stated otherwise.",
  "legal.operatorTerms": "Operator terms",
  "legal.additionalTerms": "The operator publishes additional terms:",
  "legal.platform": "Platform",
  "legal.hosted":
    "Hosted on Simitless. The platform stores the data on behalf of the operator and does not claim rights over it.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menu",
  "shell.closeMenu": "Close menu",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (in {field})",
  "presence.reading": "{name} (reading)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Default view",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Your data",
  "portal.download": "Download a copy",
  "portal.eraseMe": "Remove my access",
  "portal.eraseConfirm":
    "Remove your access to this app? Records you submitted stay with the app's owner, no longer linked to your account.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "People in {org}",
  "portal.orgAdmin": "admin",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Enter the six-digit code from your authenticator app.",
  "auth.twoFactorCode": "Six-digit code",
  "auth.twoFactorVerify": "Verify",
  "auth.twoFactorHint": "Lost your phone? Enter one of your recovery codes instead.",
  "auth.twoFactorBad": "That code was not accepted.",
  "account.twoFactor": "Two-factor authentication",
  "account.twoFactorBody":
    "Ask for a code from your authenticator app as well as your password when you sign in.",
  "account.twoFactorEnabled": "Two-factor authentication is on.",
  "account.twoFactorTurnOn": "Turn on two-factor",
  "account.twoFactorTurnOff": "Turn off two-factor",
  "account.twoFactorScan":
    "Scan this in your authenticator app, or paste the address into it, then confirm with the code it shows.",
  "account.twoFactorCode": "Six-digit code",
  "account.twoFactorConfirm": "Confirm code",
  "account.twoFactorCodesTitle": "Recovery codes",
  "account.twoFactorCodesBody":
    "Keep these somewhere safe. Each one signs you in once if you lose your phone, and they are shown only now.",
  "account.twoFactorOn": "Two-factor authentication is now on.",
  "account.twoFactorOff": "Two-factor authentication is now off.",
  "account.twoFactorFailed": "That password was not accepted.",
  "account.twoFactorBadCode": "That code was not accepted.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Passkeys",
  "account.passkeysBody":
    "Sign in with your fingerprint, your face or a security key. A passkey cannot be phished: the browser checks the site before it will use one.",
  "account.passkeyName": "Name this passkey",
  "account.passkeyAdd": "Add a passkey",
  "account.passkeyAdded": "Passkey added.",
  "account.passkeyFailed": "That passkey could not be added.",
  "account.passkeyRemove": "Remove",
  "account.passkeyNone": "No passkeys yet.",
  "account.passkeySynced": "synced",
  "account.passkeyThisDevice": "this device only",
  "account.passkeyUnnamed": "Unnamed passkey",
  "account.passkeyOnlyOne":
    "This is your only passkey. Add a second on another device — a passkey that lives on one device is lost with it.",
  "auth.passkeySignIn": "Sign in with a passkey",
  "auth.passkeyFailed": "That passkey did not sign you in.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Confirm it is you",
  "stepUp.body":
    "This hands over a lot of data at once, so we ask again first. Your answer stands for {minutes} minutes.",
  "stepUp.confirm": "Confirm",
  "stepUp.cancel": "Cancel",
  "stepUp.failed": "That was not accepted.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Devices",
  "account.devicesBody":
    "Browsers this account has signed in from. A new one gets an email, so you find out if somebody else uses your password. Forgetting one means the next sign-in from it is treated as new.",
  "account.deviceForget": "Forget",
  "account.deviceNone": "No devices recorded yet.",
  "account.deviceUnknownNetwork": "unknown network",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Verify with your identity provider",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Your change was not saved — the server could not be reached. Check your connection and try again.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Not sent yet — you appear to be offline. It will be sent when the connection returns; keep this tab open.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Select this record",
  "data.selectAllRows": "Select every record on this page",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Table name",
  "schema.fieldKindLabel": "Field kind",
  "schema.connectorKindLabel": "Connector kind",
  "schema.mapToFieldLabel": "Field this key maps to",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Workspace name",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Role for this member",
  "members.roleForInviteLabel": "Role for the person you are inviting",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Held on this device",
  "capture.notRecordsYet":
    "Recorded with no connection. These are not records until the server accepts them.",
  "capture.waiting": "{count} waiting to be sent.",
  "capture.refused": "{count} were not accepted",
  "capture.retry": "Try again",
  "capture.discard": "Discard",
  "capture.taken": "Held on this device — it will be sent when you are back online.",
  "capture.unavailable": "This browser cannot hold a record offline, so saving needs a connection.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Where you are",
  "app.tablesNav": "Data types in this application",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Actions",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "This changes where your sign-in and password resets go, so we ask again first. Your answer stands for {minutes} minutes.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "We can't find that page",
  "notFound.body":
    "The address may be mistyped, the page may have been renamed or removed, or you may not have access to it.",
  "notFound.home": "Go to my workspaces",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Edit app",
  "build.done": "Done editing",
  "build.banner": "You're editing this app. The people who use it don't see these controls.",
  "app.nothingYet": "Nothing has been set up here yet.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Description — shown under the field's name",
  "schema.fieldUnit": "Unit (kg, €, h)",
  "schema.fieldHelp": "Help — longer guidance, shown under the input",
  "schema.fieldDefault": "Default value for new records",
  "schema.moveEarlier": "Earlier",
  "schema.moveLater": "Later",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Changes are saved as you make them.",
  "autosave.pending": "Saving shortly…",
  "autosave.saving": "Saving…",
  "autosave.saved": "All changes saved.",
  "autosave.failed": "Not saved yet.",
  "autosave.done": "Done",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Display",
  "data.moreActions": "More actions for this record",
  "data.confirmDeleteRecord": "Delete this record?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Width on the form",
  "schema.widthHalf": "Half the row",
  "schema.widthFull": "The whole row",
  "schema.widthThird": "A third of the row",
  "schema.fieldSection": "Start a new section here, titled",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Start a new tab here, titled",
  "schema.hideLabel": "Hide the name on the form",
  "form.tabHasError": "Something on this tab needs attention",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "A fixed value",
  "schema.defaultNone": "No default",
  "schema.defaultToday": "The day the record is made",
  "schema.defaultYesterday": "The day before",
  "schema.defaultTomorrow": "The day after",
  "schema.defaultNow": "The moment the record is made",
  "schema.defaultCurrentUser": "Whoever makes the record",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Half an hour, starting when the record is made",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Time zone",
  "wsSettings.zoneUnset": "Not set (reads as UTC)",
  "wsSettings.defaultZoneHint":
    "Whose calendar “today” means when nobody is at a screen: a workflow, a webhook, a saved rule. Everyone still sees dates and times in their own zone.",
  "wsSettings.useMyZone": "Use mine ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Custom domains",
  "domains.intro":
    "Open this from an address of your own. Add a domain, prove it is yours (a DNS TXT record, or a file on the site), then point it at this platform.",
  "domains.failed": "Verification failed",
  "domains.wholeWorkspace": "The whole workspace",
  "domains.appGone": "an app that no longer exists",
  "domains.opens": "Opens",
  "domains.verified": "verified",
  "domains.failing": "check failing",
  "domains.failingUntil": "check failing, expires in {days} days",
  "domains.expired": "expired",
  "domains.pending": "pending",
  "domains.recheck": "Re-check",
  "domains.verify": "Verify",
  "domains.remove": "Remove",
  "domains.dnsRecord": "DNS TXT record",
  "domains.orHttp": "or serve that value as plain text at",
  "domains.lastCheck": "Last check: {error}",
  "domains.name": "Domain name",
  "domains.add": "Add domain",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Runs on {zone} time",
  "schedule.zoneUnset": "Runs on UTC time: this workspace has no time zone set",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Leave this record in place. The domain is checked again every day, and this is the proof that keeps working once it points here.",
  "domains.httpUntil": "The file only works until the domain points here.",
  "domains.pointHere": "Point it here:",
  "domains.pointApex":
    "For a domain with no subdomain (example.com), where a CNAME is not allowed, use an ALIAS or ANAME record to {target}, or an A record to its address.",
  "domains.verifiedKeep": "Keep the TXT record, which is checked every day:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "live",
  "domains.notReaching": "not pointing here yet",
  "domains.reachHint":
    "This name is yours, but this site does not answer on it yet. Add the record below, then check again. A new record can take a while to be seen everywhere.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Your account is managed on {platform}",
  "confined.body":
    "{domain} is the address of one workspace. Signing in here opens that workspace and nothing else. Your password, two-step verification, notifications and other workspaces are on {platform}.",
  "confined.open": "Open my account on {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Sign in through {platform}",
  "handover.doorHint":
    "For a passkey or your organisation's sign-in, or if you are already signed in there.",
  "handover.failed": "That sign-in could not be completed. Please try again.",
  "handover.signInFor": "Sign in to continue to {domain}",
  "handover.askTitle": "Sign in to {domain}?",
  "handover.askBody":
    "{domain} is run by one of our customers. If you continue, it will know you as {email}.",
  "handover.continue": "Continue as {email}",
  "handover.cancel": "Don't sign in there",
  "handover.working": "Signing you in to {domain}…",
  "handover.unknownDomain": "{domain} is not a site we serve, so there is nothing to sign in to.",
  "handover.incomplete":
    "This link is incomplete. Go back to the site you came from and choose to sign in again.",
  "handover.error": "We could not sign you in to {domain}. Go back to it and try again.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "You sign in, or create an account, on {platform} and come straight back here.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "A new password is set on {platform}, not here.",
  "auth.resetElsewhereLink": "Continue on {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Before this, we need to check it is still you. That is done on {platform}, and you come straight back here.",
  "stepUp.elsewhereContinue": "Continue on {platform}",
  "handover.proofTitle": "Confirm it is you, for {domain}",
  "handover.proofBody":
    "{domain} asked us to check it is still you before something it is about to hand over. Once you have confirmed, you go straight back there.",
  "handover.proofButton": "Confirm it is you",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "No access to {app}",
  "portal.noAccessBody":
    "You are signed in as {email}. That account has not been given access here.",
  "portal.noAccessHint":
    "If you were given access under another address, sign out and sign in with that one.",
  "portal.useAnotherAccount": "Sign out and use another account",

  // B138 — a portal that could not be read
  "portal.loadFailed": "This page could not be loaded. Check your connection and try again.",
  "portal.retry": "Try again",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "via {domain}",

  // Portal invitations (B147)
  "portal.invitedAs": "This invitation is for {email}. Sign in with that address to get in.",
  "portal.noAccessUnconfirmed":
    "This address has not been confirmed yet. If you were invited here, confirm it first: signing in with a link sent to it by email does that.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Invite people",
  "portalInvite.noPortal":
    "To invite people, first show a table in the portal: in the table's settings, tick “visible in the portal”.",
  "portalInvite.addressesLabel": "Email addresses to invite",
  "portalInvite.addressesPlaceholder":
    "Email addresses — one per line or separated by commas, up to {max} at a time",
  "portalInvite.orgLabel": "Organisation for the people invited",
  "portalInvite.noOrg": "no organisation",
  "portalInvite.roleLabel": "Role in the organisation",
  "portalInvite.roleAdmin": "organisation admin",
  "portalInvite.resultMailed": "Invited: {count}. The portal's address is being emailed to each.",
  "portalInvite.resultNotMailed": "Invited: {count}. No email was sent.",
  "portalInvite.resultAlready": "Already invited: {list}.",
  "portalInvite.resultHasAccess": "Already has access: {list}.",
  "portalInvite.resultInvalid": "Not an email address: {list}.",
  "portalInvite.addressMail": "Invited people sign in at:",
  "portalInvite.addressNoMail":
    "This server sends no email. Tell the people you invite to sign in, with the address you invited, at:",
  "portalInvite.copied": "Copied ✓",
  "portalInvite.pendingTitle": "Invited, not signed in yet ({count})",
  "portalInvite.emailedOn": "emailed {date}",
  "portalInvite.notEmailed": "not emailed",
  "portalInvite.send": "Send email",
  "portalInvite.sendAgain": "Send again",
  "portalInvite.revokeConfirm": "Take back the invitation for {email}?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Last update {date}",
  "stamp.title": "Deployed {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "workflow “{name}”",
  "history.byDeletedAutomation": "a deleted workflow",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "connector “{name}”",
  "history.byDeletedConnector": "a deleted connector",
  "history.byWebhook": "inbound webhook",
  "history.byForm": "public create link",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "You're trying Simitless without an account. Everything you make here is kept once you create one.",
  "guest.keep": "Keep my work",
  "guest.signOutConfirm":
    "You haven't created an account yet. If you sign out, you won't be able to come back to this workspace. Sign out anyway?",

  // B168: a record's timeline
  "timeline.title": "Timeline",
  "timeline.all": "Everything",
  "timeline.changes": "Changes",
  "timeline.comments": "Comments",
  "timeline.emails": "Emails",
  "timeline.related": "Linked records",
  "timeline.created": "Record created",
  "timeline.changed": "Record changed",
  "timeline.restored": "Earlier version restored",
  "timeline.emptied": "emptied",
  "timeline.emailTo": "Email to {address}",
  "timeline.emailHidden":
    "An email about this record. Its text is not shown, because it may quote a field hidden from you.",
  "timeline.emailFailed": "Not sent",
  "timeline.emailLogged": "Not sent: no mail server is set up",
  "timeline.earlier": "Show earlier",
  "timeline.empty": "Nothing here yet.",
  "schema.timelineDate": "Date on other records' timelines",
  "schema.timelineAdded": "when the record was added",
  "schema.timelineNever": "do not show them there",
  "schema.timelineHint":
    "A record of this table shows on the timeline of each record it links to or sits under.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Keep both sides in step",
  "twoWay.intro":
    "Changes made here are written to the service, and changes made there are brought in. A record deleted on one side stays on the other.",
  "twoWay.field": "Field",
  "twoWay.column": "Column in the service",
  "twoWay.direction": "Which way",
  "twoWay.off": "Not synced",
  "twoWay.both": "Both ways",
  "twoWay.in": "Only brought in",
  "twoWay.out": "Only sent",
  "twoWay.match": "Records are the same when this is the same",
  "twoWay.prefer": "When both sides changed the same field",
  "twoWay.preferThere": "Keep the service's value",
  "twoWay.preferHere": "Keep the value here",
  "twoWay.save": "Save",
  "twoWay.preview": "See what a sync would do",
  "twoWay.stop": "Only bring records in",
  "twoWay.wouldDo": "Nothing has been written yet. A sync would do this:",
  "twoWay.nothing": "Both sides already agree",
  "twoWay.inserted": "Added here: {count}",
  "twoWay.updated": "Changed here: {count}",
  "twoWay.sentNew": "Added to the service: {count}",
  "twoWay.sentChanged": "Changed in the service: {count}",
  "twoWay.conflicts": "Fields changed on both sides: {count}",
  "twoWay.gone": "Deleted on one side, kept on the other: {count}",
  "twoWay.unclear": "Left out, because what they are matched on is empty or shared: {count}",
  "twoWay.waiting": "Left for the next sync: {count}",
  "twoWay.failed": "Refused: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Details",
  "recordPage.numbers": "Key figures",
  "recordPage.timeline": "Timeline",
  "recordPage.comments": "Comments",
  "recordPage.history": "History",
  "recordPage.links": "Referenced by",
  "recordPage.none": "Nothing here yet.",
  "recordPage.add": "Add one",
  "recordPage.all": "Show all {count}",
  "recordPage.fewer": "Show fewer",
  "recordPage.arrange": "Arrange this page",
  "recordPage.columns": "Columns",
  "recordPage.column": "Column {number}",
  "recordPage.top": "Across the top",
  "recordPage.narrow": "Narrow",
  "recordPage.wide": "Wide",
  "recordPage.addBlock": "Add a block…",
  "recordPage.blockTitle": "Title of the block",
  "recordPage.place": "Where {name} goes",
  "recordPage.up": "Move {name} up",
  "recordPage.down": "Move {name} down",
  "recordPage.remove": "Remove {name}",
  "recordPage.folded": "Starts folded",
  "recordPage.chooseFields": "Fields",
  "recordPage.restHint": "Tick none to show every field no other block shows.",
  "recordPage.firstHint": "Tick none to show the first four.",
  "recordPage.order": "Order of {name}",
  "recordPage.newest": "Usual order",
  "recordPage.save": "Save the page",
  "recordPage.cancel": "Cancel",
  "recordPage.standard": "Back to the standard page",
  "data.compact": "Compact rows",

  // B179 — issued records
  "issue.button": "Issue",
  "issue.confirm": "Issue it",
  "issue.draft": "A draft. It gets its number when it is issued.",
  "issue.warning":
    "It gets the next number and can no longer be changed or deleted. A mistake is then corrected with another record, such as a credit note.",
  "issue.done": "Issued as {number}. What it says can no longer change.",
  "issue.rule": "Issued records",
  "issue.ruleHelp": "Help about issued records",
  "issue.ruleProse":
    "For invoices, credit notes and anything else that is numbered and then fixed. An issued record gets the next number with no gap. Afterwards only the fields ticked here can change, and it cannot be deleted. Its formulas keep the value they had.",
  "issue.numberIn": "Number in",
  "issue.never": "records are not issued",
  "issue.dateIn": "date in",
  "issue.prefix": "starts with",
  "issue.digits": "digits",
  "issue.first": "first number",
  "issue.open": "May still change afterwards",
  "recordPage.copies": "Copied into a new one",

  "issue.unnumbered": "Draft",
  // B180 — themes
  "theme.title": "Theme",
  "theme.hint": "What this app looks like, everywhere it is seen.",
  "theme.choose": "Choose a theme",
  "theme.close": "Close",
  "theme.build": "Change it to your taste",
  "theme.buildClose": "Hide the choices",
  "theme.remove": "No theme",
  "theme.onlyYou": "Only you see this until you save it.",
  "theme.save": "Save theme",
  "theme.cancel": "Cancel",
  "theme.inLight": "In light mode",
  "theme.inDark": "In dark mode",
  "theme.colours": "Colours",
  "theme.main": "Main colour",
  "theme.accent": "Second colour",
  "theme.page": "Page background",
  "theme.panel": "Panels",
  "theme.text": "Text",
  "theme.readable":
    "Text and links are made darker where they could not be read. Dark mode is worked out from these colours.",
  "theme.lightened": "Backgrounds have to be light, so this one was made lighter.",
  "theme.borders": "Borders",
  "theme.border": "Lines",
  "theme.border.none": "None",
  "theme.border.light": "Light",
  "theme.border.strong": "Strong",
  "theme.borderWidth": "Width",
  "theme.borderWidth.thin": "Thin",
  "theme.borderWidth.thick": "Thick",
  "theme.ownBorderColor": "A colour of their own",
  "theme.borderColor": "Border colour",
  "theme.shapes": "Shapes",
  "theme.corners": "Corners",
  "theme.corners.square": "Square",
  "theme.corners.slight": "Slightly round",
  "theme.corners.normal": "Normal",
  "theme.corners.round": "Very round",
  "theme.depth": "Depth",
  "theme.depth.flat": "Flat",
  "theme.depth.soft": "Soft shadows",
  "theme.depth.deep": "Deep shadows",
  "theme.spacing": "Spacing",
  "theme.spacing.compact": "Compact",
  "theme.spacing.normal": "Normal",
  "theme.spacing.roomy": "Roomy",
  "theme.letters": "Letters",
  "theme.fontText": "Font for text",
  "theme.fontTitle": "Font for titles",
  "theme.font.system": "The reader's own",
  "theme.font.serif": "Serif",
  "theme.font.mono": "Typewriter",
  "theme.size": "Size",
  "theme.size.small": "Small",
  "theme.size.normal": "Normal",
  "theme.size.large": "Large",
  "theme.sampleTitle": "Customers",
  "theme.sampleText": "Visit on Tuesday",
  "theme.sampleNote": "Changed today",
  "theme.sampleButton": "Add",
  "theme.sampleTag": "New",
} as const;

export type TranslationKey = keyof typeof en;
