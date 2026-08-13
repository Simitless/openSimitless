import type { TranslationKey } from "./en";

/**
 * Welsh UI strings. Machine-authored first pass — please have a native
 * speaker review before promoting the locale in marketing material.
 */
export const cy: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Allgofnodi",
  "shell.loading": "Wrthi'n llwytho…",
  "shell.notifications": "Hysbysiadau",
  "shell.markAllRead": "Nodi pob un fel y'i darllenwyd",
  "shell.noNotifications": "Dim hysbysiadau.",

  "auth.signInTitle": "Mewngofnodwch i'ch cyfrif",
  "auth.signUpTitle": "Crëwch eich cyfrif",
  "auth.forgotTitle": "Ailosod eich cyfrinair",
  "auth.name": "Enw",
  "auth.email": "E-bost",
  "auth.password": "Cyfrinair (o leiaf 8 nod)",
  "auth.signIn": "Mewngofnodi",
  "auth.signUp": "Creu cyfrif",
  "auth.sendResetLink": "Anfon dolen ailosod",
  "auth.resetSent": "Os oes cyfrif i'r cyfeiriad hwnnw, mae dolen ar ei ffordd.",
  "auth.toSignUp": "Dim cyfrif eto? Crëwch un",
  "auth.toSignIn": "Cyfrif gennych eisoes? Mewngofnodwch",
  "auth.forgotLink": "Wedi anghofio'ch cyfrinair?",
  "auth.newPasswordTitle": "Dewiswch gyfrinair newydd",
  "auth.newPassword": "Cyfrinair newydd (o leiaf 8 nod)",
  "auth.setNewPassword": "Cadw'r cyfrinair newydd",
  "auth.resetDone": "Mae eich cyfrinair wedi'i ddiweddaru. Gallwch fewngofnodi nawr.",
  "auth.goToSignIn": "I'r dudalen fewngofnodi",
  "auth.invalidResetLink": "Mae'r ddolen hon yn annilys neu'n anghyflawn.",

  "workspaces.title": "Eich mannau gwaith",
  "workspaces.newPlaceholder": "Enw'r man gwaith newydd",
  "workspaces.create": "Creu",
  "workspaces.welcomeTitle": "Croeso i Simitless!",
  "workspaces.welcomeBody":
    "Mae man gwaith yn dal eich apiau, eu data a'r bobl rydych yn eu rhannu â nhw. Crëwch eich man gwaith cyntaf i ddechrau — gallwch ei ailenwi unrhyw bryd.",

  "workspace.apps": "apiau",
  "workspace.settings": "Gosodiadau",
  "workspace.noApps": "Dim apiau eto — crëwch un isod.",
  "workspace.searchApps": "Chwilio apiau…",
  "workspace.allLabels": "Pob un",
  "workspace.noAppsMatch": "Dim apiau'n cyfateb.",
  "workspace.newAppPlaceholder": "Enw'r ap newydd",
  "workspace.create": "Creu",

  "members.title": "Aelodau",
  "members.you": "(chi)",
  "members.online": "ar-lein",
  "members.offline": "all-lein",
  "members.leave": "Gadael",
  "members.remove": "Tynnu",
  "members.leaveConfirm": "Gadael y man gwaith hwn?",
  "members.removeConfirm": "Tynnu {name} o'r man gwaith?",
  "members.pending": "Gwahoddiadau'n aros",
  "members.revoke": "Dirymu",
  "members.invite": "Gwahodd",
  "members.role.viewer": "gwyliwr",
  "members.role.member": "aelod",
  "members.role.admin": "gweinyddwr",
  "members.role.owner": "perchennog",

  "wsSettings.title": "Gosodiadau'r man gwaith",
  "wsSettings.general": "Cyffredinol",
  "wsSettings.rename": "Ailenwi",
  "wsSettings.saved": "Wedi'i gadw.",
  "wsSettings.profile": "Proffil",
  "wsSettings.postalAddress": "Prif gyfeiriad post",
  "wsSettings.website": "Cyfeiriad gwefan",
  "wsSettings.supportContact": "Cyswllt cymorth",
  "wsSettings.defaultLanguage": "Iaith ddiofyn",
  "wsSettings.saveProfile": "Cadw'r proffil",
  "wsSettings.yourRole": "Eich rôl:",
  "wsSettings.danger": "Parth perygl",
  "wsSettings.dangerBody":
    "Mae dileu man gwaith yn cael gwared yn barhaol ar ei holl apiau, cofnodion a hanes.",
  "wsSettings.delete": "Dileu'r man gwaith hwn",
  "wsSettings.deleteConfirm": "Dileu “{name}” a'i HOLL ddata go iawn? Ni ellir dadwneud hyn.",
  "wsSettings.notFound": "Heb ganfod y man gwaith.",

  "account.title": "Gosodiadau'r cyfrif",
  "account.profile": "Proffil",
  "account.saveName": "Cadw'r enw",
  "account.nameSaved": "Enw wedi'i ddiweddaru.",
  "account.email": "E-bost",
  "account.verified": "wedi'i wirio",
  "account.notVerified": "heb ei wirio",
  "account.resendVerification": "Ail-anfon yr e-bost gwirio",
  "account.verificationSent": "E-bost gwirio wedi'i anfon.",
  "account.changePassword": "Newid cyfrinair",
  "account.currentPassword": "Cyfrinair cyfredol",
  "account.passwordChanged": "Cyfrinair wedi'i newid. Allgofnodwyd y sesiynau eraill.",

  "breadcrumbs.appMenu": "Dewislen y rhaglen",
  "app.dashboards": "Dangosfyrddau",
  "app.workflows": "Awtomatiaethau",
  "app.newTablePlaceholder": "Enw'r math data newydd",
  "app.addTable": "Ychwanegu math data",
  "app.noTables": "Dim mathau data eto — ychwanegwch un i ddiffinio'ch data.",
  "app.schema": "Sgema",
  "app.import": "Mewnforio",
  "app.export": "Allforio CSV",

  // M60 P1: notebook pages
  "app.pages": "Tudalennau",
  "app.newPage": "Tudalen newydd",
  "app.noPages": "Dim tudalennau eto.",
  "page.title": "Teitl",
  "page.untitled": "Di-deitl",
  "page.body": "Corff",
  "page.addSubpage": "+ Ychwanegu is-dudalen",
  "page.subpages": "Is-dudalennau",
  "page.delete": "Dileu tudalen",
  "page.deleteConfirm": "Dileu'r dudalen hon a'i his-dudalennau?",
  "page.back": "Yn ôl i'r ap",

  "entry.edit": "Golygu",
  "entry.cancelEdit": "Canslo golygu",
  "entry.delete": "Dileu",
  "entry.save": "Cadw",
  "entry.cancel": "Canslo",
  "entry.history": "Hanes",
  "entry.noHistory": "Dim newidiadau wedi'u cofnodi.",
  "entry.restore": "Adfer y fersiwn hon",
  "entry.referencedBy": "Cyfeirir ato gan",
  "entry.noFields": "Dim meysydd.",
  "entry.notFound": "Heb ganfod y cofnod.",
  "entry.lockWarning":
    "Mae rhywun arall yn golygu'r cofnod hwn ar hyn o bryd — gall cadw drosysgrifo eu newidiadau.",
  "entry.duplicate": "Dyblygu",
  "entry.close": "Cau",
  "entry.fullScreen": "Sgrin lawn",

  "tour.title": "Taith gyflym",
  "tour.step1": "Mae tablau a meysydd yn byw yn y panel Sgema — dyluniwch eich data yno.",
  "tour.step2": "Mae cofnodion yn ymddangos yn y canol: ychwanegu, chwilio, hidlo a newid golwg.",
  "tour.step3": "Mae dangosfyrddau'n siartio'ch data; mae awtomatiaethau'n ei roi ar waith.",
  "tour.step4": "Gwahoddwch gydweithwyr o dudalen y man gwaith — rolau sy'n rheoli'r hawliau.",
  "tour.done": "Iawn",

  "theme.toggle": "Thema",
  "theme.light": "Golau",
  "theme.dark": "Tywyll",
  "theme.system": "System",
  "lang.label": "Iaith",
  "lang.suggest": "Parhau yn {language}?",
  "lang.switch": "Newid",
  "lang.keep": "Dim diolch",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Rhowch gynnig arni — dim angen cyfrif",
  "auth.acceptTermsPrefix": "Rwy'n derbyn y",
  "auth.termsOfService": "Telerau Gwasanaeth",
  "auth.andThe": "a'r",
  "auth.privacyPolicy": "Polisi Preifatrwydd",
  "account.claimTitle": "Hawlio eich cyfrif",
  "account.claimBody":
    "Rydych yn defnyddio cyfrif gwadd. Ychwanegwch e-bost a chyfrinair i gadw eich data a mewngofnodi o unrhyw le.",
  "account.claim": "Creu fy nghyfrif",

  // AI assistant (M35)
  "ai.buildTitle": "Adeiladu gydag AI",
  "ai.promptPlaceholder": "Disgrifiwch yr ap sydd ei angen arnoch — tablau, meysydd, perthnasoedd…",
  "ai.generate": "Cynhyrchu",
  "ai.generating": "Yn meddwl…",
  "ai.previewTitle": "Ap arfaethedig",
  "ai.previewHint": "does dim wedi'i greu eto — adolygwch y sgema yn gyntaf",
  "ai.create": "Creu'r ap hwn",
  "ai.discard": "Taflu",
  "ai.notConfigured": "Nid yw AI wedi'i ffurfweddu ar gyfer y man gwaith hwn.",
  "ai.configureLink": "Ffurfweddwch ddarparwr yng ngosodiadau'r man gwaith.",
  "ai.askTitle": "Gofyn i'r AI",
  "ai.askPlaceholder": "Gofynnwch gwestiwn am gofnodion y tabl hwn…",
  "ai.askButton": "Gofyn",
  "ai.askRecords": "Yn seiliedig ar y {count} cofnod diweddaraf.",
  "ai.tierFree": "Atebwyd gan y model am ddim.",
  "ai.tierDegraded": "Mae cwota AI heddiw wedi'i ddefnyddio — daeth yr ateb hwn o'r model am ddim.",
  "ai.fields": "meysydd",
  "ai.settingsTitle": "Darparwr AI",
  "ai.provider": "Darparwr",
  "ai.model": "Model",
  "ai.baseUrl": "URL y pwynt terfyn",
  "ai.apiKey": "Allwedd API (gwag: cedwir yr un sydd wedi'i storio)",
  "ai.save": "Cadw",
  "ai.clear": "Dileu'r ffurfweddiad",
  "ai.configured": "Wedi'i ffurfweddu: {provider} — {model}",
  "ai.fromPlatform":
    "Darperir AI gan y platfform hwn ({model}) — dim i'w osod. Ychwanegwch eich allwedd eich hun isod i ddefnyddio eich darparwr a'ch bilio eich hun.",

  // Builder AI (M36)
  "ai.suggestFields": "Awgrymu meysydd",
  "ai.suggestNone": "Dim awgrymiadau newydd.",
  "ai.add": "Ychwanegu",
  "ai.formulaTitle": "Fformiwla o ddisgrifiad",
  "ai.formulaPlaceholder": "e.e. pris gyda TAW 20%, wedi'i dalgrynnu i 2 le degol",
  "ai.formulaFieldName": "Enw'r maes newydd",
  "ai.addCalculation": "Ychwanegu maes cyfrifo",
  "ai.suggestMapping": "Awgrymu mapio",
  "ai.draftTitle": "Drafftio llif gwaith gydag AI",
  "ai.draftPlaceholder": "e.e. pan grëir cofnod, ei POSTio i'm gwe-fachyn",
  "ai.draftButton": "Drafftio",
  "ai.draftCreated": "Crëwyd y drafft wedi'i analluogi — adolygwch ef, yna galluogwch.",

  // Global search (M42)
  "search.title": "Chwilio",
  "search.placeholder": "Chwilio apiau, tablau a chofnodion…",
  "search.noResults": "Dim canlyniadau.",
  "search.hint": "Teipiwch o leiaf 2 nod.",

  // UX shell (M43)
  "app.tables": "Mathau data",
  "app.appMenu": "Ap",
  "app.documents": "Dogfennau",
  "app.email": "E-bost",
  "app.exportZip": "Allforio (.zip)",
  "app.terms": "Telerau ac Amodau",
  "app.dataLicence": "Trwydded data",

  // App main views (M44)
  "app.home": "Cartref",

  // SaaS consent (B33)
  "terms.updated": "Mae ein telerau wedi'u diweddaru.",
  "terms.review": "Adolygu'r telerau",
  "terms.accept": "Derbyn",

  // Research consent (M37 phase 0)
  "research.title": "Ymchwil a gwella",
  "research.consent": "Helpu i wella'r awgrymiadau apiau",
  "research.consentHint":
    "Yn rhannu siâp yr hyn rydych yn ei adeiladu — enwau mathau a meysydd, a sut maent yn cysylltu — byth y data sydd ynddynt.",
  "research.accountHint":
    "Yn berthnasol i weithleoedd a grëwch o hyn ymlaen; mae'r rhai presennol yn cadw eu gosodiad eu hunain.",
  "research.unanswered": "Nid ydych wedi ateb hyn eto.",
  "research.workspaceConsent": "Cyfrannu strwythur y gweithle hwn",
  "research.withdrawHint":
    "Mae diffodd hyn yn atal y casglu ac yn dileu'r hyn y mae'r gweithle hwn eisoes wedi'i gyfrannu.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Mewnforio o v1",
  "importV1.working": "Wrthi'n mewnforio…",
  "importV1.done": "Mewnforiwyd {tables} tabl, {fields} maes a {records} cofnod.",
  "importV1.notCarried": "Yr hyn na ddaeth drosodd:",

  // Guest hand-over link (B38)
  "claim.title": "Cymryd y gwaith hwn drosodd",
  "claim.explainer":
    "Adeiladodd cynorthwyydd hwn i chi. Mae'n symud i'ch cyfrif pan fyddwch yn ei gymryd — nid oes dim yn cael ei rannu'n ôl.",
  "claim.accept": "Ychwanegu at fy nghyfrif",
  "claim.signInFirst": "Mewngofnodwch neu crëwch gyfrif isod i'w gymryd.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Ategion",
  "plugins.hint":
    "Mae ategion yn ychwanegu golygfeydd ychwanegol a adeiladwyd gan drydydd partïon. Mae eu tudalennau'n rhedeg ym mhorwr pob aelod, mewn blwch tywod, a dim ond y cofnodion y gall yr aelod eu gweld eisoes a ddangosir iddynt — gosodwch ffynonellau rydych yn ymddiried ynddynt yn unig.",
  "plugins.empty": "Dim ategion wedi'u gosod.",
  "plugins.install": "Gosod",
  "plugins.uninstall": "Dadosod",
  "plugins.fetchFailed": "Nid oedd modd nôl y maniffest: {error}",
  "plugins.viewMissing": "Daw'r olygfa hon o ategyn nad yw wedi'i osod mwyach.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Parhau gyda {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Yma nawr: {names}",
  "presence.someone": "Rhywun arall",

  // Force-released field claims (B47)
  "locks.revoked": "rhyddhawyd gan weinyddwr",
  "locks.revokedDraft":
    "Cafodd eich newid heb ei gadw i {fields} ei ollwng: rhyddhaodd gweinyddwr y maes fel y gallai rhywun arall ei olygu.",
  "locks.title": "Pwy sy'n gweithio",
  "locks.hint":
    "Meysydd sy'n cael eu dal gan olygyddion ar hyn o bryd. Mae rhyddhau maes yn gollwng newid heb ei gadw'r deiliad — defnyddiwch ef pan fo ffurflen agored yn rhwystro pobl eraill.",
  "locks.none": "Nid oes neb yn dal maes ar hyn o bryd.",
  "locks.release": "Rhyddhau",
  "locks.expiresIn": "yn dod i ben ymhen {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "yn nhabl {table}",
  "locks.onRecord": "ar gofnod yn {table}",
  "locks.releaseConfirm":
    "Rhyddhau {field}? Bydd unrhyw newid heb ei gadw gan {name} i'r maes hwnnw'n cael ei ollwng.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "yn golygu cofnodion",
  "plugins.catalogue": "Ar gael i'w gosod",
  "plugins.choose": "Dewis",
  "plugins.installed": "Wedi'i gosod",
  "plugins.about": "Rhagor o wybodaeth",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Darparu cyfeiriadur (SCIM)",
  "scim.hint":
    "Gadewch i'ch cyfeiriadur ychwanegu a thynnu aelodau'r gweithle hwn yn awtomatig. Mae tynnu rhywun yn y cyfeiriadur yn dileu ei aelodaeth yma — nid ei gyfrif, sydd efallai'n perthyn i weithleoedd eraill.",
  "scim.endpoint": "Rhowch yr URL hwn i'ch cyfeiriadur:",
  "scim.empty": "Dim cysylltiad cyfeiriadur eto.",
  "scim.namePlaceholder": "Enw'r cysylltiad (e.e. Entra, Okta)",
  "scim.create": "Creu tocyn",
  "scim.tokenOnce":
    "Tocyn ar gyfer {name}. Dyma'r unig dro y caiff ei ddangos — copïwch ef i'ch cyfeiriadur nawr.",
  "scim.provisionsAs": "yn ychwanegu pobl fel {role}",
  "scim.lastUsed": "defnyddiwyd ddiwethaf {when}",
  "scim.neverUsed": "heb ei ddefnyddio eto",
  "scim.revoke": "Dirymu",
  "scim.revokeConfirm":
    "Dirymu {name}? Bydd eich cyfeiriadur yn peidio â gallu ychwanegu na thynnu aelodau, ond bydd yr aelodau presennol yn aros.",
};
