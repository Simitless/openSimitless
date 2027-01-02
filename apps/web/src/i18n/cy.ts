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

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Llwytho'r persbectif hwn",
  "data.perspectiveSaveInto":
    "Ailenwi a chadw'r hidlyddion/trefn/arddangosiad presennol i'r persbectif hwn",
  "data.perspectiveDefault": "Y persbectif rhagosodedig",
  "data.perspectiveMakeDefault": "Gwneud hwn yn rhagosodiad i bawb",
  "data.perspectiveSharedClickPrivate": "Rhennir gyda'r gweithle — cliciwch i'w wneud yn breifat",
  "data.perspectiveShare": "Rhannu gyda phawb yn y gweithle",
  "data.perspectivePublicLink": "Dolen gyhoeddus ddarllen-yn-unig (unrhyw un â'r ddolen)",
  "data.perspectiveDelete": "Dileu'r persbectif",
  "data.perspectiveMenu": "Persbectifau — golygfeydd wedi'u cadw o'r data hwn",
  "data.perspectiveLabel": "Persbectif",
  "data.perspectiveNamePrompt": "Enwch y persbectif hwn:",
  "data.displayAs": "Dangos fel",
  "data.viewTable": "Tabl",
  "data.filterMenu": "Hidlo — amodau AND/OR nythog",
  "data.filterClear": "Clirio pob hidlydd",
  "data.issuesTitle": "Cofnodion sy'n dal gwerth nad yw eu maes yn ei dderbyn mwyach",
  "data.issuesOnly": "Dangos y cofnodion hyn yn unig",
  "data.issuesStopOnly": "Rhoi'r gorau i ddangos cofnodion y broblem hon yn unig",
  "data.fieldsSettings": "Meysydd, gosodiadau a hawliau mynediad",
  "data.statsPanels": "Paneli ystadegau",
  "data.importExport": "Mewnforio / allforio data",
  "data.recalculate": "Ailgyfrifo holl feysydd cyfrifedig y math data hwn",
  "data.sharedView": "Golwg a rennir",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Cliciwch i olygu yn ei le",
  "data.codePlaceholder": "Cod…",
  "data.findByCode": "Dod o hyd i gofnod yn ôl ei god",
  "data.columnOptions": "Dewisiadau'r golofn",
  "data.systemColumn": "Colofn system",
  "data.pageFirst": "Tudalen gyntaf",
  "data.pagePrevious": "Tudalen flaenorol",
  "data.pageNext": "Tudalen nesaf",
  "data.pageLast": "Tudalen olaf",
  "data.pageNumber": "Rhif y dudalen",
  "data.rowsPerPage": "Rhesi fesul tudalen",
  "data.searchPlaceholder": "Chwilio…",
  "data.groupBy": "Grwpio rhesi yn ôl maes",
  "data.groupNone": "Dim grwpio",
  "data.toggleColumns": "Dangos / cuddio colofnau",
  "data.sortBy": "Trefnu yn ôl:",
  "data.sortToggleDirection": "Newid y cyfeiriad",
  "data.sortRemove": "Tynnu",
  "data.sortAdd": "Ychwanegu maes trefnu",
  "data.sortAddOption": "＋ ychwanegu trefn…",
  "data.editRowInPlace": "Golygu meysydd y rhes hon yn ei lle, heb agor y cofnod",
  "data.noFieldsYet": "Nid oes gan y tabl hwn feysydd eto.",
  "data.addFirstField": "Ychwanegu'r maes cyntaf",
  "data.needsSchemaAccess":
    "Mae angen i rywun sydd â mynediad at y sgema ychwanegu un cyn y gall data fynd i mewn.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Eich persbectifau",
  "data.perspectivesNoneYet": "Dim eto — cadwch yr olwg bresennol isod.",
  "data.perspectivesShared": "Wedi'u rhannu gyda'r gweithle",
  "data.perspectiveSaveCurrent": "Cadw'r olwg bresennol fel persbectif…",
  "data.perspectiveDeleteConfirm": "Dileu'r persbectif “{name}”?",
  "data.clearFilters": "Clirio'r hidlyddion",
  "data.filter": "Hidlo",
  "data.issuesHeading": "Gwerthoedd nad yw eu maes yn eu derbyn mwyach",
  "data.issuesRecordCount": "{count} cofnod",
  "data.issuesPartial": "Wedi'u cyfrif yn y {scanned} cofnod cyntaf — efallai bod rhagor.",
  "data.exportAs": "Allforio {label}",
  "data.importFrom": "Mewnforio {label}",
  "data.recalculating": "Ailgyfrifo…",
  "data.recalculateProgress": "{updated}/{scanned} wedi'u diweddaru",
  "data.recalculateAction": "Ailgyfrifo",
  "data.newEntry": "Cofnod newydd",
  "data.publicLink": "Dolen gyhoeddus:",
  "data.copy": "Copïo",
  "data.revoke": "Dirymu",
  "data.statsDescribingOne": "Yn disgrifio'r 1 cofnod a ddewiswyd.",
  "data.statsDescribingMany": "Yn disgrifio'r {count} cofnod a ddewiswyd.",
  "data.statsDescribingPartial":
    "Yn disgrifio {count} o'r {total} cofnod a ddewiswyd — mae'r gweddill ar dudalennau eraill.",
  "data.statsDescribeAll": "Disgrifio pob un",
  "data.statsNone": "Nid oes meysydd ag ystadegau ar y math data hwn.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Rhywun arall",
  "data.noMatch": "Dim canlyniad",
  "data.save": "Cadw",
  "data.cancel": "Canslo",
  "data.metaCreated": "Crëwyd",
  "data.metaModified": "Newidiwyd",
  "data.sortAscending": "Trefnu esgynnol",
  "data.sortDescending": "Trefnu disgynnol",
  "data.sortClear": "Clirio'r drefn",
  "data.ungroup": "Dadwneud y grwpio",
  "data.groupByThisField": "Grwpio yn ôl y maes hwn",
  "data.hideColumn": "Cuddio'r golofn",
  "data.editField": "Golygu'r maes",
  "data.countResult": "canlyniad",
  "data.countResults": "o ganlyniadau",
  "data.countRecord": "cofnod",
  "data.countRecords": "o gofnodion",
  "data.pagePrefix": "Tudalen",
  "data.pageOfTotal": "o {total}",
  "data.rowOnPageSelected": "Mae'r 1 rhes ar y dudalen hon wedi'i dewis.",
  "data.rowsOnPageSelected": "Mae'r {count} rhes ar y dudalen hon wedi'u dewis.",
  "data.selectAllMatchingOne": "Dewis yr 1 cofnod sy'n cyfateb",
  "data.selectAllMatching": "Dewis pob un o'r {total} cofnod sy'n cyfateb",
  "data.selectAllCapped": "(wedi'i gapio ar y {cap} cyntaf)",
  "data.search": "Chwilio",
  "data.groupByField": "Grwpio yn ôl {name}",
  "data.columns": "Colofnau",
  "data.columnsHidden": "{count} wedi'u cuddio",
  "data.columnsData": "Data",
  "data.columnsMetadata": "Metadata",
  "data.columnsAll": "Pob un",
  "data.columnsNone": "Dim",
  "data.showRows": "Dangos",
  "data.perPage": "fesul tudalen",
  "data.sortClearAll": "clirio",
  "data.openRecord": "Agor",
  "data.viewRecord": "Gweld",
  "data.editRecord": "Golygu",
  "data.quickEdit": "Golygu cyflym",
  "data.formAccordion": "Ffurflen",
  "data.formAccordionTitle":
    "Agor y ffurflen olygu lawn mewn acordion o dan y rhes hon — pob maes, yn ei gyd-destun",
  "data.deleteRecord": "Dileu",
  "data.noResultsFor": "Dim canlyniadau ar gyfer “{query}”.",
  "data.noEntriesYet": "Dim cofnodion eto.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Cymorth am yr amserlen gydweddu",
  "schema.helpConnectorMatch": "Cymorth am faes cydweddu'r cysylltydd",
  "schema.helpDeliveryMatch": "Cymorth am faes cydweddu'r danfoniad",
  "schema.helpCommaDecimals": "Cymorth am ddegolion coma",
  "schema.helpNumberBase": "Cymorth am sail y rhif",
  "schema.helpListSeparator": "Cymorth am wahanydd y rhestr",
  "schema.helpCreateLink": "Cymorth am y ddolen greu gyhoeddus",
  "schema.helpReadOnly": "Cymorth am ddarllen-yn-unig",
  "schema.helpHelperField": "Cymorth am feysydd cynorthwyol",
  "schema.helpIndexing": "Cymorth am fynegeio",
  "schema.helpInlineEdit": "Cymorth am olygu mewnol",
  "schema.helpFieldEditor": "Cymorth am olygydd y maes",
  "schema.helpTranslatable": "Cymorth am gyfieithadwy",
  "schema.helpValuePattern": "Cymorth am batrwm y gwerth",
  "schema.helpPortalVisibility": "Cymorth am welededd y porth",
  "schema.helpClosedPeriods": "Cymorth am gyfnodau caeedig",
  "schema.helpRecordLabel": "Cymorth am label y cofnod",
  "schema.helpRecordColour": "Cymorth am liw'r cofnod",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Cydweddu'n awtomatig ar yr amserlen hon, wedi'i hysgrifennu fel cron — {example} bob awr. Mae gwag yn golygu â llaw yn unig.",
  "schema.proseConnectorMatch":
    "Mae rhes a gydweddir y mae ei gwerth yma'n bodoli eisoes yn diweddaru'r cofnod hwnnw yn lle mewnosod un arall.",
  "schema.proseDeliveryMatch":
    "Mae danfoniad y mae ei werth yma'n bodoli eisoes yn diweddaru'r cofnod hwnnw yn lle creu un arall. Dim ond meysydd rydych chi'n eu mapio uchod y gellir eu dewis.",
  "schema.proseCommaDecimals":
    "Trin y coma fel y gwahanydd degol, fel bod “1 234,56” yn troi'n 1234.56.",
  "schema.proseNumberBase":
    "Dehongli rhifau cyfan yn y sail hon (2–36) — 16 ar gyfer hecsadegol, 2 ar gyfer deuaidd. Mae gwag yn golygu degol.",
  "schema.proseListSeparator": "Hollti eitemau'r rhestr ar y llinyn hwn yn lle ar gomas.",
  "schema.proseCreateLink":
    "URL cyfrinachol y gall unrhyw un ei ddefnyddio i gyflwyno un cofnod i'r tabl hwn — heb gyfrif, a heb fynediad at weddill yr ap.",
  "schema.proseReadOnly":
    "Ni all neb newid gwerthoedd ar ôl eu creu — gan gynnwys gweinyddwyr. Ar gyfer data a reolir gan beiriant neu ddata ysgrifennu-unwaith.",
  "schema.proseHelperFieldA":
    "Cadw'r gwerth, cuddio'r maes: oddi ar y ffurflen, allan o'r rhestr golofnau. Ar gyfer rhannau gweithredol cyfrifiad — is-gyfanswm y mae fformiwla ei angen, cod y mae mewnforio'n ei gario.",
  "schema.proseHelperFieldStrong": "Nid gosodiad preifatrwydd mohono",
  "schema.proseHelperFieldB":
    ": mae'r gwerth yn dal i fod yn yr allforion ac yn yr API. I'w atal rhag pobl, gosodwch hawl darllen y maes yn lle hynny.",
  "schema.proseIndexing":
    "Cadw mynegai ar y maes hwn fel bod hidlo a threfnu'n aros yn gyflym wrth i'r tabl dyfu. Fe'i hadeiledir yn y cefndir; gallwch ddal ati i weithio.",
  "schema.proseInlineEdit":
    "Golygu gwerth y maes hwn yn uniongyrchol yn y tabl drwy glicio ei gell (golygu mewnol y system flaenorol). Ni chynigir hyn ar feysydd darllen-yn-unig na meysydd cyfrifedig.",
  "schema.proseFieldEditor":
    "Pa reolydd y mae pobl yn ei ddefnyddio i lenwi'r maes hwn. Dim ond hynny y mae golygydd ategyn yn ei newid — mae'r hyn a gedwir yn dal i fod yn werth y math maes ei hun, wedi'i ddilysu yn yr un ffordd, ac yn ddarllenadwy gan allforion, fformiwlâu a'r API p'un a yw'r ategyn wedi'i osod ai peidio.",
  "schema.proseTranslatable":
    "Gall cofnodion gario cyfieithiadau o'r maes hwn yn ieithoedd cynnwys yr ap (M58); mae'r gwerth a gedwir yn aros yn yr iaith ragosodedig.",
  "schema.proseValuePattern":
    "Rhaid i werthoedd gyd-fynd â'r mynegiad rheolaidd hwn, a wirir wrth ichi deipio ac eto pan gedwir y cofnod.",
  "schema.prosePortalVisibility":
    "Gall defnyddwyr porth allanol — pobl heb sedd yn y gweithle hwn — gyflwyno cofnodion yma a gweld y rhai a gyflwynwyd ganddynt, dim mwy.",
  "schema.proseClosedPeriods":
    "Mae cofnodion sydd wedi'u dyddio ar neu cyn y diwrnod cau wedi'u setlo: dim golygu, dim dileu, a dim byd newydd wedi'i ddyddio i mewn i'r cyfnod — mae rhesi is-dabl yn setlo gyda'u rhiant. Cau mis yw symud y diwrnod ymlaen; ailagor yw ei symud yn ôl, ac mae'r ddau'n glanio yn hanes ffurfweddiad yr ap.",
  "schema.proseRecordLabel":
    "Y meysydd sy'n cyfansoddi label arddangos pob cofnod — ym mhob man lle enwir cofnod yn hytrach na'i ddangos yn llawn. Cliciwch nhw yn y drefn rydych am iddynt gael eu darllen.",
  "schema.proseRecordColour":
    "Y maes y mae ei werth yn lliwio pob cofnod lle mae golwg yn dangos un — ymyl teilsen ffolder, er enghraifft. Naill ai maes lliw, neu unrhyw faes dewisiadau sydd â lliwiau wedi'u gosod ar ei ddewisiadau (mae “wedi'i rwystro” yn goch). Fe'i darllenir o'r maes bob tro y'i dangosir, felly mae newid y maes yn newid y lliw ar unwaith.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Math data",
  "schema.rename": "Ailenwi",
  "schema.fieldName": "Enw'r maes",
  "schema.required": "gofynnol",
  "schema.unique": "unigryw",
  "schema.readOnly": "darllen-yn-unig",
  "schema.helperField": "maes cynorthwyol",
  "schema.indexed": "mynegeiedig",
  "schema.inlineEdit": "golygu mewnol",
  "schema.builtInEditor": "golygydd mewnol",
  "schema.translatable": "cyfieithadwy",
  "schema.editableBy": "golygadwy gan",
  "schema.visibleTo": "gweladwy i",
  "schema.viewableBy": "gweladwy gan",
  "schema.save": "Cadw",
  "schema.cancel": "Canslo",
  "schema.delete": "Dileu",
  "schema.addField": "Ychwanegu maes",
  "schema.editFieldTitle": "Golygu gosodiadau a mynediad y maes hwn",
  "schema.uniqueValues": "gwerthoedd unigryw",
  "schema.requiredConditionally": "gofynnol, yn amodol",
  "schema.roleRestricted": "maes cyfyngedig yn ôl rôl",
  "schema.valuePatternPlaceholder": "patrwm (regex)",
  "schema.defaultPlaceholder": "rhagosodiad",
  "schema.prefillsNewRecords": "Rhaglenwi cofnodion newydd",
  "schema.strandedWarning":
    "⚠ Byddai cadw hyn yn gadael {count}{more} cofnod yn dal gwerth na fyddai'r maes hwn yn ei dderbyn mwyach — er enghraifft “{sample}”. Ni ddilëir dim: maent yn aros, wedi'u fflagio, ac yn ymddangos yn rhestr broblemau'r tabl.",
  "schema.subTypes": "Is-fathau",
  "schema.noSubTypes": "Dim — mae cofnodion is-fath yn byw y tu mewn i gofnod rhiant.",
  "schema.addSubType": "Ychwanegu is-fath",
  "schema.newSubTypeName": "Enw'r is-fath newydd",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "lliw",
  "schema.reset": "ailosod",
  "schema.pageSize": "maint y dudalen",
  "schema.hideDisplayOnly": "Cuddio (arddangos yn unig — nid rheoli mynediad)",
  "schema.recordOpening": "Agor cofnodion (golygydd naid y system flaenorol)",
  "schema.opensAs": "yn agor fel",
  "schema.popupMode": "modd naid",
  "schema.popupWidth": "lled y naid",
  "schema.hideOnRecordView": "Cuddio ar olwg y cofnod (naid neu dudalen lawn)",
  "schema.showAsTab": "dangos fel tab ar y cofnod rhiant (yn lle adran wedi'i phentyrru)",
  "schema.membersSeeOwn": "mae aelodau'n gweld eu cofnodion eu hunain yn unig",
  "schema.membersEditOwn": "mae aelodau'n golygu eu cofnodion eu hunain yn unig",
  "schema.portalVisible": "gweladwy yn y porth (defnyddwyr allanol)",
  "schema.closedPeriod": "Cyfnod caeedig",
  "schema.closedThrough": "wedi cau hyd at",
  "schema.recordsPerParent": "Cofnodion fesul rhiant (cyfyngiadau gwrthrych y system flaenorol)",
  "schema.childCountHint":
    "Mae “ar y mwyaf” yn gwrthod y cofnod a fyddai'n mynd y tu hwnt iddo; mae “o leiaf” yn gwrthod y dileu a fyddai'n gostwng islaw iddo — nid oes gan riant blant pan y'i crëir, felly dim ond ar y ffordd i lawr y gellir gorfodi llawr.",
  "schema.recordLabel": "Label y cofnod",
  "schema.recordLabelHint":
    "Dewiswch y meysydd (yn nhrefn) sy'n enwi pob cofnod ym mhob man — perthnasoedd, chwilio, briwsion bara. Heb ei osod = awtomatig (y maes testun cyntaf sydd â gwerth).",
  "schema.recordColour": "Lliw'r cofnod",
  "schema.noColourSources":
    "Ychwanegwch faes lliw at y tabl hwn, neu gosodwch liwiau ar ddewisiadau maes dewisiadau, i ddefnyddio hyn.",
  "schema.dataLicence": "Trwydded ddata",
  "schema.overrideForTable": "Diystyru ar gyfer y tabl hwn",
  "schema.dataConnectors": "Cysylltyddion data",
  "schema.connectorsHint":
    "Tynnu rhesi o ffynhonnell allanol i'r tabl hwn. Mae colofnau'r ffynhonnell yn mapio i feysydd yn ôl enw. Mae maes cydweddu'n troi ailgydweddu'r un gwerth yn ddiweddariad yn lle rhes newydd; mae amserlen yn cydweddu'n awtomatig yn lle ar alw yn unig.",
  "schema.syncNow": "Cydweddu nawr",
  "schema.addConnector": "Ychwanegu cysylltydd",
  "schema.matchOn": "cydweddu ar",
  "schema.syncSchedulePlaceholder": "cron (i ffwrdd)",
  "schema.syncSchedule": "Amserlen gydweddu",
  "schema.matchField": "Maes cydweddu",
  "schema.deliveryMatchField": "Maes cydweddu'r danfoniad",
  "schema.inboundWebhook": "Bachyn gwe sy'n dod i mewn",
  "schema.webhookHint":
    "URL y mae system allanol (n8n, Zapier, Stripe…) yn POSTio JSON iddo, gan greu neu ddiweddaru un cofnod yma — dim cyfrif, dim ffurflen.",
  "schema.incomingKeyPlaceholder": "allwedd JSON sy'n dod i mewn (customer.email)",
  "schema.revoke": "dirymu",
  "schema.rotate": "cylchdroi",
  "schema.mintNewSecret": "Bathu cyfrinach newydd — mae'r hen ddolen yn peidio â gweithio",
  "schema.publicCreateLink": "Dolen greu gyhoeddus",
  "schema.createLink": "Creu dolen",
  "schema.portalUsersSee": "mae defnyddwyr y porth yn gweld",
  "schema.acceptSubmissions": "derbyn cyflwyniadau",
  "schema.remove": "tynnu",
  "schema.valuePlaceholder": "gwerth",
  "schema.valueOrMePlaceholder": "gwerth neu {{me.email}}",
  "schema.optionLabelsIn": "labeli dewisiadau yn",
  "schema.saveLabels": "Cadw'r labeli",
  "schema.changeKindTo": "newid y math i",
  "schema.commaDecimals": "degolion coma",
  "schema.radixPlaceholder": "sail",
  "schema.numberBase": "Sail y rhif",
  "schema.separatorPlaceholder": "gwahanydd",
  "schema.listSeparator": "Gwahanydd y rhestr",
  "schema.previewConversion": "Rhagolwg o'r trawsnewid",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Patrwm y gwerth",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "cydweddu ar {name}",
  "schema.addRule": "＋ ychwanegu rheol",
  "schema.portalRulesA":
    "Mae rheolau'n cyfuno ag AND. Gall gwerthoedd gyfeirio at y defnyddiwr sydd wedi mewngofnodi:",
  "schema.portalRulesB": "Y gosodiad clasurol: mae maes e-bost sy'n",
  "schema.portalRulesEquals": "yn hafal i",
  "schema.portalRulesC": "yn dangos i bob cwsmer y rhesi a ffeiliodd crëwr o dan eu cyfeiriad.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "cadw",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "{table} newydd",
  "createLink.intro": "Llenwch y ffurflen isod — mae eich cyflwyniad yn mynd yn syth i'r gweithle.",
  "createLink.thanks": "Diolch — cofnodwyd eich cyflwyniad.",
  "createLink.again": "Cyflwyno un arall",
  "createLink.loading": "Wrthi'n llwytho…",
  "createLink.gone":
    "Nid yw'r ffurflen hon ar gael. Efallai bod y ddolen wedi'i dirymu, neu fod y cyfeiriad yn anghyflawn.",
  "share.loading": "Wrthi'n llwytho…",
  "share.poweredBy": "Wedi'i bweru gan Simitless",
  "share.readOnly": "{table} · darllen yn unig",
  "share.noEntries": "Dim cofnodion.",
  "share.viewGone":
    "Nid yw'r olwg hon ar gael. Efallai bod y ddolen wedi'i thynnu'n ôl, neu fod y cyfeiriad yn anghyflawn.",
  "share.pageGone":
    "Nid yw'r dudalen hon ar gael. Efallai bod y ddolen wedi'i thynnu'n ôl, neu fod y cyfeiriad yn anghyflawn.",
  "invite.loading": "Wrthi'n llwytho'r gwahoddiad…",
  "invite.join": "Ymuno â {workspace}",
  "invite.asRole": "Rydych wedi'ch gwahodd fel {role}.",
  "invite.accept": "Derbyn y gwahoddiad",
  "invite.needsAccount": "Mewngofnodwch neu grëwch gyfrif isod i'w dderbyn.",
  "invite.spentAccepted":
    "Mae'r gwahoddiad hwn eisoes wedi'i ddefnyddio. Mewngofnodwch a dylai'r gweithle fod yno'n aros amdanoch.",
  "invite.spentDeclined":
    "Gwrthodwyd y gwahoddiad hwn. Gofynnwch i bwy bynnag a'i hanfonodd am un newydd.",
  "invite.spentExpired":
    "Mae'r gwahoddiad hwn wedi dod i ben. Gofynnwch i bwy bynnag a'i hanfonodd am un newydd.",
  "invite.unknown":
    "Nid yw'r ddolen wahodd hon yn ddilys. Gofynnwch i bwy bynnag a'i hanfonodd am un newydd.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Wrthi'n llwytho…",
  "portal.pages": "Tudalennau",
  "portal.allPages": "← Pob tudalen",
  "portal.checkInbox": "Edrychwch yn eich mewnflwch",
  "portal.checkInboxBody":
    "Os gellir defnyddio {email} yma, rydym wedi anfon dolen ato. Dilynwch y ddolen i fewngofnodi.",
  "portal.backToLogin": "Yn ôl i fewngofnodi",
  "portal.signInOrCreate": "Mewngofnodwch, neu grëwch gyfrif i ddechrau.",
  "portal.signInOnly": "Mewngofnodwch i barhau.",
  "portal.createAccount": "Creu cyfrif",
  "portal.logIn": "Mewngofnodi",
  "portal.logOut": "Allgofnodi",
  "portal.yourName": "Eich enw",
  "portal.email": "E-bost",
  "portal.password": "Cyfrinair (8+ nod)",
  "portal.emailMeALink": "E-bostiwch ddolen ataf",
  "portal.noPassword": "Dim cyfrinair? E-bostiwch ddolen fewngofnodi ataf yn lle hynny",
  "portal.usePassword": "Defnyddio cyfrinair yn lle hynny",
  "portal.submit": "Cyflwyno",
  "portal.save": "Cadw",
  "portal.cancel": "Canslo",
  "portal.edit": "Golygu",
  "portal.emptyOwn": "Nid ydych wedi ychwanegu dim eto.",
  "portal.emptyAll": "Dim byd yma eto.",
  "portal.verifyTitle": "Dilyswch eich cyfeiriad e-bost.",
  "portal.verifyBody":
    "Rydym wedi anfon dolen ddilysu i'ch mewnflwch. Unwaith y byddwch yn ei chadarnhau, bydd eich cofnodion yn ymddangos yma.",
  "portal.noTables": "Nid oes gan y porth hwn unrhyw fathau o ddata eto.",
  "portal.unavailable":
    "Nid yw'r porth hwn ar gael. Efallai bod y ddolen wedi'i thynnu i lawr, neu fod y cyfeiriad yn anghyflawn.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Wrthi'n llwytho…",
  "openApp.poweredBy": "Wedi'i bweru gan Simitless",
  "openApp.openApp": "Agor yr ap →",
  "openApp.protected": "Mae'r ap hwn wedi'i ddiogelu",
  "openApp.passphrase": "Cyfrinymadrodd",
  "openApp.open": "Agor",
  "openApp.introduceYourself": "Mae cyhoeddwr yr ap hwn yn gofyn i ymwelwyr gyflwyno eu hunain.",
  "openApp.captureName": "Enw",
  "openApp.captureEmail": "E-bost",
  "openApp.capturePhone": "Ffôn",
  "openApp.continue": "Parhau",
  "openApp.requestJoin": "Gofyn am ymuno â'r gweithle hwn",
  "openApp.joinSent": "Anfonwyd y cais — bydd gweinyddwr yn ei adolygu.",
  "openApp.signInToRequest": "Mewngofnodwch i ofyn am fynediad",
  "openApp.contentLanguage": "Iaith y cynnwys",
  "openApp.langDefault": "rhagosodedig",
  "openApp.submitEntry": "+ Cyflwyno cofnod",
  "openApp.entryRecorded": "Diolch — cofnodwyd eich cofnod.",
  "openApp.noRecords": "Dim cofnodion eto.",
  "openApp.footer": "Golwg gyhoeddus, darllen yn unig · wedi'i bweru gan Simitless ·",
  "openApp.termsLink": "Telerau a thrwydded data",
  "legal.publicOnly": "Dim ond ar gyfer apiau cyhoeddus y mae'r dudalen hon ar gael.",
  "legal.title": "Telerau defnyddio a thrwydded data",
  "legal.composedA": "Wedi'i lunio'n awtomatig o'r hyn y mae",
  "legal.composedB": " yn ei ddatgan.",
  "legal.theApp": "Y rhaglen",
  "legal.noDescription": "(dim disgrifiad wedi'i osod eto)",
  "legal.operator": "Gweithredwr",
  "legal.aWorkspace": "Gweithle Simitless",
  "legal.administeredBy": ", a weinyddir gan {name}",
  "legal.contactOperator": ". Cysylltwch â'r gweithredwr drwy'r rhaglen ei hun.",
  "legal.access": "Mynediad",
  "legal.publiclyReadable": "Mae'r rhaglen hon yn ddarllenadwy'n gyhoeddus.",
  "legal.visitorsMaySubmit":
    "Caiff ymwelwyr hefyd gyflwyno cofnodion newydd; mae cyflwyniadau'n mynd drwy strwythur data'r gweithredwr a gellir eu cymedroli neu eu tynnu.",
  "legal.membersOnlyWrite": "Dim ond aelodau'r gweithle sy'n gallu ychwanegu neu newid cofnodion.",
  "legal.dataLicence": "Trwydded data",
  "legal.providedUnder": "Darperir y data a gyhoeddir yma o dan",
  "legal.attribution": "Mae angen priodoli.",
  "legal.noCommercial": "Ni chaniateir defnydd masnachol.",
  "legal.noModified": "Ni chaniateir ailddosbarthu wedi'i addasu.",
  "legal.shareAlike": "Rhaid i ddata deilliadol gadw'r un drwydded.",
  "legal.noLicence":
    "Nid oes trwydded data benodol wedi'i gosod — cedwir pob hawl gan y gweithredwr oni nodir yn wahanol.",
  "legal.operatorTerms": "Telerau'r gweithredwr",
  "legal.additionalTerms": "Mae'r gweithredwr yn cyhoeddi telerau ychwanegol:",
  "legal.platform": "Platfform",
  "legal.hosted":
    "Wedi'i gynnal ar Simitless. Mae'r platfform yn storio'r data ar ran y gweithredwr ac nid yw'n hawlio hawliau drosto.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Dewislen",
  "shell.closeMenu": "Cau'r ddewislen",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (yn {field})",
  "presence.reading": "{name} (yn darllen)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Golwg ragosodedig",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Eich data",
  "portal.download": "Lawrlwytho copi",
  "portal.eraseMe": "Dileu fy mynediad",
  "portal.eraseConfirm":
    "Dileu eich mynediad i'r ap hwn? Mae cofnodion a gyflwynwyd gennych yn aros gyda pherchennog yr ap, heb eu cysylltu â'ch cyfrif mwyach.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Pobl yn {org}",
  "portal.orgAdmin": "gweinyddwr",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Rhowch y cod chwe digid o'ch ap dilysu.",
  "auth.twoFactorCode": "Cod chwe digid",
  "auth.twoFactorVerify": "Gwirio",
  "auth.twoFactorHint": "Wedi colli'ch ffôn? Rhowch un o'ch codau adfer yn lle hynny.",
  "auth.twoFactorBad": "Ni dderbyniwyd y cod hwnnw.",
  "account.twoFactor": "Dilysu dau ffactor",
  "account.twoFactorBody":
    "Gofyn am god o'ch ap dilysu yn ogystal â'ch cyfrinair wrth fewngofnodi.",
  "account.twoFactorEnabled": "Mae dilysu dau ffactor ymlaen.",
  "account.twoFactorTurnOn": "Troi dilysu dau ffactor ymlaen",
  "account.twoFactorTurnOff": "Diffodd dilysu dau ffactor",
  "account.twoFactorScan":
    "Sganiwch hwn yn eich ap dilysu, neu gludwch y cyfeiriad iddo, ac yna cadarnhewch gyda'r cod mae'n ei ddangos.",
  "account.twoFactorCode": "Cod chwe digid",
  "account.twoFactorConfirm": "Cadarnhau'r cod",
  "account.twoFactorCodesTitle": "Codau adfer",
  "account.twoFactorCodesBody":
    "Cadwch y rhain yn rhywle diogel. Mae pob un yn eich mewngofnodi unwaith os collwch eich ffôn, a dim ond nawr y cânt eu dangos.",
  "account.twoFactorOn": "Mae dilysu dau ffactor ymlaen bellach.",
  "account.twoFactorOff": "Mae dilysu dau ffactor wedi'i ddiffodd bellach.",
  "account.twoFactorFailed": "Ni dderbyniwyd y cyfrinair hwnnw.",
  "account.twoFactorBadCode": "Ni dderbyniwyd y cod hwnnw.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Allweddi mynediad",
  "account.passkeysBody":
    "Mewngofnodwch gyda'ch olion bysedd, eich wyneb neu allwedd ddiogelwch. Ni ellir dwyn allwedd fynediad drwy we-rwydo: mae'r porwr yn gwirio'r wefan cyn ei defnyddio.",
  "account.passkeyName": "Rhowch enw i'r allwedd hon",
  "account.passkeyAdd": "Ychwanegu allwedd fynediad",
  "account.passkeyAdded": "Allwedd fynediad wedi'i hychwanegu.",
  "account.passkeyFailed": "Nid oedd modd ychwanegu'r allwedd honno.",
  "account.passkeyRemove": "Tynnu",
  "account.passkeyNone": "Dim allweddi mynediad eto.",
  "account.passkeySynced": "wedi'i chydweddu",
  "account.passkeyThisDevice": "y ddyfais hon yn unig",
  "account.passkeyUnnamed": "Allwedd heb enw",
  "account.passkeyOnlyOne":
    "Dyma eich unig allwedd fynediad. Ychwanegwch un arall ar ddyfais wahanol — mae allwedd sy'n byw ar un ddyfais yn diflannu gyda hi.",
  "auth.passkeySignIn": "Mewngofnodi gydag allwedd fynediad",
  "auth.passkeyFailed": "Ni wnaeth yr allwedd honno eich mewngofnodi.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Cadarnhewch mai chi sydd yma",
  "stepUp.body":
    "Mae hyn yn trosglwyddo llawer o ddata ar unwaith, felly rydym yn gofyn eto. Mae eich ateb yn para {minutes} munud.",
  "stepUp.confirm": "Cadarnhau",
  "stepUp.cancel": "Canslo",
  "stepUp.failed": "Ni dderbyniwyd hynny.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Dyfeisiau",
  "account.devicesBody":
    "Porwyr y mae'r cyfrif hwn wedi mewngofnodi ohonynt. Mae un newydd yn cael e-bost, felly cewch wybod os yw rhywun arall yn defnyddio eich cyfrinair. Mae anghofio un yn golygu bod y mewngofnod nesaf ohono yn cael ei drin fel un newydd.",
  "account.deviceForget": "Anghofio",
  "account.deviceNone": "Dim dyfeisiau wedi'u cofnodi eto.",
  "account.deviceUnknownNetwork": "rhwydwaith anhysbys",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Gwirio gyda'ch darparwr hunaniaeth",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Ni chafodd eich newid ei gadw — nid oedd modd cyrraedd y gweinydd. Gwiriwch eich cysylltiad a rhowch gynnig arall arni.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Heb ei anfon eto — mae'n ymddangos eich bod all-lein. Caiff ei anfon pan ddaw'r cysylltiad yn ôl; cadwch y tab hwn ar agor.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Dewis y cofnod hwn",
  "data.selectAllRows": "Dewis pob cofnod ar y dudalen hon",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Enw'r tabl",
  "schema.fieldKindLabel": "Math o faes",
  "schema.connectorKindLabel": "Math o gysylltydd",
  "schema.mapToFieldLabel": "Y maes y mae'r allwedd hon yn cyfateb iddo",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Enw'r gweithle",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Rôl yr aelod hwn",
  "members.roleForInviteLabel": "Rôl y person rydych yn ei wahodd",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Yn cael ei gadw ar y ddyfais hon",
  "capture.notRecordsYet":
    "Cofnodwyd heb gysylltiad. Nid ydynt yn gofnodion nes bod y gweinydd yn eu derbyn.",
  "capture.waiting": "{count} yn aros i gael eu hanfon.",
  "capture.refused": "Ni dderbyniwyd {count}",
  "capture.retry": "Rhowch gynnig arall arni",
  "capture.discard": "Taflu",
  "capture.taken": "Yn cael ei gadw ar y ddyfais hon — caiff ei anfon pan fyddwch chi ar-lein eto.",
  "capture.unavailable": "Ni all y porwr hwn gadw dim all-lein, felly mae angen cysylltiad i gadw.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Lle rydych chi",
  "app.tablesNav": "Mathau data yn y rhaglen hon",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Gweithredoedd",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Mae hyn yn newid i ble mae eich mewngofnodi a'ch ailosod cyfrinair yn mynd, felly rydym yn gofyn eto yn gyntaf. Mae eich ateb yn dal am {minutes} munud.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Allwn ni ddim dod o hyd i'r dudalen honno",
  "notFound.body":
    "Efallai fod y cyfeiriad wedi'i gamdeipio, fod y dudalen wedi'i hailenwi neu ei dileu, neu nad oes gennych fynediad iddi.",
  "notFound.home": "Mynd i'm mannau gwaith",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Golygu'r ap",
  "build.done": "Gorffen golygu",
  "build.banner":
    "Rydych chi'n golygu'r ap hwn. Dydy'r bobl sy'n ei ddefnyddio ddim yn gweld y rheolyddion hyn.",
  "app.nothingYet": "Does dim wedi'i osod yma eto.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Disgrifiad — yn ymddangos o dan enw'r maes",
  "schema.fieldUnit": "Uned (kg, €, h)",
  "schema.fieldHelp": "Cymorth — arweiniad hirach, yn ymddangos o dan y mewnbwn",
  "schema.fieldDefault": "Gwerth rhagosodedig ar gyfer cofnodion newydd",
  "schema.moveEarlier": "Yn gynt",
  "schema.moveLater": "Yn hwyrach",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Caiff newidiadau eu cadw wrth i chi eu gwneud.",
  "autosave.pending": "Yn cadw mewn eiliad…",
  "autosave.saving": "Yn cadw…",
  "autosave.saved": "Mae pob newid wedi'i gadw.",
  "autosave.failed": "Heb ei gadw eto.",
  "autosave.done": "Gorffen",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Dangosiad",
  "data.moreActions": "Rhagor o gamau ar gyfer y cofnod hwn",
  "data.confirmDeleteRecord": "Dileu'r cofnod hwn?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Lled ar y ffurflen",
  "schema.widthHalf": "Hanner y rhes",
  "schema.widthFull": "Y rhes gyfan",
  "schema.widthThird": "Traean y rhes",
  "schema.fieldSection": "Dechrau adran newydd yma, o'r enw",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Dechrau tab newydd yma, o'r enw",
  "schema.hideLabel": "Cuddio'r enw ar y ffurflen",
  "form.tabHasError": "Mae rhywbeth ar y tab hwn angen sylw",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Gwerth sefydlog",
  "schema.defaultNone": "Dim gwerth rhagosodedig",
  "schema.defaultToday": "Y diwrnod y caiff y cofnod ei greu",
  "schema.defaultYesterday": "Y diwrnod cynt",
  "schema.defaultTomorrow": "Y diwrnod wedyn",
  "schema.defaultNow": "Yr eiliad y caiff y cofnod ei greu",
  "schema.defaultCurrentUser": "Pwy bynnag sy'n creu'r cofnod",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Hanner awr, yn dechrau pan gaiff y cofnod ei greu",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Cylchfa amser",
  "wsSettings.zoneUnset": "Heb ei gosod (darllenir fel UTC)",
  "wsSettings.defaultZoneHint":
    "Calendr pwy yw “heddiw” pan nad oes neb wrth sgrin: llif gwaith, bachyn gwe, rheol wedi'i chadw. Mae pawb yn dal i weld dyddiadau ac amseroedd yn eu cylchfa eu hunain.",
  "wsSettings.useMyZone": "Defnyddio f'un i ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Parthau personol",
  "domains.intro":
    "Agorwch hwn o'ch cyfeiriad eich hun. Ychwanegwch barth, profwch mai chi sy'n berchen arno (cofnod DNS TXT, neu ffeil ar y wefan), yna pwyntiwch ef at y platfform hwn.",
  "domains.failed": "Methodd y dilysu",
  "domains.wholeWorkspace": "Y gweithle cyfan",
  "domains.appGone": "ap nad yw'n bodoli mwyach",
  "domains.opens": "Yn agor",
  "domains.verified": "wedi'i ddilysu",
  "domains.failing": "gwiriad yn methu",
  "domains.failingUntil": "gwiriad yn methu, yn dod i ben ymhen {days} diwrnod",
  "domains.expired": "wedi dod i ben",
  "domains.pending": "yn aros",
  "domains.recheck": "Ailwirio",
  "domains.verify": "Dilysu",
  "domains.remove": "Tynnu",
  "domains.dnsRecord": "Cofnod DNS TXT",
  "domains.orHttp": "neu gweinwch y gwerth hwnnw fel testun plaen yn",
  "domains.lastCheck": "Gwiriad diwethaf: {error}",
  "domains.name": "Enw parth",
  "domains.add": "Ychwanegu parth",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Yn rhedeg ar amser {zone}",
  "schedule.zoneUnset":
    "Yn rhedeg ar amser UTC: does dim cylchfa amser wedi'i gosod ar gyfer y man gwaith hwn",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Gadewch y cofnod hwn yn ei le. Caiff y parth ei wirio eto bob dydd, a dyma'r prawf sy'n dal i weithio unwaith y bydd yn pwyntio yma.",
  "domains.httpUntil": "Dim ond nes bydd y parth yn pwyntio yma y mae'r ffeil yn gweithio.",
  "domains.pointHere": "Pwyntiwch ef yma:",
  "domains.pointApex":
    "Ar gyfer parth heb is-barth (example.com), lle na chaniateir CNAME, defnyddiwch gofnod ALIAS neu ANAME at {target}, neu gofnod A at ei gyfeiriad.",
  "domains.verifiedKeep": "Cadwch y cofnod TXT, a gaiff ei wirio bob dydd:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "yn fyw",
  "domains.notReaching": "ddim yn pwyntio yma eto",
  "domains.reachHint":
    "Chi biau’r enw hwn, ond nid yw’r wefan hon yn ateb arno eto. Ychwanegwch y cofnod isod, yna gwiriwch eto. Gall cofnod newydd gymryd amser i gael ei weld ym mhobman.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Mae eich cyfrif yn cael ei reoli ar {platform}",
  "confined.body":
    "Cyfeiriad un gweithle yw {domain}. Mae mewngofnodi yma yn agor y gweithle hwnnw a dim byd arall. Mae eich cyfrinair, dilysu dau gam, hysbysiadau a gweithleoedd eraill ar {platform}.",
  "confined.open": "Agor fy nghyfrif ar {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Mewngofnodi drwy {platform}",
  "handover.doorHint":
    "Ar gyfer allwedd mynediad neu ddull mewngofnodi eich sefydliad, neu os ydych eisoes wedi mewngofnodi yno.",
  "handover.failed": "Nid oedd modd cwblhau'r mewngofnodi hwnnw. Rhowch gynnig arall arni.",
  "handover.signInFor": "Mewngofnodwch i barhau i {domain}",
  "handover.askTitle": "Mewngofnodi i {domain}?",
  "handover.askBody":
    "Mae {domain} yn cael ei redeg gan un o'n cwsmeriaid. Os byddwch yn parhau, bydd yn eich adnabod fel {email}.",
  "handover.continue": "Parhau fel {email}",
  "handover.cancel": "Peidio â mewngofnodi yno",
  "handover.working": "Wrthi'n eich mewngofnodi i {domain}…",
  "handover.unknownDomain":
    "Nid yw {domain} yn safle rydym yn ei gynnal, felly nid oes dim i fewngofnodi iddo.",
  "handover.incomplete":
    "Mae'r ddolen hon yn anghyflawn. Ewch yn ôl i'r safle y daethoch ohono a dewiswch fewngofnodi eto.",
  "handover.error":
    "Nid oedd modd eich mewngofnodi i {domain}. Ewch yn ôl ato a rhowch gynnig arall arni.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Rydych yn mewngofnodi, neu'n creu cyfrif, ar {platform} ac yn dod yn syth yn ôl yma.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Mae cyfrinair newydd yn cael ei osod ar {platform}, nid yma.",
  "auth.resetElsewhereLink": "Parhau ar {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Cyn hyn, mae angen i ni wirio mai chi sydd yno o hyd. Gwneir hynny ar {platform}, a byddwch yn dod yn syth yn ôl yma.",
  "stepUp.elsewhereContinue": "Parhau ar {platform}",
  "handover.proofTitle": "Cadarnhewch mai chi sydd yno, ar gyfer {domain}",
  "handover.proofBody":
    "Gofynnodd {domain} i ni wirio mai chi sydd yno o hyd cyn rhywbeth y mae ar fin ei drosglwyddo. Ar ôl i chi gadarnhau, byddwch yn mynd yn syth yn ôl yno.",
  "handover.proofButton": "Cadarnhau mai chi sydd yno",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Dim mynediad i {app}",
  "portal.noAccessBody":
    "Rydych wedi mewngofnodi fel {email}. Nid yw'r cyfrif hwnnw wedi cael mynediad yma.",
  "portal.noAccessHint":
    "Os cawsoch fynediad o dan gyfeiriad arall, allgofnodwch a mewngofnodwch gyda hwnnw.",
  "portal.useAnotherAccount": "Allgofnodi a defnyddio cyfrif arall",

  // B138 — a portal that could not be read
  "portal.loadFailed":
    "Nid oedd modd llwytho'r dudalen hon. Gwiriwch eich cysylltiad a rhowch gynnig arall arni.",
  "portal.retry": "Rhoi cynnig arall arni",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "drwy {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Mae'r gwahoddiad hwn ar gyfer {email}. Mewngofnodwch gyda'r cyfeiriad hwnnw i fynd i mewn.",
  "portal.noAccessUnconfirmed":
    "Nid yw'r cyfeiriad hwn wedi'i gadarnhau eto. Os cawsoch wahoddiad yma, cadarnhewch ef yn gyntaf: mae mewngofnodi gyda dolen a anfonir ato drwy e-bost yn gwneud hynny.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Gwahodd pobl",
  "portalInvite.noPortal":
    "I wahodd pobl, dangoswch dabl yn y porth yn gyntaf: yng ngosodiadau'r tabl, ticiwch ‘gweladwy yn y porth’.",
  "portalInvite.addressesLabel": "Cyfeiriadau e-bost i'w gwahodd",
  "portalInvite.addressesPlaceholder":
    "Cyfeiriadau e-bost — un i bob llinell neu wedi'u gwahanu â chomas, hyd at {max} ar y tro",
  "portalInvite.orgLabel": "Sefydliad ar gyfer y bobl a wahoddir",
  "portalInvite.noOrg": "dim sefydliad",
  "portalInvite.roleLabel": "Rôl yn y sefydliad",
  "portalInvite.roleAdmin": "gweinyddwr y sefydliad",
  "portalInvite.resultMailed":
    "Wedi'u gwahodd: {count}. Mae cyfeiriad y porth yn cael ei e-bostio at bob un.",
  "portalInvite.resultNotMailed": "Wedi'u gwahodd: {count}. Ni anfonwyd e-bost.",
  "portalInvite.resultAlready": "Wedi'u gwahodd eisoes: {list}.",
  "portalInvite.resultHasAccess": "Â mynediad eisoes: {list}.",
  "portalInvite.resultInvalid": "Nid cyfeiriad e-bost: {list}.",
  "portalInvite.addressMail": "Mae'r bobl a wahoddir yn mewngofnodi yn:",
  "portalInvite.addressNoMail":
    "Nid yw'r gweinydd hwn yn anfon e-bost. Dywedwch wrth y bobl rydych yn eu gwahodd am fewngofnodi, gyda'r cyfeiriad a wahoddwyd gennych, yn:",
  "portalInvite.copied": "Wedi'i gopïo ✓",
  "portalInvite.pendingTitle": "Wedi'u gwahodd, heb fewngofnodi eto ({count})",
  "portalInvite.emailedOn": "e-bost wedi'i anfon {date}",
  "portalInvite.notEmailed": "dim e-bost wedi'i anfon",
  "portalInvite.send": "Anfon e-bost",
  "portalInvite.sendAgain": "Anfon eto",
  "portalInvite.revokeConfirm": "Tynnu'r gwahoddiad ar gyfer {email} yn ôl?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Diweddarwyd ddiwethaf {date}",
  "stamp.title": "Gosodwyd {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "awtomatiaeth “{name}”",
  "history.byDeletedAutomation": "awtomatiaeth a ddilëwyd",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "cysylltydd “{name}”",
  "history.byDeletedConnector": "cysylltydd a ddilëwyd",
  "history.byWebhook": "bachyn gwe sy'n dod i mewn",
  "history.byForm": "dolen greu gyhoeddus",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Rydych chi'n rhoi cynnig ar Simitless heb gyfrif. Caiff popeth a wnewch chi yma ei gadw cyn gynted ag y byddwch chi'n creu un.",
  "guest.keep": "Cadw fy ngwaith",
  "guest.signOutConfirm":
    "Dydych chi ddim wedi creu cyfrif eto. Os allgofnodwch chi, fyddwch chi ddim yn gallu dod yn ôl i'r gweithle hwn. Allgofnodi beth bynnag?",

  // B168: a record's timeline
  "timeline.title": "Llinell amser",
  "timeline.all": "Popeth",
  "timeline.changes": "Newidiadau",
  "timeline.comments": "Sylwadau",
  "timeline.emails": "E-byst",
  "timeline.related": "Cofnodion cysylltiedig",
  "timeline.created": "Crëwyd y cofnod",
  "timeline.changed": "Newidiwyd y cofnod",
  "timeline.restored": "Adferwyd fersiwn gynharach",
  "timeline.emptied": "gwagiwyd",
  "timeline.emailTo": "E-bost at {address}",
  "timeline.emailHidden":
    "E-bost am y cofnod hwn. Ni ddangosir ei destun, gan y gallai ddyfynnu maes sydd wedi'i guddio rhagoch.",
  "timeline.emailFailed": "Heb ei anfon",
  "timeline.emailLogged": "Heb ei anfon: nid oes gweinydd e-bost wedi'i osod",
  "timeline.earlier": "Dangos rhai cynharach",
  "timeline.empty": "Dim byd yma eto.",
  "schema.timelineDate": "Dyddiad ar linell amser cofnodion eraill",
  "schema.timelineAdded": "pan ychwanegwyd y cofnod",
  "schema.timelineNever": "peidiwch â'u dangos yno",
  "schema.timelineHint":
    "Mae cofnod o'r tabl hwn yn ymddangos ar linell amser pob cofnod y mae'n cysylltu ag ef neu'n eistedd oddi tano.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Cadw'r ddwy ochr yn gyson",
  "twoWay.intro":
    "Mae newidiadau yma yn cael eu hysgrifennu i'r gwasanaeth, a newidiadau yno yn dod i mewn. Mae cofnod sy'n cael ei ddileu ar un ochr yn aros ar y llall.",
  "twoWay.field": "Maes",
  "twoWay.column": "Colofn yn y gwasanaeth",
  "twoWay.direction": "Pa gyfeiriad",
  "twoWay.off": "Heb ei gysoni",
  "twoWay.both": "Y ddwy ffordd",
  "twoWay.in": "Dod i mewn yn unig",
  "twoWay.out": "Anfon yn unig",
  "twoWay.match": "Yr un yw'r cofnodion pan fo hwn yr un fath",
  "twoWay.prefer": "Pan fo'r ddwy ochr wedi newid yr un maes",
  "twoWay.preferThere": "Cadw gwerth y gwasanaeth",
  "twoWay.preferHere": "Cadw'r gwerth yma",
  "twoWay.save": "Cadw",
  "twoWay.preview": "Gweld beth fyddai cysoni'n ei wneud",
  "twoWay.stop": "Dod â chofnodion i mewn yn unig",
  "twoWay.wouldDo": "Does dim wedi'i ysgrifennu eto. Byddai cysoni'n gwneud hyn:",
  "twoWay.nothing": "Mae'r ddwy ochr eisoes yn cytuno",
  "twoWay.inserted": "Ychwanegwyd yma: {count}",
  "twoWay.updated": "Newidiwyd yma: {count}",
  "twoWay.sentNew": "Ychwanegwyd at y gwasanaeth: {count}",
  "twoWay.sentChanged": "Newidiwyd yn y gwasanaeth: {count}",
  "twoWay.conflicts": "Meysydd a newidiwyd ar y ddwy ochr: {count}",
  "twoWay.gone": "Dilëwyd ar un ochr, cadwyd ar y llall: {count}",
  "twoWay.unclear":
    "Gadawyd allan, gan fod yr hyn sy'n eu paru yn wag neu'n cael ei rannu: {count}",
  "twoWay.waiting": "Ar ôl tan y cysoni nesaf: {count}",
  "twoWay.failed": "Gwrthodwyd: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Manylion",
  "recordPage.numbers": "Prif ffigurau",
  "recordPage.timeline": "Llinell amser",
  "recordPage.comments": "Sylwadau",
  "recordPage.history": "Hanes",
  "recordPage.links": "Cyfeirir ato gan",
  "recordPage.none": "Dim byd yma eto.",
  "recordPage.add": "Ychwanegu un",
  "recordPage.all": "Dangos pob un ({count})",
  "recordPage.fewer": "Dangos llai",
  "recordPage.arrange": "Trefnu’r dudalen",
  "recordPage.columns": "Colofnau",
  "recordPage.column": "Colofn {number}",
  "recordPage.top": "Ar draws y brig",
  "recordPage.narrow": "Cul",
  "recordPage.wide": "Llydan",
  "recordPage.addBlock": "Ychwanegu bloc…",
  "recordPage.blockTitle": "Teitl y bloc",
  "recordPage.place": "Ble mae {name} yn mynd",
  "recordPage.up": "Symud {name} i fyny",
  "recordPage.down": "Symud {name} i lawr",
  "recordPage.remove": "Tynnu {name}",
  "recordPage.folded": "Yn cychwyn ar gau",
  "recordPage.chooseFields": "Meysydd",
  "recordPage.restHint":
    "Peidiwch â thicio dim i ddangos pob maes nad yw bloc arall yn ei ddangos.",
  "recordPage.firstHint": "Peidiwch â thicio dim i ddangos y pedwar cyntaf.",
  "recordPage.order": "Trefn {name}",
  "recordPage.newest": "Trefn arferol",
  "recordPage.save": "Cadw’r dudalen",
  "recordPage.cancel": "Canslo",
  "recordPage.standard": "Yn ôl i’r dudalen safonol",
  "data.compact": "Rhesi cryno",

  // B179 — issued records
  "issue.button": "Cyhoeddi",
  "issue.confirm": "Ei gyhoeddi",
  "issue.draft": "Drafft. Mae’n cael ei rif pan gaiff ei gyhoeddi.",
  "issue.warning":
    "Mae’n cael y rhif nesaf ac ni ellir ei newid na’i ddileu wedyn. Caiff camgymeriad ei gywiro â chofnod arall, fel nodyn credyd.",
  "issue.done": "Cyhoeddwyd fel {number}. Ni all ei gynnwys newid mwyach.",
  "issue.rule": "Cofnodion a gyhoeddwyd",
  "issue.ruleHelp": "Cymorth am gofnodion a gyhoeddwyd",
  "issue.ruleProse":
    "Ar gyfer anfonebau, nodiadau credyd ac unrhyw beth sy’n cael ei rifo ac yna’n aros fel y mae. Mae cofnod a gyhoeddwyd yn cael y rhif nesaf heb fwlch. Wedyn dim ond y meysydd a diciwyd yma all newid, ac ni ellir ei ddileu. Mae ei fformiwlâu’n cadw eu gwerth.",
  "issue.numberIn": "Rhif yn",
  "issue.never": "ni chyhoeddir cofnodion",
  "issue.dateIn": "dyddiad yn",
  "issue.prefix": "yn dechrau gyda",
  "issue.digits": "digid",
  "issue.first": "rhif cyntaf",
  "issue.open": "Gallant newid wedyn o hyd",
  "recordPage.copies": "Copïir i un newydd",

  "issue.unnumbered": "Drafft",
  // B180 — themes
  "theme.title": "Thema",
  "theme.hint": "Sut olwg sydd ar yr ap hwn, ble bynnag y gwelir ef.",
  "theme.choose": "Dewis thema",
  "theme.close": "Cau",
  "theme.build": "Ei newid at eich dant",
  "theme.buildClose": "Cuddio'r dewisiadau",
  "theme.remove": "Dim thema",
  "theme.onlyYou": "Dim ond chi sy'n gweld hyn nes i chi ei gadw.",
  "theme.save": "Cadw'r thema",
  "theme.cancel": "Canslo",
  "theme.inLight": "Yn y modd golau",
  "theme.inDark": "Yn y modd tywyll",
  "theme.colours": "Lliwiau",
  "theme.main": "Prif liw",
  "theme.accent": "Ail liw",
  "theme.page": "Cefndir y dudalen",
  "theme.panel": "Paneli",
  "theme.text": "Testun",
  "theme.readable":
    "Caiff testun a dolenni eu tywyllu lle na ellid eu darllen. Caiff y modd tywyll ei gyfrifo o'r lliwiau hyn.",
  "theme.lightened": "Rhaid i gefndir fod yn olau, felly goleuwyd hwn.",
  "theme.borders": "Borderi",
  "theme.border": "Llinellau",
  "theme.border.none": "Dim",
  "theme.border.light": "Ysgafn",
  "theme.border.strong": "Cryf",
  "theme.borderWidth": "Trwch",
  "theme.borderWidth.thin": "Tenau",
  "theme.borderWidth.thick": "Trwchus",
  "theme.ownBorderColor": "Lliw eu hunain",
  "theme.borderColor": "Lliw'r border",
  "theme.shapes": "Siapiau",
  "theme.corners": "Corneli",
  "theme.corners.square": "Sgwâr",
  "theme.corners.slight": "Ychydig yn grwn",
  "theme.corners.normal": "Arferol",
  "theme.corners.round": "Crwn iawn",
  "theme.depth": "Dyfnder",
  "theme.depth.flat": "Gwastad",
  "theme.depth.soft": "Cysgodion ysgafn",
  "theme.depth.deep": "Cysgodion dwfn",
  "theme.spacing": "Bylchau",
  "theme.spacing.compact": "Cryno",
  "theme.spacing.normal": "Arferol",
  "theme.spacing.roomy": "Helaeth",
  "theme.letters": "Llythrennau",
  "theme.fontText": "Ffont y testun",
  "theme.fontTitle": "Ffont y teitlau",
  "theme.font.system": "Un y darllenydd",
  "theme.font.serif": "Seriff",
  "theme.font.mono": "Teipiadur",
  "theme.size": "Maint",
  "theme.size.small": "Bach",
  "theme.size.normal": "Arferol",
  "theme.size.large": "Mawr",
  "theme.sampleTitle": "Cwsmeriaid",
  "theme.sampleText": "Ymweliad ddydd Mawrth",
  "theme.sampleNote": "Newidiwyd heddiw",
  "theme.sampleButton": "Ychwanegu",
  "theme.sampleTag": "Newydd",
};
