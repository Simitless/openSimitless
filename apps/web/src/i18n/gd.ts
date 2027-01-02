import type { TranslationKey } from "./en";

/**
 * Scottish Gaelic UI strings. Machine-authored first pass — please have a
 * native speaker review before promoting the locale in marketing material.
 */
export const gd: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Clàraich a-mach",
  "shell.loading": "'Ga luchdadh…",
  "shell.notifications": "Brathan",
  "shell.markAllRead": "Comharraich na h-uile mar a chaidh a leughadh",
  "shell.noNotifications": "Chan eil brath ann.",

  "auth.signInTitle": "Clàraich a-steach dhan chunntas agad",
  "auth.signUpTitle": "Cruthaich an cunntas agad",
  "auth.forgotTitle": "Ath-shuidhich am facal-faire agad",
  "auth.name": "Ainm",
  "auth.email": "Post-d",
  "auth.password": "Facal-faire (8 caractaran air a' char as lugha)",
  "auth.signIn": "Clàraich a-steach",
  "auth.signUp": "Cruthaich cunntas",
  "auth.sendResetLink": "Cuir ceangal ath-shuidheachaidh",
  "auth.resetSent": "Ma tha cunntas aig an t-seòladh sin, tha ceangal air an t-slighe.",
  "auth.toSignUp": "Gun chunntas fhathast? Cruthaich fear",
  "auth.toSignIn": "A bheil cunntas agad mu thràth? Clàraich a-steach",
  "auth.forgotLink": "Na dhìochuimhnich thu am facal-faire agad?",
  "auth.newPasswordTitle": "Tagh facal-faire ùr",
  "auth.newPassword": "Facal-faire ùr (8 caractaran air a' char as lugha)",
  "auth.setNewPassword": "Sàbhail am facal-faire ùr",
  "auth.resetDone": "Chaidh am facal-faire agad ùrachadh. 'S urrainn dhut clàradh a-steach a-nis.",
  "auth.goToSignIn": "Dhan chlàradh a-steach",
  "auth.invalidResetLink": "Tha an ceangal seo mì-dhligheach no neo-choileanta.",

  "workspaces.title": "Na h-àitichean-obrach agad",
  "workspaces.newPlaceholder": "Ainm an àite-obrach ùir",
  "workspaces.create": "Cruthaich",
  "workspaces.welcomeTitle": "Fàilte gu Simitless!",
  "workspaces.welcomeBody":
    "Tha àite-obrach a' cumail nan aplacaidean agad, an dàta aca agus na daoine leis an co-roinn thu iad. Cruthaich a' chiad àite-obrach agad — 's urrainn dhut ainm ùr a thoirt air uair sam bith.",

  "workspace.apps": "aplacaidean",
  "workspace.settings": "Roghainnean",
  "workspace.noApps": "Chan eil aplacaid ann fhathast — cruthaich tè gu h-ìosal.",
  "workspace.searchApps": "Lorg aplacaidean…",
  "workspace.allLabels": "Na h-uile",
  "workspace.noAppsMatch": "Chan eil aplacaid a' freagairt.",
  "workspace.newAppPlaceholder": "Ainm na h-aplacaid ùir",
  "workspace.create": "Cruthaich",

  "members.title": "Buill",
  "members.you": "(thusa)",
  "members.online": "air loidhne",
  "members.offline": "far loidhne",
  "members.leave": "Fàg",
  "members.remove": "Thoir air falbh",
  "members.leaveConfirm": "An àite-obrach seo fhàgail?",
  "members.removeConfirm": "{name} a thoirt air falbh on àite-obrach?",
  "members.pending": "Cuiridhean rin dèiligeadh",
  "members.revoke": "Cùl-ghairm",
  "members.invite": "Thoir cuireadh",
  "members.role.viewer": "neach-coimhid",
  "members.role.member": "ball",
  "members.role.admin": "rianaire",
  "members.role.owner": "sealbhadair",

  "wsSettings.title": "Roghainnean an àite-obrach",
  "wsSettings.general": "Coitcheann",
  "wsSettings.rename": "Thoir ainm ùr air",
  "wsSettings.saved": "Air a shàbhaladh.",
  "wsSettings.profile": "Pròifil",
  "wsSettings.postalAddress": "Prìomh sheòladh puist",
  "wsSettings.website": "Seòladh na làraich-lìn",
  "wsSettings.supportContact": "Neach-taic",
  "wsSettings.defaultLanguage": "Cànan bunaiteach",
  "wsSettings.saveProfile": "Sàbhail a' phròifil",
  "wsSettings.yourRole": "An dreuchd agad:",
  "wsSettings.danger": "Raon cunnairt",
  "wsSettings.dangerBody":
    "Ma sguabas tu às àite-obrach, thèid na h-aplacaidean, na clàran agus an eachdraidh air fad a thoirt air falbh gu buan.",
  "wsSettings.delete": "Sguab às an àite-obrach seo",
  "wsSettings.deleteConfirm":
    "A bheil thu cinnteach gun sguab thu às “{name}” agus an dàta AIR FAD? Cha ghabh seo a neo-dhèanamh.",
  "wsSettings.notFound": "Cha deach an t-àite-obrach a lorg.",

  "account.title": "Roghainnean a' chunntais",
  "account.profile": "Pròifil",
  "account.saveName": "Sàbhail an t-ainm",
  "account.nameSaved": "Ainm air ùrachadh.",
  "account.email": "Post-d",
  "account.verified": "air a dhearbhadh",
  "account.notVerified": "gun dearbhadh",
  "account.resendVerification": "Cuir am post-d dearbhaidh a-rithist",
  "account.verificationSent": "Post-d dearbhaidh air a chur.",
  "account.changePassword": "Atharraich am facal-faire",
  "account.currentPassword": "Am facal-faire làithreach",
  "account.passwordChanged":
    "Facal-faire air atharrachadh. Chaidh na seiseanan eile a chlàradh a-mach.",

  "breadcrumbs.appMenu": "Clàr-taice na h-aplacaid",
  "app.dashboards": "Deas-bhùird",
  "app.workflows": "Fèin-obrachaidhean",
  "app.newTablePlaceholder": "Ainm an t-seòrsa dàta ùir",
  "app.addTable": "Cuir seòrsa dàta ris",
  "app.noTables":
    "Chan eil seòrsa dàta ann fhathast — cuir fear ris gus an dàta agad a mhìneachadh.",
  "app.schema": "Sgeama",
  "app.import": "Ion-phortaich",
  "app.export": "Às-phortaich CSV",

  // M60 P1: notebook pages
  "app.pages": "Duilleagan",
  "app.newPage": "Duilleag ùr",
  "app.noPages": "Chan eil duilleag ann fhathast.",
  "page.title": "Tiotal",
  "page.untitled": "Gun tiotal",
  "page.body": "Susbaint",
  "page.addSubpage": "+ Cuir fo-dhuilleag ris",
  "page.subpages": "Fo-dhuilleagan",
  "page.delete": "Sguab às an duilleag",
  "page.deleteConfirm":
    "A bheil thu airson an duilleag seo 's na fo-dhuilleagan aice a sguabadh às?",
  "page.back": "Air ais dhan aplacaid",

  "entry.edit": "Deasaich",
  "entry.cancelEdit": "Sguir dhen deasachadh",
  "entry.delete": "Sguab às",
  "entry.save": "Sàbhail",
  "entry.cancel": "Sguir dheth",
  "entry.history": "Eachdraidh",
  "entry.noHistory": "Chan eil atharrachadh clàraichte ann.",
  "entry.restore": "Aisig an tionndadh seo",
  "entry.referencedBy": "Iomraidhean air",
  "entry.noFields": "Chan eil raon ann.",
  "entry.notFound": "Cha deach an clàr a lorg.",
  "entry.lockWarning":
    "Tha cuideigin eile a' deasachadh a' chlàir seo an-dràsta — dh'fhaodadh sàbhaladh na dh'atharraich iadsan a thar-sgrìobhadh.",
  "entry.duplicate": "Dèan lethbhreac",
  "entry.close": "Dùin",
  "entry.fullScreen": "Làn-sgrìn",

  "tour.title": "Cuairt luath",
  "tour.step1":
    "Tha clàran is raointean a' fuireach ann am panail an Sgeama — dealbhaich an dàta agad an-siud.",
  "tour.step2":
    "Nochdaidh clàran sa mheadhan: cuir ris, lorg, criathraich is atharraich an sealladh.",
  "tour.step3":
    "Tha deas-bhùird a' sealltainn an dàta agad; tha fèin-obrachaidhean 'ga chur gu obair.",
  "tour.step4":
    "Thoir cuireadh do cho-obraichean o dhuilleag an àite-obrach — tha dreuchdan a' riaghladh nan ceadan.",
  "tour.done": "Tha mi agaibh",

  "theme.toggle": "Ùrlar",
  "theme.light": "Soilleir",
  "theme.dark": "Dorcha",
  "theme.system": "Siostam",
  "lang.label": "Cànan",
  "lang.suggest": "Lean air adhart ann an {language}?",
  "lang.switch": "Atharraich",
  "lang.keep": "Chan eil, tapadh leat",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Feuch e — gun chunntas idir",
  "auth.acceptTermsPrefix": "Tha mi a' gabhail ri",
  "auth.termsOfService": "Teirmichean na Seirbheise",
  "auth.andThe": "agus",
  "auth.privacyPolicy": "Poileasaidh Prìobhaideachd",
  "account.claimTitle": "Gabh an cunntas agad",
  "account.claimBody":
    "Tha thu a' cleachdadh cunntas aoigh. Cuir post-d is facal-faire ris gus an dàta agad a ghlèidheadh 's clàradh a-steach o àite sam bith.",
  "account.claim": "Cruthaich an cunntas agam",

  // AI assistant (M35)
  "ai.buildTitle": "Tog le AI",
  "ai.promptPlaceholder": "Mìnich an aplacaid a tha a dhìth ort — clàran, raointean, dàimhean…",
  "ai.generate": "Gin",
  "ai.generating": "A' smaoineachadh…",
  "ai.previewTitle": "Aplacaid a mholar",
  "ai.previewHint": "cha deach dad a chruthachadh fhathast — thoir sùil air an sgeama an toiseach",
  "ai.create": "Cruthaich an aplacaid seo",
  "ai.discard": "Tilg air falbh",
  "ai.notConfigured": "Cha deach AI a rèiteachadh airson an àite-obrach seo.",
  "ai.configureLink": "Rèitich solaraiche ann an roghainnean an àite-obrach.",
  "ai.askTitle": "Faighnich dhen AI",
  "ai.askPlaceholder": "Cuir ceist mu chlàran a' chlàir seo…",
  "ai.askButton": "Faighnich",
  "ai.askRecords": "Stèidhichte air na {count} clàran as ùire.",
  "ai.tierFree": "Air a fhreagairt leis a' mhodail an-asgaidh.",
  "ai.tierDegraded":
    "Chaidh cuota IF an latha a chleachdadh — thàinig am freagairt seo on mhodail an-asgaidh.",
  "ai.fields": "raointean",
  "ai.settingsTitle": "Solaraiche AI",
  "ai.provider": "Solaraiche",
  "ai.model": "Modail",
  "ai.baseUrl": "URL a' phuing-dheiridh",
  "ai.apiKey": "Iuchair API (falamh: cumar an tè a chaidh a shàbhaladh)",
  "ai.save": "Sàbhail",
  "ai.clear": "Thoir air falbh an rèiteachadh",
  "ai.configured": "Air a rèiteachadh: {provider} — {model}",
  "ai.fromPlatform":
    "Tha AI ga sholarachadh leis an ùrlar seo ({model}) — chan eil dad ri shuidheachadh. Cuir d' iuchair fhèin ris gu h-ìosal gus do sholaraiche 's do bhileadh fhèin a chleachdadh.",

  // Builder AI (M36)
  "ai.suggestFields": "Mol raointean",
  "ai.suggestNone": "Chan eil moladh ùr ann.",
  "ai.add": "Cuir ris",
  "ai.formulaTitle": "Foirmle o mhìneachadh",
  "ai.formulaPlaceholder": "m.e. prìs le VAT 20%, air a chruinneachadh gu 2 ionad",
  "ai.formulaFieldName": "Ainm an raoin ùir",
  "ai.addCalculation": "Cuir raon àireamhachaidh ris",
  "ai.suggestMapping": "Mol co-fhreagairt",
  "ai.draftTitle": "Dreachd sruth-obrach le AI",
  "ai.draftPlaceholder": "m.e. nuair a thèid clàr a chruthachadh, cuir gu mo webhook e",
  "ai.draftButton": "Dreachd",
  "ai.draftCreated":
    "Chaidh an dreachd a chruthachadh à comas — thoir sùil air, an uairsin cuir an comas e.",

  // Global search (M42)
  "search.title": "Lorg",
  "search.placeholder": "Lorg aplacaidean, clàran is clàraidhean…",
  "search.noResults": "Gun toradh.",
  "search.hint": "Sgrìobh 2 charactar air a' char as lugha.",

  // UX shell (M43)
  "app.tables": "Seòrsaichean dàta",
  "app.appMenu": "Aplacaid",
  "app.documents": "Sgrìobhainnean",
  "app.email": "Post-d",
  "app.exportZip": "Às-phortaich (.zip)",
  "app.terms": "Cumhaichean",
  "app.dataLicence": "Ceadachas dàta",

  // App main views (M44)
  "app.home": "Dhachaigh",

  // SaaS consent (B33)
  "terms.updated": "Chaidh na teirmichean againn ùrachadh.",
  "terms.review": "Thoir sùil air na teirmichean",
  "terms.accept": "Gabh ris",

  // Research consent (M37 phase 0)
  "research.title": "Rannsachadh is leasachadh",
  "research.consent": "Cuidich le molaidhean nan aplacaidean a leasachadh",
  "research.consentHint":
    "Bidh e a' co-roinn cumadh na tha thu a' togail — ainmean sheòrsaichean is raointean, agus mar a tha iad ceangailte — chan e an dàta a tha annta idir.",
  "research.accountHint":
    "Buinidh seo do rumannan-obrach a chruthaicheas tu bho seo a-mach; cumaidh an fheadhainn a tha ann mar-thà an roghainn aca fhèin.",
  "research.unanswered": "Cha do fhreagair thu seo fhathast.",
  "research.workspaceConsent": "Cuir structar an rum-obrach seo ris",
  "research.withdrawHint":
    "Ma chuireas tu dheth e, sguiridh an cruinneachadh agus thèid na chuir an rum-obrach seo ris mu thràth a sguabadh às.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Ion-phortaich o v1",
  "importV1.working": "'Ga ion-phortachadh…",
  "importV1.done":
    "Chaidh {tables} clàr, {fields} raon agus {records} clàr-innteart ion-phortachadh.",
  "importV1.notCarried": "Na thàinig nach do thàinig:",

  // Guest hand-over link (B38)
  "claim.title": "Gabh an obair seo os làimh",
  "claim.explainer":
    "Thog neach-cuideachaidh seo dhut. Gluaisidh e dhan chunntas agad nuair a ghabhas tu e — cha tèid dad a cho-roinn air ais.",
  "claim.accept": "Cuir ris a' chunntas agam",
  "claim.signInFirst": "Clàraich a-steach no cruthaich cunntas gu h-ìosal gus a ghabhail.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Plugain",
  "plugins.hint":
    "Cuiridh plugain seallaidhean a bharrachd ris a chaidh a thogail le treas-phàrtaidhean. Ruithidh na duilleagan aca ann am brabhsair gach ball, ann am bogsa-gainmhich, agus chan fhaic iad ach na clàran a chì am ball mu thràth — na stàlaich ach tùsan sa bheil earbsa agad.",
  "plugins.empty": "Cha deach plugan sam bith a stàladh.",
  "plugins.install": "Stàlaich",
  "plugins.uninstall": "Dì-stàlaich",
  "plugins.fetchFailed": "Cha b' urrainn dhuinn am manifest fhaighinn: {error}",
  "plugins.viewMissing": "Tha an sealladh seo a' tighinn o phlugan nach eil stàlaichte tuilleadh.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Lean air adhart le {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "An seo an-dràsta: {names}",
  "presence.someone": "Cuideigin eile",

  // Force-released field claims (B47)
  "locks.revoked": "air a shaoradh le rianaire",
  "locks.revokedDraft":
    "Chaidh an t-atharrachadh gun sàbhaladh agad air {fields} a leigeil seachad: shaor rianaire an raon gus am b' urrainn do chuideigin eile a dheasachadh.",
  "locks.title": "Cò tha ag obair",
  "locks.hint":
    "Raointean a tha luchd-deasachaidh a' cumail an-dràsta. Ma shaoras tu fear, thèid an t-atharrachadh gun sàbhaladh aca a leigeil seachad — cleachd e nuair a tha foirm fhosgailte a' bacadh chàich.",
  "locks.none": "Chan eil duine a' cumail raon an-dràsta.",
  "locks.release": "Saor",
  "locks.expiresIn": "falbhaidh e an ceann {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "ann an {table}",
  "locks.onRecord": "air clàr ann an {table}",
  "locks.releaseConfirm":
    "A bheil thu airson {field} a shaoradh? Thèid atharrachadh sam bith gun sàbhaladh a rinn {name} air an raon sin a leigeil seachad.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "a' deasachadh chlàran",
  "plugins.catalogue": "Ri fhaighinn airson a stàladh",
  "plugins.choose": "Tagh",
  "plugins.installed": "Air a stàladh",
  "plugins.about": "Barrachd fiosrachaidh",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Solar o eòlaire (SCIM)",
  "scim.hint":
    "Leig leis an eòlaire agad buill an rùm-obrach seo a chur ris agus a thoirt air falbh gu fèin-obrachail. Ma thèid cuideigin a thoirt às an eòlaire, thig ballrachd an-seo gu crìch — chan e an cunntas aca, a dh'fhaodadh a bhith ann an rumannan-obrach eile.",
  "scim.endpoint": "Thoir an URL seo dhan eòlaire agad:",
  "scim.empty": "Chan eil ceangal eòlaire ann fhathast.",
  "scim.namePlaceholder": "Ainm a' cheangail (m.e. Entra, Okta)",
  "scim.create": "Cruthaich tòcan",
  "scim.tokenOnce":
    "Tòcan airson {name}. Seo an aon turas a thèid a shealltainn — dèan lethbhreac dheth dhan eòlaire agad a-nis.",
  "scim.provisionsAs": "a' cur dhaoine ris mar {role}",
  "scim.lastUsed": "air a chleachdadh mu dheireadh {when}",
  "scim.neverUsed": "cha deach a chleachdadh fhathast",
  "scim.revoke": "Cùl-ghairm",
  "scim.revokeConfirm":
    "A bheil thu airson {name} a chùl-ghairm? Chan urrainn dhan eòlaire agad buill a chur ris no a thoirt air falbh tuilleadh, agus fanaidh na buill làithreach.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Luchdaich an sealladh seo",
  "data.perspectiveSaveInto":
    "Ath-ainmich is sàbhail na criathragan, an t-seòrsachadh is an taisbeanadh làithreach dhan t-sealladh seo",
  "data.perspectiveDefault": "An sealladh bunaiteach",
  "data.perspectiveMakeDefault": "Dèan seo bunaiteach dhan a h-uile duine",
  "data.perspectiveSharedClickPrivate":
    "Air a cho-roinn leis an rùm-obrach — briog gus a dhèanamh prìobhaideach",
  "data.perspectiveShare": "Co-roinn leis a h-uile duine san rùm-obrach",
  "data.perspectivePublicLink":
    "Ceangal poblach leughaidh a-mhàin (duine sam bith aig a bheil an ceangal)",
  "data.perspectiveDelete": "Sguab às an sealladh",
  "data.perspectiveMenu": "Seallaidhean — seallaidhean air an sàbhaladh dhen dàta seo",
  "data.perspectiveLabel": "Sealladh",
  "data.perspectiveNamePrompt": "Thoir ainm dhan t-sealladh seo:",
  "data.displayAs": "Seall mar",
  "data.viewTable": "Clàr",
  "data.filterMenu": "Criathraich — cumhaichean AGUS/NO neadaichte",
  "data.filterClear": "Falamhaich a h-uile criathrag",
  "data.issuesTitle": "Clàran le luach nach gabh an raon aca ris tuilleadh",
  "data.issuesOnly": "Seall na clàran seo a-mhàin",
  "data.issuesStopOnly": "Sguir de bhith a' sealltainn nan clàran leis an duilgheadas seo a-mhàin",
  "data.fieldsSettings": "Raointean, roghainnean is còraichean inntrigidh",
  "data.statsPanels": "Panailean staitistigs",
  "data.importExport": "Ion-phortaich / às-phortaich dàta",
  "data.recalculate": "Ath-àireamhaich a h-uile raon àireamhaichte dhen t-seòrsa dàta seo",
  "data.sharedView": "Sealladh co-roinnte",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Briog gus a dheasachadh far a bheil e",
  "data.codePlaceholder": "Còd…",
  "data.findByCode": "Lorg clàr leis a' chòd aige",
  "data.columnOptions": "Roghainnean a' chuilbh",
  "data.systemColumn": "Colbh an t-siostaim",
  "data.pageFirst": "A' chiad duilleag",
  "data.pagePrevious": "An duilleag roimhe",
  "data.pageNext": "An ath dhuilleag",
  "data.pageLast": "An duilleag mu dheireadh",
  "data.pageNumber": "Àireamh na duilleige",
  "data.rowsPerPage": "Sreathan gach duilleag",
  "data.searchPlaceholder": "Lorg…",
  "data.groupBy": "Buidhnich sreathan a rèir raoin",
  "data.groupNone": "Gun bhuidhneachadh",
  "data.toggleColumns": "Seall / falaich colbhan",
  "data.sortBy": "Seòrsaich a rèir:",
  "data.sortToggleDirection": "Atharraich an comhair",
  "data.sortRemove": "Thoir air falbh",
  "data.sortAdd": "Cuir raon seòrsachaidh ris",
  "data.sortAddOption": "＋ cuir seòrsachadh ris…",
  "data.editRowInPlace": "Deasaich raointean na sreatha seo far a bheil iad, gun an clàr fhosgladh",
  "data.noFieldsYet": "Chan eil raointean aig a' chlàr seo fhathast.",
  "data.addFirstField": "Cuir a' chiad raon ris",
  "data.needsSchemaAccess":
    "Feumaidh cuideigin le inntrigeadh dhan sgeama fear a chur ris mus tèid dàta a-steach.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Na seallaidhean agad",
  "data.perspectivesNoneYet": "Chan eil gin fhathast — sàbhail an sealladh làithreach gu h-ìosal.",
  "data.perspectivesShared": "Air an co-roinn leis an rùm-obrach",
  "data.perspectiveSaveCurrent": "Sàbhail an sealladh làithreach mar shealladh…",
  "data.perspectiveDeleteConfirm": "A bheil thu airson an sealladh “{name}” a sguabadh às?",
  "data.clearFilters": "Falamhaich na criathragan",
  "data.filter": "Criathraich",
  "data.issuesHeading": "Luachan nach gabh an raon aca riutha tuilleadh",
  "data.issuesRecordCount": "{count} clàr",
  "data.issuesPartial":
    "Air an cunntadh sa chiad {scanned} clàr — dh'fhaodadh gu bheil barrachd ann.",
  "data.exportAs": "Às-phortaich {label}",
  "data.importFrom": "Ion-phortaich {label}",
  "data.recalculating": "'Ga ath-àireamhachadh…",
  "data.recalculateProgress": "{updated}/{scanned} air an ùrachadh",
  "data.recalculateAction": "Ath-àireamhaich",
  "data.newEntry": "Clàr ùr",
  "data.publicLink": "Ceangal poblach:",
  "data.copy": "Dèan lethbhreac",
  "data.revoke": "Cùl-ghairm",
  "data.statsDescribingOne": "A' toirt cunntas air an 1 chlàr a thagh thu.",
  "data.statsDescribingMany": "A' toirt cunntas air na {count} clàran a thagh thu.",
  "data.statsDescribingPartial":
    "A' toirt cunntas air {count} de na {total} clàran a thagh thu — tha an còrr air duilleagan eile.",
  "data.statsDescribeAll": "Thoir cunntas air a h-uile",
  "data.statsNone": "Chan eil raon sam bith le staitistigs air an t-seòrsa dàta seo.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Cuideigin eile",
  "data.noMatch": "Gun mhaids",
  "data.save": "Sàbhail",
  "data.cancel": "Sguir dheth",
  "data.metaCreated": "Air a chruthachadh",
  "data.metaModified": "Air atharrachadh",
  "data.sortAscending": "Seòrsaich a' dìreadh",
  "data.sortDescending": "Seòrsaich a' teàrnadh",
  "data.sortClear": "Falamhaich an seòrsachadh",
  "data.ungroup": "Neo-bhuidhnich",
  "data.groupByThisField": "Buidhnich a rèir an raoin seo",
  "data.hideColumn": "Falaich an colbh",
  "data.editField": "Deasaich an raon",
  "data.countResult": "toradh",
  "data.countResults": "toraidhean",
  "data.countRecord": "clàr",
  "data.countRecords": "clàran",
  "data.pagePrefix": "Duilleag",
  "data.pageOfTotal": "à {total}",
  "data.rowOnPageSelected": "Tha an 1 sreath air an duilleag seo air a thaghadh.",
  "data.rowsOnPageSelected": "Tha na {count} sreathan air an duilleag seo air an taghadh.",
  "data.selectAllMatchingOne": "Tagh an 1 chlàr a fhreagras",
  "data.selectAllMatching": "Tagh na {total} clàran uile a fhreagras",
  "data.selectAllCapped": "(cuingichte ris a' chiad {cap})",
  "data.search": "Lorg",
  "data.groupByField": "Buidhnich a rèir {name}",
  "data.columns": "Colbhan",
  "data.columnsHidden": "{count} falaichte",
  "data.columnsData": "Dàta",
  "data.columnsMetadata": "Meata-dhàta",
  "data.columnsAll": "Na h-uile",
  "data.columnsNone": "Gin",
  "data.showRows": "Seall",
  "data.perPage": "gach duilleag",
  "data.sortClearAll": "falamhaich",
  "data.openRecord": "Fosgail",
  "data.viewRecord": "Seall",
  "data.editRecord": "Deasaich",
  "data.quickEdit": "Deasachadh luath",
  "data.formAccordion": "Foirm",
  "data.formAccordionTitle":
    "Fosgail am foirm deasachaidh slàn ann an aparan fon t-sreath seo — a h-uile raon, na cho-theacsa",
  "data.deleteRecord": "Sguab às",
  "data.noResultsFor": "Chan eil toradh ann airson “{query}”.",
  "data.noEntriesYet": "Chan eil clàr ann fhathast.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Cuideachadh mu chlàr-ama an t-sioncronachaidh",
  "schema.helpConnectorMatch": "Cuideachadh mu raon maidsidh a' cheangladair",
  "schema.helpDeliveryMatch": "Cuideachadh mu raon maidsidh an lìbhrigidh",
  "schema.helpCommaDecimals": "Cuideachadh mu dheicheadan cromaige",
  "schema.helpNumberBase": "Cuideachadh mu bhonn nan àireamhan",
  "schema.helpListSeparator": "Cuideachadh mu sgaradair na liosta",
  "schema.helpCreateLink": "Cuideachadh mun cheangal cruthachaidh phoblach",
  "schema.helpReadOnly": "Cuideachadh mu leughadh a-mhàin",
  "schema.helpHelperField": "Cuideachadh mu raointean-cuideachaidh",
  "schema.helpIndexing": "Cuideachadh mu chlàr-amais",
  "schema.helpInlineEdit": "Cuideachadh mu dheasachadh na bhroinn",
  "schema.helpFieldEditor": "Cuideachadh mu dheasaiche an raoin",
  "schema.helpTranslatable": "Cuideachadh mu bhith ion-eadar-theangachaidh",
  "schema.helpValuePattern": "Cuideachadh mu phàtran an luach",
  "schema.helpPortalVisibility": "Cuideachadh mu fhaicsinneachd sa phortal",
  "schema.helpClosedPeriods": "Cuideachadh mu ùinean dùinte",
  "schema.helpRecordLabel": "Cuideachadh mu leubail a' chlàir",
  "schema.helpRecordColour": "Cuideachadh mu dhath a' chlàir",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Sioncronaich gu fèin-obrachail a rèir a' chlàir seo, sgrìobhte mar cron — {example} gach uair. Bàn a' ciallachadh a làimh a-mhàin.",
  "schema.proseConnectorMatch":
    "Ùraichidh sreath shioncronaichte aig a bheil luach a tha ann mar-thà an clàr sin an àite fear eile a chur ris.",
  "schema.proseDeliveryMatch":
    "Ùraichidh lìbhrigeadh aig a bheil luach a tha ann mar-thà an clàr sin an àite fear eile a chruthachadh. Chan urrainn dhut ach na raointean a mhapaich thu gu h-àrd a thaghadh.",
  "schema.proseCommaDecimals":
    "Làimhsich an cromag mar an sgaradair deicheach, gus an tionndaidh “1 234,56” gu 1234.56.",
  "schema.proseNumberBase":
    "Leugh àireamhan slàna sa bhonn seo (2–36) — 16 airson sia-dheicheach, 2 airson dà-fhillte. Bàn a' ciallachadh deicheach.",
  "schema.proseListSeparator": "Sgar nithean na liosta air an t-sreang seo an àite air cromagan.",
  "schema.proseCreateLink":
    "URL dìomhair as urrainn do dhuine sam bith cleachdadh gus aon chlàr a chur dhan chlàr seo — chan fheum cunntas, is chan fhaigh iad chun a' chòrr dhen aplacaid.",
  "schema.proseReadOnly":
    "Chan urrainn do dhuine sam bith na luachan atharrachadh às dèidh an cruthachadh — a' gabhail a-steach rianairean. Airson dàta fo smachd inneil no dàta a sgrìobhar aon turas.",
  "schema.proseHelperFieldA":
    "Cumaidh e an luach is falaichidh e an raon: far an fhoirm, a-mach às liosta nan colbhan. Airson pàirtean obrach àireamhachaidh — fo-shuim a tha a dhìth air foirmle, còd a bheir ion-phortadh leis.",
  "schema.proseHelperFieldStrong": "Chan e roghainn prìobhaideachd a th' ann",
  "schema.proseHelperFieldB":
    ": tha an luach fhathast anns na h-às-phortaidhean is san API. Gus a chumail bho dhaoine, suidhich cead leughaidh an raoin an àite sin.",
  "schema.proseIndexing":
    "Cum clàr-amais air an raon seo gus am fuirich criathradh is seòrsachadh luath fhad 's a dh'fhàsas an clàr. Air a thogail sa chùlaibh; faodaidh tu cumail ort ag obair.",
  "schema.proseInlineEdit":
    "Deasaich luach an raoin seo gu dìreach sa chlàr le briogadh air a' chill aige (deasachadh na bhroinn on t-seann shiostam). Cha tèid a thabhann air raointean leughaidh a-mhàin no àireamhaichte.",
  "schema.proseFieldEditor":
    "Dè an t-uidheam-smachd a chleachdas daoine gus an raon seo a lìonadh. Chan atharraich deasaiche plugain ach sin — 's e luach an t-seòrsa raoin fhèin a thèid a stòradh fhathast, air a dhearbhadh san aon dòigh, agus ri leughadh le às-phortaidhean, foirmlean is an API ge b' e a bheil am plugan air a stàladh gus nach eil.",
  "schema.proseTranslatable":
    "Faodaidh clàran eadar-theangachaidhean dhen raon seo a ghiùlan ann an cànanan susbaint na h-aplacaid (M58); fanaidh an luach stòraichte sa chànan bhunaiteach.",
  "schema.proseValuePattern":
    "Feumaidh luachan a bhith a rèir na h-abairt riaghailtich seo; thèid a sgrùdadh fhad 's a bhios tu a' sgrìobhadh is a-rithist nuair a shàbhalar an clàr.",
  "schema.prosePortalVisibility":
    "'S urrainn do chleachdaichean portail bhon taobh a-muigh — daoine gun àite san rùm-obrach seo — clàran a chur a-steach an seo agus an fheadhainn a chuir iad fhèin a-steach fhaicinn, 's chan eil an còrr.",
  "schema.proseClosedPeriods":
    "Tha clàran le ceann-latha air neo ron latha dùnaidh air an socrachadh: gun deasachadh, gun sguabadh às, is gun dad ùr le ceann-latha san ùine — socraichidh sreathan fo-chlàir còmhla ris a' phàrant aca. 'S e gluasad an latha air adhart a th' ann am mìos a dhùnadh; 's e a ghluasad air ais a th' ann ath-fhosgladh, is thig an dà chuid a-steach do dh'eachdraidh rèiteachaidh na h-aplacaid.",
  "schema.proseRecordLabel":
    "Na raointean a nì suas leubail taisbeanaidh gach clàir — anns a h-uile àite far an tèid clàr ainmeachadh seach a shealltainn slàn. Briog orra san òrdugh a tha thu ag iarraidh gun tèid an leughadh.",
  "schema.proseRecordColour":
    "An raon a dhathaicheas gach clàr far an seall sealladh fear — oir leacag pasgain, mar eisimpleir. An dàrna cuid raon dhathan, no raon roghainnean sam bith aig a bheil dathan air na roghainnean aige (tha “bacte” dearg). Air a leughadh on raon gach turas a thèid a shealltainn, agus mar sin atharraichidh atharrachadh an raoin an dath sa bhad.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Seòrsa dàta",
  "schema.rename": "Ath-ainmich",
  "schema.fieldName": "Ainm an raoin",
  "schema.required": "riatanach",
  "schema.unique": "gun leithid",
  "schema.readOnly": "leughadh a-mhàin",
  "schema.helperField": "raon-cuideachaidh",
  "schema.indexed": "clàraichte",
  "schema.inlineEdit": "deasachadh na bhroinn",
  "schema.builtInEditor": "deasaiche na bhroinn",
  "schema.translatable": "ion-eadar-theangachaidh",
  "schema.editableBy": "gabhaidh a dheasachadh le",
  "schema.visibleTo": "ri fhaicinn le",
  "schema.viewableBy": "ri shealltainn le",
  "schema.save": "Sàbhail",
  "schema.cancel": "Sguir dheth",
  "schema.delete": "Sguab às",
  "schema.addField": "Cuir raon ris",
  "schema.editFieldTitle": "Deasaich roghainnean is inntrigeadh an raoin seo",
  "schema.uniqueValues": "luachan gun leithid",
  "schema.requiredConditionally": "riatanach, a rèir suidheachaidh",
  "schema.roleRestricted": "raon cuingichte a rèir dreuchd",
  "schema.valuePatternPlaceholder": "pàtran (regex)",
  "schema.defaultPlaceholder": "bunaiteach",
  "schema.prefillsNewRecords": "Ro-lìonaidh e clàran ùra",
  "schema.strandedWarning":
    "⚠ Dh'fhàgadh sàbhaladh seo {count}{more} clàr le luach nach gabhadh an raon seo ris tuilleadh — mar eisimpleir “{sample}”. Cha tèid dad a sguabadh às: fanaidh iad, air am bratachadh, is nochdaidh iad ann an liosta dhuilgheadasan a' chlàir.",
  "schema.subTypes": "Fo-sheòrsan",
  "schema.noSubTypes": "Chan eil gin — bidh clàran fo-sheòrsa a' fuireach am broinn clàr pàrant.",
  "schema.addSubType": "Cuir fo-sheòrsa ris",
  "schema.newSubTypeName": "Ainm an fho-sheòrsa ùir",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "dath",
  "schema.reset": "ath-shuidhich",
  "schema.pageSize": "meud na duilleige",
  "schema.hideDisplayOnly": "Falaich (taisbeanadh a-mhàin — chan e smachd inntrigidh)",
  "schema.recordOpening": "Fosgladh chlàran (deasaiche priob-uinneige on t-seann shiostam)",
  "schema.opensAs": "fosglaidh e mar",
  "schema.popupMode": "modh priob-uinneige",
  "schema.popupWidth": "leud na priob-uinneige",
  "schema.hideOnRecordView": "Falaich air sealladh a' chlàir (priob-uinneag no duilleag shlàn)",
  "schema.showAsTab": "seall mar taba air a' chlàr phàrant (an àite earrann chàrnte)",
  "schema.membersSeeOwn": "chì buill na clàran aca fhèin a-mhàin",
  "schema.membersEditOwn": "deasaichidh buill na clàran aca fhèin a-mhàin",
  "schema.portalVisible": "ri fhaicinn sa phortal (cleachdaichean bhon taobh a-muigh)",
  "schema.closedPeriod": "Ùine dhùinte",
  "schema.closedThrough": "dùinte gu ruige",
  "schema.recordsPerParent": "Clàran gach pàrant (cuingeachaidhean oibseict on t-seann shiostam)",
  "schema.childCountHint":
    "Diùltaidh “aig a' char as motha” an clàr a rachadh thairis air; diùltaidh “aig a' char as lugha” an sguabadh às a thuiteadh fodha — chan eil clann aig pàrant nuair a thèid a chruthachadh, agus mar sin chan urrainnear ìre as ìsle a chur an gnìomh ach air an t-slighe sìos.",
  "schema.recordLabel": "Leubail a' chlàir",
  "schema.recordLabelHint":
    "Tagh na raointean (san òrdugh) a dh'ainmicheas gach clàr anns a h-uile àite — dàimhean, lorg, criomagan-arain. Gun a shuidheachadh = fèin-obrachail (a' chiad raon teacsa aig a bheil luach).",
  "schema.recordColour": "Dath a' chlàir",
  "schema.noColourSources":
    "Cuir raon dhathan ris a' chlàr seo, no suidhich dathan air roghainnean raon roghainnean, gus seo a chleachdadh.",
  "schema.dataLicence": "Ceadachas dàta",
  "schema.overrideForTable": "Tar-àithn airson a' chlàir seo",
  "schema.dataConnectors": "Ceangladairean dàta",
  "schema.connectorsHint":
    "Tarraing sreathan o thùs bhon taobh a-muigh a-steach dhan chlàr seo. Thèid colbhan an tùis a mhapadh gu raointean a rèir ainm. Nì raon maidsidh ùrachadh de shioncronachadh a-rithist dhen aon luach an àite sreath ùr; nì clàr-ama sioncronachadh gu fèin-obrachail seach a-mhàin nuair a dh'iarrar.",
  "schema.syncNow": "Sioncronaich a-nis",
  "schema.addConnector": "Cuir ceangladair ris",
  "schema.matchOn": "maids air",
  "schema.syncSchedulePlaceholder": "cron (dheth)",
  "schema.syncSchedule": "Clàr-ama an t-sioncronachaidh",
  "schema.matchField": "Raon maidsidh",
  "schema.deliveryMatchField": "Raon maidsidh an lìbhrigidh",
  "schema.inboundWebhook": "Dubhan-lìn a-steach",
  "schema.webhookHint":
    "URL a chuireas siostam bhon taobh a-muigh (n8n, Zapier, Stripe…) JSON thuige le POST, a' cruthachadh no ag ùrachadh aon chlàr an seo — gun chunntas, gun fhoirm.",
  "schema.incomingKeyPlaceholder": "iuchair JSON a-steach (customer.email)",
  "schema.revoke": "cùl-ghairm",
  "schema.rotate": "cuairtich",
  "schema.mintNewSecret": "Cruthaich rùn ùr — sguiridh an seann cheangal a dh'obair",
  "schema.publicCreateLink": "Ceangal cruthachaidh poblach",
  "schema.createLink": "Cruthaich ceangal",
  "schema.portalUsersSee": "chì cleachdaichean a' phortail",
  "schema.acceptSubmissions": "gabh ri tagraidhean",
  "schema.remove": "thoir air falbh",
  "schema.valuePlaceholder": "luach",
  "schema.valueOrMePlaceholder": "luach no {{me.email}}",
  "schema.optionLabelsIn": "leubailean nan roghainnean ann an",
  "schema.saveLabels": "Sàbhail na leubailean",
  "schema.changeKindTo": "atharraich an seòrsa gu",
  "schema.commaDecimals": "deicheadan cromaige",
  "schema.radixPlaceholder": "bonn",
  "schema.numberBase": "Bonn nan àireamhan",
  "schema.separatorPlaceholder": "sgaradair",
  "schema.listSeparator": "Sgaradair na liosta",
  "schema.previewConversion": "Ro-shealladh air an tionndadh",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Pàtran an luach",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "maids air {name}",
  "schema.addRule": "＋ cuir riaghailt ris",
  "schema.portalRulesA":
    "Thig riaghailtean còmhla le AGUS. Faodaidh luachan iomradh a thoirt air a' chleachdaiche a chlàraich a-steach:",
  "schema.portalRulesB": "An suidheachadh clasaigeach: raon puist-d a tha",
  "schema.portalRulesEquals": "co-ionann ri",
  "schema.portalRulesC":
    "seallaidh e do gach neach-ceannach na sreathan a chlàraich neach-dèanaimh fon t-seòladh aca.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "sàbhail",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "{table} ùr",
  "createLink.intro":
    "Lìon am foirm gu h-ìosal — thèid na chuireas tu a-steach dìreach dhan àite-obrach.",
  "createLink.thanks": "Tapadh leat — chaidh na chuir thu a-steach a chlàradh.",
  "createLink.again": "Cuir fear eile a-steach",
  "createLink.loading": "'Ga luchdachadh…",
  "createLink.gone":
    "Chan eil am foirm seo ri fhaighinn. Dh'fhaodadh gun deach an ceangal a thoirt air falbh, no gu bheil an seòladh neo-choileanta.",
  "share.loading": "'Ga luchdachadh…",
  "share.poweredBy": "Air a chumhachdachadh le Simitless",
  "share.readOnly": "{table} · leughadh a-mhàin",
  "share.noEntries": "Gun chlàran.",
  "share.viewGone":
    "Chan eil an sealladh seo ri fhaighinn. Dh'fhaodadh gun deach fhoillseachadh a thoirt air ais, no gu bheil an seòladh neo-choileanta.",
  "share.pageGone":
    "Chan eil an duilleag seo ri fhaighinn. Dh'fhaodadh gun deach fhoillseachadh a thoirt air ais, no gu bheil an seòladh neo-choileanta.",
  "invite.loading": "A' luchdachadh a' chuiridh…",
  "invite.join": "Thig a-steach do {workspace}",
  "invite.asRole": "Fhuair thu cuireadh mar {role}.",
  "invite.accept": "Gabh ris a' chuireadh",
  "invite.needsAccount": "Clàraich a-steach no cruthaich cunntas gu h-ìosal gus gabhail ris.",
  "invite.spentAccepted":
    "Chaidh an cuireadh seo a chleachdadh mu thràth. Clàraich a-steach agus bu chòir an t-àite-obrach a bhith a' feitheamh ort.",
  "invite.spentDeclined":
    "Chaidh an cuireadh seo a dhiùltadh. Iarr fear ùr air an neach a chuir thugad e.",
  "invite.spentExpired":
    "Dh'fhalbh an ùine air a' chuireadh seo. Iarr fear ùr air an neach a chuir thugad e.",
  "invite.unknown":
    "Chan eil an ceangal-cuiridh seo dligheach. Iarr fear ùr air an neach a chuir thugad e.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "'Ga luchdachadh…",
  "portal.pages": "Duilleagan",
  "portal.allPages": "← Na duilleagan uile",
  "portal.checkInbox": "Thoir sùil air a' bhogsa a-steach agad",
  "portal.checkInboxBody":
    "Ma ghabhas {email} a chleachdadh an seo, chuir sinn ceangal thuige. Lean an ceangal gus clàradh a-steach.",
  "portal.backToLogin": "Air ais gu clàradh a-steach",
  "portal.signInOrCreate": "Clàraich a-steach, no cruthaich cunntas gus tòiseachadh.",
  "portal.signInOnly": "Clàraich a-steach gus leantainn air adhart.",
  "portal.createAccount": "Cruthaich cunntas",
  "portal.logIn": "Clàraich a-steach",
  "portal.logOut": "Clàraich a-mach",
  "portal.yourName": "D' ainm",
  "portal.email": "Post-d",
  "portal.password": "Facal-faire (8+ caractar)",
  "portal.emailMeALink": "Cuir ceangal thugam air post-d",
  "portal.noPassword": "Gun fhacal-faire? Cuir ceangal clàraidh thugam air post-d na àite",
  "portal.usePassword": "Cleachd facal-faire na àite",
  "portal.submit": "Cuir a-steach",
  "portal.save": "Sàbhail",
  "portal.cancel": "Sguir dheth",
  "portal.edit": "Deasaich",
  "portal.emptyOwn": "Cha do chuir thu dad ris fhathast.",
  "portal.emptyAll": "Chan eil dad an seo fhathast.",
  "portal.verifyTitle": "Dearbh an seòladh puist-d agad.",
  "portal.verifyBody":
    "Chuir sinn ceangal dearbhaidh dhan bhogsa a-steach agad. Cho luath 's a dhearbhas tu e, nochdaidh na clàran agad an seo.",
  "portal.noTables": "Chan eil seòrsaichean dàta aig a' phort seo fhathast.",
  "portal.unavailable":
    "Chan eil am port seo ri fhaighinn. Dh'fhaodadh gun deach an ceangal a thoirt sìos, no gu bheil an seòladh neo-choileanta.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "'Ga luchdachadh…",
  "openApp.poweredBy": "Air a chumhachdachadh le Simitless",
  "openApp.openApp": "Fosgail an aplacaid →",
  "openApp.protected": "Tha an aplacaid seo fo dhìon",
  "openApp.passphrase": "Abairt-fhaire",
  "openApp.open": "Fosgail",
  "openApp.introduceYourself":
    "Tha foillsichear na h-aplacaid seo ag iarraidh air luchd-tadhail iad fhèin a chur an aithne.",
  "openApp.captureName": "Ainm",
  "openApp.captureEmail": "Post-d",
  "openApp.capturePhone": "Fòn",
  "openApp.continue": "Lean air adhart",
  "openApp.requestJoin": "Iarr a thighinn a-steach dhan àite-obrach seo",
  "openApp.joinSent": "Chaidh an t-iarrtas a chur — nì rianaire lèirmheas air.",
  "openApp.signInToRequest": "Clàraich a-steach gus inntrigeadh iarraidh",
  "openApp.contentLanguage": "Cànan na susbaint",
  "openApp.langDefault": "bunaiteach",
  "openApp.submitEntry": "+ Cuir clàr a-steach",
  "openApp.entryRecorded": "Tapadh leat — chaidh an clàr agad a chlàradh.",
  "openApp.noRecords": "Gun chlàran fhathast.",
  "openApp.footer": "Sealladh poblach leughaidh a-mhàin · air a chumhachdachadh le Simitless ·",
  "openApp.termsLink": "Teirmichean is ceadachas dàta",
  "legal.publicOnly": "Chan eil an duilleag seo ri fhaighinn ach do dh'aplacaidean poblach.",
  "legal.title": "Teirmichean cleachdaidh is ceadachas dàta",
  "legal.composedA": "Air a chur ri chèile gu fèin-obrachail bhon na tha",
  "legal.composedB": " ag innse.",
  "legal.theApp": "An aplacaid",
  "legal.noDescription": "(gun tuairisgeul air a shuidheachadh fhathast)",
  "legal.operator": "Gnìomhaiche",
  "legal.aWorkspace": "Àite-obrach Simitless",
  "legal.administeredBy": ", 'ga rianachd le {name}",
  "legal.contactOperator": ". Cuir fios chun a' ghnìomhaiche tron aplacaid fhèin.",
  "legal.access": "Inntrigeadh",
  "legal.publiclyReadable": "Gabhaidh an aplacaid seo a leughadh gu poblach.",
  "legal.visitorsMaySubmit":
    "Faodaidh luchd-tadhail cuideachd clàran ùra a chur a-steach; thèid na chuirear a-steach tro structar dàta a' ghnìomhaiche agus faodar a mheasadh no a thoirt air falbh.",
  "legal.membersOnlyWrite":
    "Chan urrainn ach do bhuill an àite-obrach clàran a chur ris no atharrachadh.",
  "legal.dataLicence": "Ceadachas dàta",
  "legal.providedUnder": "Tha an dàta a tha air fhoillseachadh an seo ri fhaighinn fo",
  "legal.attribution": "Tha feum air urram-ùghdair.",
  "legal.noCommercial": "Chan eil cleachdadh malairteach ceadaichte.",
  "legal.noModified": "Chan eil ath-sgaoileadh atharraichte ceadaichte.",
  "legal.shareAlike": "Feumaidh dàta a thig às an aon cheadachas a chumail.",
  "legal.noLicence":
    "Cha deach ceadachas dàta soilleir a shuidheachadh — tha a h-uile còir aig a' ghnìomhaiche mura h-eil e air innse a chaochladh.",
  "legal.operatorTerms": "Teirmichean a' ghnìomhaiche",
  "legal.additionalTerms": "Tha an gnìomhaiche a' foillseachadh teirmichean a bharrachd:",
  "legal.platform": "Àrd-ùrlar",
  "legal.hosted":
    "'Ga òstadh air Simitless. Bidh an t-àrd-ùrlar a' stòradh an dàta às leth a' ghnìomhaiche agus chan eil e ag agairt chòraichean air.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Clàr-taice",
  "shell.closeMenu": "Dùin an clàr-taice",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (ann an {field})",
  "presence.reading": "{name} (a’ leughadh)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Sealladh bunaiteach",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "An dàta agad",
  "portal.download": "Luchdaich a-nuas lethbhreac",
  "portal.eraseMe": "Thoir air falbh mo chead-inntrigidh",
  "portal.eraseConfirm":
    "A bheil thu airson do chead-inntrigidh don aplacaid seo a thoirt air falbh? Fanaidh na clàran a chuir thu a-steach aig sealbhadair na aplacaid, gun cheangal ri do chunntas tuilleadh.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Daoine ann an {org}",
  "portal.orgAdmin": "rianaire",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Cuir a-steach an còd sia àireamhan bhon aplacaid dearbhaidh agad.",
  "auth.twoFactorCode": "Còd sia àireamhan",
  "auth.twoFactorVerify": "Dearbh",
  "auth.twoFactorHint":
    "An do chaill thu am fòn agad? Cuir a-steach fear de na còdan aisig agad na àite.",
  "auth.twoFactorBad": "Cha deach an còd sin a ghabhail.",
  "account.twoFactor": "Dearbhadh dà-cheum",
  "account.twoFactorBody":
    "Iarr còd bhon aplacaid dearbhaidh agad a bharrachd air an fhacal-faire nuair a chlàraicheas tu a-steach.",
  "account.twoFactorEnabled": "Tha dearbhadh dà-cheum air.",
  "account.twoFactorTurnOn": "Cuir dearbhadh dà-cheum air",
  "account.twoFactorTurnOff": "Cuir dearbhadh dà-cheum dheth",
  "account.twoFactorScan":
    "Sganaich seo san aplacaid dearbhaidh agad, no cuir an seòladh a-steach innte, agus dearbh leis a' chòd a sheallas i.",
  "account.twoFactorCode": "Còd sia àireamhan",
  "account.twoFactorConfirm": "Dearbh an còd",
  "account.twoFactorCodesTitle": "Còdan aisig",
  "account.twoFactorCodesBody":
    "Cùm iad seo ann an àite sàbhailte. Clàraidh gach fear a-steach thu aon turas ma chailleas tu am fòn agad, agus chan fhaicear iad ach an-dràsta.",
  "account.twoFactorOn": "Tha dearbhadh dà-cheum air a-nis.",
  "account.twoFactorOff": "Tha dearbhadh dà-cheum dheth a-nis.",
  "account.twoFactorFailed": "Cha deach am facal-faire sin a ghabhail.",
  "account.twoFactorBadCode": "Cha deach an còd sin a ghabhail.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Iuchraichean-inntrigidh",
  "account.passkeysBody":
    "Clàraich a-steach le do mheur-lorg, d' aghaidh no iuchair tèarainteachd. Cha ghabh iuchair-inntrigidh a ghoid le foill-iasgach: bidh am brabhsair a' dearbhadh na làraich mus cleachd e i.",
  "account.passkeyName": "Thoir ainm dhan iuchair seo",
  "account.passkeyAdd": "Cuir iuchair-inntrigidh ris",
  "account.passkeyAdded": "Chaidh an iuchair-inntrigidh a chur ris.",
  "account.passkeyFailed": "Cha b' urrainn dhuinn an iuchair sin a chur ris.",
  "account.passkeyRemove": "Thoir air falbh",
  "account.passkeyNone": "Chan eil iuchair-inntrigidh ann fhathast.",
  "account.passkeySynced": "sioncronaichte",
  "account.passkeyThisDevice": "an t-uidheam seo a-mhàin",
  "account.passkeyUnnamed": "Iuchair gun ainm",
  "account.passkeyOnlyOne":
    "Seo an aon iuchair-inntrigidh a th' agad. Cuir tè eile ris air uidheam eile — thèid iuchair a tha air aon uidheam a-mhàin air chall còmhla ris.",
  "auth.passkeySignIn": "Clàraich a-steach le iuchair-inntrigidh",
  "auth.passkeyFailed": "Cha do chlàraich an iuchair sin a-steach thu.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Dearbh gur tusa a th' ann",
  "stepUp.body":
    "Bheir seo seachad tòrr dàta aig an aon àm, agus mar sin faighnichidh sinn a-rithist. Seasaidh do fhreagairt {minutes} mionaid.",
  "stepUp.confirm": "Dearbh",
  "stepUp.cancel": "Sguir dheth",
  "stepUp.failed": "Cha deach sin a ghabhail.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Uidheaman",
  "account.devicesBody":
    "Brabhsairean às an do chlàraich an cunntas seo a-steach. Thig post-d airson tè ùr, gus am faigh thu fios ma tha cuideigin eile a' cleachdadh an fhacail-fhaire agad. Ma dhìochuimhnicheas tu tè, thèid an ath chlàradh a-steach bhuaipe a làimhseachadh mar thè ùr.",
  "account.deviceForget": "Dìochuimhnich",
  "account.deviceNone": "Cha deach uidheam sam bith a chlàradh fhathast.",
  "account.deviceUnknownNetwork": "lìonra neo-aithnichte",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Dearbh leis an t-solaraiche dearbh-aithne agad",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Cha deach an t-atharrachadh agad a shàbhaladh — cha b' urrainn dhuinn am frithealaiche a ruighinn. Thoir sùil air a' cheangal agad is feuch a-rithist.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Cha deach a chur fhathast — tha coltas gu bheil thu far loidhne. Thèid a chur nuair a thilleas an ceangal; cùm an taba seo fosgailte.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Tagh an clàr seo",
  "data.selectAllRows": "Tagh gach clàr air an duilleag seo",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Ainm a' chlàir",
  "schema.fieldKindLabel": "Seòrsa an raoin",
  "schema.connectorKindLabel": "Seòrsa a' cheangladair",
  "schema.mapToFieldLabel": "An raon ris a bheil an iuchair seo a' freagairt",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Ainm an raoin-obrach",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Dreuchd a' bhall seo",
  "members.roleForInviteLabel": "Dreuchd an neach a tha thu a' cuireadh",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Ga chumail air an uidheam seo",
  "capture.notRecordsYet":
    "Air an clàradh gun cheangal. Chan e clàran a th' annta gus an gabh am frithealaiche riutha.",
  "capture.waiting": "{count} a' feitheamh ri bhith air an cur.",
  "capture.refused": "Cha do ghabhadh ri {count}",
  "capture.retry": "Feuch a-rithist",
  "capture.discard": "Tilg air falbh",
  "capture.taken":
    "Ga chumail air an uidheam seo — thèid a chur nuair a bhios ceangal agad a-rithist.",
  "capture.unavailable":
    "Chan urrainn don bhrabhsair seo dad a chumail far loidhne, mar sin feumar ceangal gus sàbhaladh.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Càite a bheil tu",
  "app.tablesNav": "Seòrsaichean dàta san aplacaid seo",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Gnìomhan",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Atharraichidh seo càite an tèid do chlàradh a-steach agus ath-shuidheachadh an fhacail-fhaire, mar sin faighnichidh sinn a-rithist an toiseach. Seasaidh do fhreagairt fad {minutes} mionaidean.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Chan urrainn dhuinn an duilleag sin a lorg",
  "notFound.body":
    "Dh'fhaodadh gu bheil an seòladh air a thaipeadh ceàrr, gun deach an duilleag ath-ainmeachadh no a thoirt air falbh, no nach eil cead agad a faicinn.",
  "notFound.home": "Rach gu na h-àitichean-obrach agam",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Deasaich an aplacaid",
  "build.done": "Deiseil a' deasachadh",
  "build.banner":
    "Tha thu a' deasachadh na h-aplacaid seo. Chan fhaic na daoine a chleachdas i na h-uidheaman-smachd seo.",
  "app.nothingYet": "Cha deach dad a chur air dòigh an seo fhathast.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Tuairisgeul — ga shealltainn fo ainm an raoin",
  "schema.fieldUnit": "Aonad (kg, €, h)",
  "schema.fieldHelp": "Cobhair — stiùireadh nas fhaide, ga shealltainn fon raon-inntrigidh",
  "schema.fieldDefault": "Luach bunaiteach airson chlàran ùra",
  "schema.moveEarlier": "Nas tràithe",
  "schema.moveLater": "Nas fhaide air adhart",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Thèid atharraichean a shàbhaladh mar a nì thu iad.",
  "autosave.pending": "Ga shàbhaladh an ceann greis…",
  "autosave.saving": "Ga shàbhaladh…",
  "autosave.saved": "Chaidh a h-uile atharrachadh a shàbhaladh.",
  "autosave.failed": "Cha deach a shàbhaladh fhathast.",
  "autosave.done": "Deiseil",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Taisbeanadh",
  "data.moreActions": "Barrachd ghnìomhan airson a' chlàir seo",
  "data.confirmDeleteRecord": "A bheil thu airson an clàr seo a sguabadh às?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Leud air an fhoirm",
  "schema.widthHalf": "Leth an t-sreatha",
  "schema.widthFull": "An sreath slàn",
  "schema.widthThird": "Trian den t-sreath",
  "schema.fieldSection": "Tòisich earrann ùr an seo, leis an tiotal",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Tòisich taba ùr an seo, leis an tiotal",
  "schema.hideLabel": "Falaich an t-ainm air an fhoirm",
  "form.tabHasError": "Tha rudeigin air an taba seo a dh'fheumas aire",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Luach stèidhichte",
  "schema.defaultNone": "Gun luach bunaiteach",
  "schema.defaultToday": "An latha a thèid an clàr a chruthachadh",
  "schema.defaultYesterday": "An latha roimhe",
  "schema.defaultTomorrow": "An ath latha",
  "schema.defaultNow": "An dearbh àm a thèid an clàr a chruthachadh",
  "schema.defaultCurrentUser": "Ge b' e cò a chruthaicheas an clàr",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Leth-uair, a' tòiseachadh nuair a thèid an clàr a chruthachadh",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Roinn-tìde",
  "wsSettings.zoneUnset": "Gun suidheachadh (ga leughadh mar UTC)",
  "wsSettings.defaultZoneHint":
    "Cò am mìosachan a tha “an-diugh” a' ciallachadh nuair nach eil duine aig sgrìn: sruth-obrach, webhook, riaghailt air a shàbhaladh. Chì a h-uile duine cinn-là is amannan nan roinn-tìde fhèin fhathast.",
  "wsSettings.useMyZone": "Cleachd an tè agamsa ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Àrainnean gnàthaichte",
  "domains.intro":
    "Fosgail seo bhon t-seòladh agad fhèin. Cuir àrainn ris, dearbh gur ann leatsa a tha i (clàr DNS TXT, no faidhle air an làraich), an uair sin stiùir chun an ùrlair seo i.",
  "domains.failed": "Dh'fhàillig an dearbhadh",
  "domains.wholeWorkspace": "An raon-obrach gu lèir",
  "domains.appGone": "aplacaid nach eil ann tuilleadh",
  "domains.opens": "Fosglaidh",
  "domains.verified": "dearbhte",
  "domains.failing": "tha an sgrùdadh a' fàilligeadh",
  "domains.failingUntil": "tha an sgrùdadh a' fàilligeadh, falbhaidh an ùine air ann an {days} là",
  "domains.expired": "dh'fhalbh an ùine air",
  "domains.pending": "ri thighinn",
  "domains.recheck": "Ath-sgrùd",
  "domains.verify": "Dearbh",
  "domains.remove": "Thoir air falbh",
  "domains.dnsRecord": "Clàr DNS TXT",
  "domains.orHttp": "no thoir seachad an luach sin mar theacsa lom aig",
  "domains.lastCheck": "An sgrùdadh mu dheireadh: {error}",
  "domains.name": "Ainm àrainne",
  "domains.add": "Cuir àrainn ris",

  // The zone a schedule is read in (#390)
  "schedule.zone": "A' ruith air uair {zone}",
  "schedule.zoneUnset":
    "A' ruith air uair UTC: chan eil roinn-tìde air a suidheachadh dhan àite-obrach seo",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Fàg an clàr seo na àite. Thèid an àrainn a sgrùdadh a-rithist gach latha, agus seo an dearbhadh a chumas ag obair nuair a bhios i a' stiùireadh an seo.",
  "domains.httpUntil": "Chan obraich am faidhle ach gus am bi an àrainn a' stiùireadh an seo.",
  "domains.pointHere": "Stiùir an seo i:",
  "domains.pointApex":
    "Airson àrainn gun fho-àrainn (example.com), far nach eil CNAME ceadaichte, cleachd clàr ALIAS no ANAME gu {target}, no clàr A gun t-seòladh aige.",
  "domains.verifiedKeep": "Cùm an clàr TXT, a thèid a sgrùdadh gach latha:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "beò",
  "domains.notReaching": "chan eil e a’ comharrachadh an seo fhathast",
  "domains.reachHint":
    "’S ann leatsa a tha an t-ainm seo, ach chan eil an làrach seo a’ freagairt air fhathast. Cuir ris a’ chlàr gu h-ìosal agus thoir sùil a-rithist. Faodaidh clàr ùr greis a thoirt mus fhaicear anns gach àite e.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Tha an cunntas agad ga stiùireadh air {platform}",
  "confined.body":
    "’S e seòladh aon àite-obrach a th’ ann an {domain}. Ma chlàraicheas tu a-steach an seo, fosglaidh sin an t-àite-obrach sin agus chan eil càil eile. Tha am facal-faire agad, an dearbhadh dà-cheum, na brathan agus na h-àiteachan-obrach eile air {platform}.",
  "confined.open": "Fosgail an cunntas agam air {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Clàraich a-steach tro {platform}",
  "handover.doorHint":
    "Airson iuchair-inntrigidh no clàradh a-steach na buidhne agad, no ma tha thu air clàradh a-steach an sin mu thràth.",
  "handover.failed":
    "Cha b' urrainn dhuinn an clàradh a-steach sin a choileanadh. Feuch ris a-rithist.",
  "handover.signInFor": "Clàraich a-steach gus leantainn air adhart gu {domain}",
  "handover.askTitle": "Clàraich a-steach gu {domain}?",
  "handover.askBody":
    "Tha {domain} ga ruith le fear de na teachdaichean againn. Ma leanas tu air adhart, bidh e eòlach ort mar {email}.",
  "handover.continue": "Lean air adhart mar {email}",
  "handover.cancel": "Na clàraich a-steach an sin",
  "handover.working": "Gad chlàradh a-steach gu {domain}…",
  "handover.unknownDomain":
    "Chan e làrach a tha sinn a' frithealadh a th' ann an {domain}, mar sin chan eil dad ann gus clàradh a-steach thuige.",
  "handover.incomplete":
    "Tha an ceangal seo neo-choileanta. Till dhan làrach bhon tàinig thu agus tagh clàradh a-steach a-rithist.",
  "handover.error":
    "Cha b' urrainn dhuinn do chlàradh a-steach gu {domain}. Till thuige agus feuch ris a-rithist.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Clàraidh tu a-steach, no cruthaichidh tu cunntas, air {platform} agus thig thu dìreach air ais an seo.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Thèid facal-faire ùr a shuidheachadh air {platform}, chan ann an seo.",
  "auth.resetElsewhereLink": "Lean air adhart air {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Ron seo, feumaidh sinn dearbhadh gur tusa a th' ann fhathast. Thèid sin a dhèanamh air {platform}, agus thig thu dìreach air ais an seo.",
  "stepUp.elsewhereContinue": "Lean air adhart air {platform}",
  "handover.proofTitle": "Dearbh gur tusa a th' ann, airson {domain}",
  "handover.proofBody":
    "Dh'iarr {domain} oirnn dearbhadh gur tusa a th' ann fhathast mus toir e seachad rudeigin. Aon uair 's gun dearbh thu, thèid thu dìreach air ais an sin.",
  "handover.proofButton": "Dearbh gur tusa a th' ann",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Chan eil inntrigeadh ann gu {app}",
  "portal.noAccessBody":
    "Tha thu air clàradh a-steach mar {email}. Cha deach inntrigeadh a thoirt dhan chunntas sin an seo.",
  "portal.noAccessHint":
    "Ma fhuair thu inntrigeadh fo sheòladh eile, clàraich a-mach agus clàraich a-steach leis an fhear sin.",
  "portal.useAnotherAccount": "Clàraich a-mach agus cleachd cunntas eile",

  // B138 — a portal that could not be read
  "portal.loadFailed":
    "Cha b' urrainn dhuinn an duilleag seo a luchdadh. Thoir sùil air a' cheangal agad agus feuch ris a-rithist.",
  "portal.retry": "Feuch ris a-rithist",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "tro {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Tha an cuireadh seo airson {email}. Clàraich a-steach leis an t-seòladh sin gus faighinn a-steach.",
  "portal.noAccessUnconfirmed":
    "Cha deach an seòladh seo a dhearbhadh fhathast. Ma fhuair thu cuireadh an seo, dearbh e an toiseach: nì clàradh a-steach le ceangal a thèid a chur thuige air post-d sin.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Thoir cuireadh do dhaoine",
  "portalInvite.noPortal":
    "Gus cuireadh a thoirt do dhaoine, seall clàr sa phortal an toiseach: ann an roghainnean a' chlàir, cuir cromag ri ‘ri fhaicinn sa phortal’.",
  "portalInvite.addressesLabel": "Seòlaidhean puist-d airson cuireadh",
  "portalInvite.addressesPlaceholder":
    "Seòlaidhean puist-d — aon air gach loidhne no air an sgaradh le cromagan, suas ri {max} aig an aon àm",
  "portalInvite.orgLabel": "Buidheann airson nan daoine a gheibh cuireadh",
  "portalInvite.noOrg": "gun bhuidheann",
  "portalInvite.roleLabel": "Dreuchd sa bhuidheann",
  "portalInvite.roleAdmin": "rianaire na buidhne",
  "portalInvite.resultMailed":
    "Fhuair cuireadh: {count}. Thathar a' cur seòladh a' phortail gu gach neach air post-d.",
  "portalInvite.resultNotMailed": "Fhuair cuireadh: {count}. Cha deach post-d a chur.",
  "portalInvite.resultAlready": "Fhuair cuireadh mu thràth: {list}.",
  "portalInvite.resultHasAccess": "Tha inntrigeadh aca mu thràth: {list}.",
  "portalInvite.resultInvalid": "Chan e seòladh puist-d a th' ann: {list}.",
  "portalInvite.addressMail": "Bidh na daoine a fhuair cuireadh a' clàradh a-steach aig:",
  "portalInvite.addressNoMail":
    "Cha chuir am frithealaiche seo post-d. Innis do na daoine a gheibh cuireadh clàradh a-steach, leis an t-seòladh a fhuair an cuireadh, aig:",
  "portalInvite.copied": "Chaidh lethbhreac a dhèanamh ✓",
  "portalInvite.pendingTitle": "Fhuair cuireadh, gun chlàradh a-steach fhathast ({count})",
  "portalInvite.emailedOn": "post-d air a chur {date}",
  "portalInvite.notEmailed": "cha deach post-d a chur",
  "portalInvite.send": "Cuir post-d",
  "portalInvite.sendAgain": "Cuir a-rithist",
  "portalInvite.revokeConfirm": "A bheil thu airson an cuireadh airson {email} a thoirt air ais?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Ùrachadh mu dheireadh {date}",
  "stamp.title": "Air a chur an sàs {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "fèin-obrachadh “{name}”",
  "history.byDeletedAutomation": "fèin-obrachadh a chaidh a sguabadh às",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "ceangladair “{name}”",
  "history.byDeletedConnector": "ceangladair a chaidh a sguabadh às",
  "history.byWebhook": "dubhan-lìn a-steach",
  "history.byForm": "ceangal cruthachaidh poblach",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Tha thu a' feuchainn Simitless gun chunntas. Thèid gach rud a nì thu an seo a ghlèidheadh cho luath 's a chruthaicheas tu fear.",
  "guest.keep": "Glèidh an obair agam",
  "guest.signOutConfirm":
    "Cha do chruthaich thu cunntas fhathast. Ma chlàraicheas tu a-mach, chan urrainn dhut tilleadh dhan àite-obrach seo. A bheil thu airson clàradh a-mach co-dhiù?",

  // B168: a record's timeline
  "timeline.title": "Loidhne-ama",
  "timeline.all": "A h-uile rud",
  "timeline.changes": "Atharraichean",
  "timeline.comments": "Beachdan",
  "timeline.emails": "Puist-d",
  "timeline.related": "Clàran ceangailte",
  "timeline.created": "Chaidh an clàr a chruthachadh",
  "timeline.changed": "Chaidh an clàr atharrachadh",
  "timeline.restored": "Chaidh tionndadh nas tràithe aiseag",
  "timeline.emptied": "air fhalamhachadh",
  "timeline.emailTo": "Post-d gu {address}",
  "timeline.emailHidden":
    "Post-d mun chlàr seo. Chan eilear a' sealltainn an teacsa, oir dh'fhaodadh gu bheil e a' toirt iomradh air raon a tha falaichte ort.",
  "timeline.emailFailed": "Cha deach a chur",
  "timeline.emailLogged": "Cha deach a chur: chan eil frithealaiche puist air a shuidheachadh",
  "timeline.earlier": "Seall feadhainn nas tràithe",
  "timeline.empty": "Chan eil dad an seo fhathast.",
  "schema.timelineDate": "Ceann-latha air loidhne-ama chlàran eile",
  "schema.timelineAdded": "nuair a chaidh an clàr a chur ris",
  "schema.timelineNever": "na seall an sin iad",
  "schema.timelineHint":
    "Nochdaidh clàr on chlàr-dàta seo air loidhne-ama gach clàir ris a bheil e ceangailte no a tha os a chionn.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Cùm an dà thaobh co-ionann",
  "twoWay.intro":
    "Thèid atharraichean an-seo a sgrìobhadh dhan t-seirbheis, agus bheirear a-steach atharraichean an-sin. Fanaidh clàr a chaidh a sguabadh às air aon taobh air an taobh eile.",
  "twoWay.field": "Raon",
  "twoWay.column": "Colbh san t-seirbheis",
  "twoWay.direction": "Dè an taobh",
  "twoWay.off": "Gun sioncronachadh",
  "twoWay.both": "An dà thaobh",
  "twoWay.in": "A-steach a-mhàin",
  "twoWay.out": "A-mach a-mhàin",
  "twoWay.match": "'S e an aon chlàr a th' ann nuair a tha seo co-ionann",
  "twoWay.prefer": "Nuair a dh'atharraich an dà thaobh an aon raon",
  "twoWay.preferThere": "Cùm luach na seirbheise",
  "twoWay.preferHere": "Cùm an luach an-seo",
  "twoWay.save": "Sàbhail",
  "twoWay.preview": "Faic dè dhèanadh sioncronachadh",
  "twoWay.stop": "Thoir clàran a-steach a-mhàin",
  "twoWay.wouldDo": "Cha deach dad a sgrìobhadh fhathast. Dhèanadh sioncronachadh seo:",
  "twoWay.nothing": "Tha an dà thaobh ag aontachadh mar-thà",
  "twoWay.inserted": "Air a chur ris an-seo: {count}",
  "twoWay.updated": "Air atharrachadh an-seo: {count}",
  "twoWay.sentNew": "Air a chur ris an t-seirbheis: {count}",
  "twoWay.sentChanged": "Air atharrachadh san t-seirbheis: {count}",
  "twoWay.conflicts": "Raointean a dh'atharraich air an dà thaobh: {count}",
  "twoWay.gone": "Air a sguabadh às air aon taobh, air a chumail air an taobh eile: {count}",
  "twoWay.unclear":
    "Air fhàgail a-mach, a chionn 's gu bheil an raon maidsidh falamh no co-roinnte: {count}",
  "twoWay.waiting": "Air fhàgail airson an ath shioncronachaidh: {count}",
  "twoWay.failed": "Air a dhiùltadh: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Mion-fhiosrachadh",
  "recordPage.numbers": "Prìomh fhigearan",
  "recordPage.timeline": "Loidhne-ama",
  "recordPage.comments": "Beachdan",
  "recordPage.history": "Eachdraidh",
  "recordPage.links": "Air ainmeachadh le",
  "recordPage.none": "Chan eil dad an seo fhathast.",
  "recordPage.add": "Cuir fear ris",
  "recordPage.all": "Seall na h-uile ({count})",
  "recordPage.fewer": "Seall nas lugha",
  "recordPage.arrange": "Cuir rian air an duilleag",
  "recordPage.columns": "Colbhan",
  "recordPage.column": "Colbh {number}",
  "recordPage.top": "Tarsainn a’ mhullaich",
  "recordPage.narrow": "Caol",
  "recordPage.wide": "Leathann",
  "recordPage.addBlock": "Cuir bloca ris…",
  "recordPage.blockTitle": "Tiotal a’ bhloca",
  "recordPage.place": "Far an tèid {name}",
  "recordPage.up": "Gluais {name} suas",
  "recordPage.down": "Gluais {name} sìos",
  "recordPage.remove": "Thoir air falbh {name}",
  "recordPage.folded": "Dùinte an toiseach",
  "recordPage.chooseFields": "Raointean",
  "recordPage.restHint":
    "Na cuir strìochag ri gin gus gach raon nach eil ann am bloca eile a shealltainn.",
  "recordPage.firstHint": "Na cuir strìochag ri gin gus a’ chiad cheithir a shealltainn.",
  "recordPage.order": "Òrdugh {name}",
  "recordPage.newest": "An t-òrdugh àbhaisteach",
  "recordPage.save": "Sàbhail an duilleag",
  "recordPage.cancel": "Sguir dheth",
  "recordPage.standard": "Till dhan duilleag àbhaistich",
  "data.compact": "Sreathan teann",

  // B179 — issued records
  "issue.button": "Cuir a-mach",
  "issue.confirm": "Cuir a-mach e",
  "issue.draft": "Dreachd. Gheibh e àireamh nuair a thèid a chur a-mach.",
  "issue.warning":
    "Gheibh e an ath àireamh agus cha ghabh atharrachadh no sguabadh às tuilleadh. Thèid mearachd a cheartachadh le clàr eile, mar nota creideis.",
  "issue.done": "Chaidh a chur a-mach mar {number}. Chan urrainn dha atharrachadh tuilleadh.",
  "issue.rule": "Clàran air an cur a-mach",
  "issue.ruleHelp": "Cuideachadh mu chlàran air an cur a-mach",
  "issue.ruleProse":
    "Airson chunntasan-dìolaidh, notaichean creideis agus rud sam bith a gheibh àireamh agus a dh’fhanas mar a tha e. Gheibh clàr a chaidh a chur a-mach an ath àireamh gun bheàrn. An uair sin chan urrainn ach do na raointean le cromag an seo atharrachadh, agus cha ghabh a sguabadh às. Cumaidh na foirmlean an luach.",
  "issue.numberIn": "Àireamh ann an",
  "issue.never": "cha tèid clàran a chur a-mach",
  "issue.dateIn": "ceann-latha ann an",
  "issue.prefix": "a’ tòiseachadh le",
  "issue.digits": "figearan",
  "issue.first": "a’ chiad àireamh",
  "issue.open": "Faodaidh iad atharrachadh às dèidh làimh",
  "recordPage.copies": "Air a chopaigeadh gu fear ùr",

  "issue.unnumbered": "Dreachd",
  // B180 — themes
  "theme.title": "Ùrlar",
  "theme.hint": "Coltas na h-aplacaid seo, ge b' e càite am faicear i.",
  "theme.choose": "Tagh ùrlar",
  "theme.close": "Dùin",
  "theme.build": "Atharraich e gu do thoil",
  "theme.buildClose": "Falaich na roghainnean",
  "theme.remove": "Gun ùrlar",
  "theme.onlyYou": "Chan fhaic ach thusa seo gus an sàbhail thu e.",
  "theme.save": "Sàbhail an t-ùrlar",
  "theme.cancel": "Sguir dheth",
  "theme.inLight": "Sa mhodh shoilleir",
  "theme.inDark": "Sa mhodh dhorcha",
  "theme.colours": "Dathan",
  "theme.main": "Prìomh dhath",
  "theme.accent": "Dàrna dath",
  "theme.page": "Cùlaibh na duilleige",
  "theme.panel": "Panailean",
  "theme.text": "Teacsa",
  "theme.readable":
    "Thèid teacsa is ceanglaichean a dhèanamh nas duirche far nach gabhadh an leughadh. Thèid am modh dorcha obrachadh a-mach on na dathan seo.",
  "theme.lightened":
    "Feumaidh cùlaibh a bhith soilleir, mar sin chaidh am fear seo a shoilleireachadh.",
  "theme.borders": "Iomaill",
  "theme.border": "Loidhnichean",
  "theme.border.none": "Gun gin",
  "theme.border.light": "Aotrom",
  "theme.border.strong": "Làidir",
  "theme.borderWidth": "Tighead",
  "theme.borderWidth.thin": "Tana",
  "theme.borderWidth.thick": "Tiugh",
  "theme.ownBorderColor": "Dath dhaibh fhèin",
  "theme.borderColor": "Dath an iomaill",
  "theme.shapes": "Cumaidhean",
  "theme.corners": "Oiseanan",
  "theme.corners.square": "Ceàrnagach",
  "theme.corners.slight": "Beagan cruinn",
  "theme.corners.normal": "Àbhaisteach",
  "theme.corners.round": "Glè chruinn",
  "theme.depth": "Doimhneachd",
  "theme.depth.flat": "Còmhnard",
  "theme.depth.soft": "Faileasan aotrom",
  "theme.depth.deep": "Faileasan domhainn",
  "theme.spacing": "Beàrnadh",
  "theme.spacing.compact": "Teann",
  "theme.spacing.normal": "Àbhaisteach",
  "theme.spacing.roomy": "Farsaing",
  "theme.letters": "Litrichean",
  "theme.fontText": "Cruth-clò an teacsa",
  "theme.fontTitle": "Cruth-clò nan tiotalan",
  "theme.font.system": "Fear an leughadair",
  "theme.font.serif": "Serif",
  "theme.font.mono": "Clò-sgrìobhadair",
  "theme.size": "Meud",
  "theme.size.small": "Beag",
  "theme.size.normal": "Àbhaisteach",
  "theme.size.large": "Mòr",
  "theme.sampleTitle": "Teachdaichean",
  "theme.sampleText": "Tadhal Dimàirt",
  "theme.sampleNote": "Air atharrachadh an-diugh",
  "theme.sampleButton": "Cuir ris",
  "theme.sampleTag": "Ùr",
};
