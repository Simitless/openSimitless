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
};
