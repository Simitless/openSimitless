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
} as const;

export type TranslationKey = keyof typeof en;
