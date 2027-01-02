import type { TranslationKey } from "./en";

/** Hungarian UI strings. */
export const hu: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Kijelentkezés",
  "shell.loading": "Betöltés…",
  "shell.notifications": "Értesítések",
  "shell.markAllRead": "Összes megjelölése olvasottként",
  "shell.noNotifications": "Nincs értesítés.",

  "auth.signInTitle": "Jelentkezzen be fiókjába",
  "auth.signUpTitle": "Hozza létre fiókját",
  "auth.forgotTitle": "Jelszó visszaállítása",
  "auth.name": "Név",
  "auth.email": "E-mail",
  "auth.password": "Jelszó (min. 8 karakter)",
  "auth.signIn": "Bejelentkezés",
  "auth.signUp": "Fiók létrehozása",
  "auth.sendResetLink": "Visszaállító link küldése",
  "auth.resetSent": "Ha ehhez a címhez tartozik fiók, a link úton van.",
  "auth.toSignUp": "Még nincs fiókja? Hozzon létre egyet",
  "auth.toSignIn": "Már van fiókja? Jelentkezzen be",
  "auth.forgotLink": "Elfelejtette a jelszavát?",
  "auth.newPasswordTitle": "Válasszon új jelszót",
  "auth.newPassword": "Új jelszó (min. 8 karakter)",
  "auth.setNewPassword": "Új jelszó mentése",
  "auth.resetDone": "Jelszava frissült. Most már bejelentkezhet.",
  "auth.goToSignIn": "A bejelentkezéshez",
  "auth.invalidResetLink": "Ez a link érvénytelen vagy hiányos.",

  "workspaces.title": "Munkaterületei",
  "workspaces.newPlaceholder": "Új munkaterület neve",
  "workspaces.create": "Létrehozás",
  "workspaces.welcomeTitle": "Üdvözli a Simitless!",
  "workspaces.welcomeBody":
    "A munkaterület fogja össze az alkalmazásait, azok adatait és a személyeket, akikkel megosztja őket. Hozza létre első munkaterületét — bármikor átnevezheti.",

  "workspace.apps": "alkalmazások",
  "workspace.settings": "Beállítások",
  "workspace.noApps": "Még nincs alkalmazás — hozzon létre egyet lent.",
  "workspace.searchApps": "Alkalmazások keresése…",
  "workspace.allLabels": "Mind",
  "workspace.noAppsMatch": "Nincs találat.",
  "workspace.newAppPlaceholder": "Új alkalmazás neve",
  "workspace.create": "Létrehozás",

  "members.title": "Tagok",
  "members.you": "(Ön)",
  "members.online": "elérhető",
  "members.offline": "nem elérhető",
  "members.leave": "Kilépés",
  "members.remove": "Eltávolítás",
  "members.leaveConfirm": "Kilép ebből a munkaterületből?",
  "members.removeConfirm": "Eltávolítja {name} tagot a munkaterületből?",
  "members.pending": "Függő meghívók",
  "members.revoke": "Visszavonás",
  "members.invite": "Meghívás",
  "members.role.viewer": "olvasó",
  "members.role.member": "tag",
  "members.role.admin": "admin",
  "members.role.owner": "tulajdonos",

  "wsSettings.title": "Munkaterület beállításai",
  "wsSettings.general": "Általános",
  "wsSettings.rename": "Átnevezés",
  "wsSettings.saved": "Mentve.",
  "wsSettings.profile": "Profil",
  "wsSettings.postalAddress": "Fő postai cím",
  "wsSettings.website": "Weboldal címe",
  "wsSettings.supportContact": "Támogatási kapcsolat",
  "wsSettings.defaultLanguage": "Alapértelmezett nyelv",
  "wsSettings.saveProfile": "Profil mentése",
  "wsSettings.yourRole": "Az Ön szerepe:",
  "wsSettings.danger": "Veszélyzóna",
  "wsSettings.dangerBody":
    "A munkaterület törlése véglegesen eltávolítja az összes alkalmazását, rekordját és előzményét.",
  "wsSettings.delete": "Munkaterület törlése",
  "wsSettings.deleteConfirm":
    "Biztosan törli a(z) „{name}” munkaterületet és MINDEN adatát? Ez nem vonható vissza.",
  "wsSettings.notFound": "A munkaterület nem található.",

  "account.title": "Fiókbeállítások",
  "account.profile": "Profil",
  "account.saveName": "Név mentése",
  "account.nameSaved": "Név frissítve.",
  "account.email": "E-mail",
  "account.verified": "megerősítve",
  "account.notVerified": "nincs megerősítve",
  "account.resendVerification": "Megerősítő e-mail újraküldése",
  "account.verificationSent": "Megerősítő e-mail elküldve.",
  "account.changePassword": "Jelszó módosítása",
  "account.currentPassword": "Jelenlegi jelszó",
  "account.passwordChanged": "Jelszó módosítva. A többi munkamenetet kijelentkeztettük.",

  "breadcrumbs.appMenu": "Alkalmazás menü",
  "app.dashboards": "Irányítópultok",
  "app.workflows": "Automatizálások",
  "app.newTablePlaceholder": "Új adattípus neve",
  "app.addTable": "Adattípus hozzáadása",
  "app.noTables": "Még nincs adattípus — adjon hozzá egyet az adatai meghatározásához.",
  "app.schema": "Séma",
  "app.import": "Importálás",
  "app.export": "CSV exportálása",

  // M60 P1: notebook pages
  "app.pages": "Oldalak",
  "app.newPage": "Új oldal",
  "app.noPages": "Még nincs oldal.",
  "page.title": "Cím",
  "page.untitled": "Névtelen",
  "page.body": "Tartalom",
  "page.addSubpage": "+ Aloldal hozzáadása",
  "page.subpages": "Aloldalak",
  "page.delete": "Oldal törlése",
  "page.deleteConfirm": "Törlöd ezt az oldalt és az aloldalait?",
  "page.back": "Vissza az alkalmazáshoz",

  "entry.edit": "Szerkesztés",
  "entry.cancelEdit": "Szerkesztés megszakítása",
  "entry.delete": "Törlés",
  "entry.save": "Mentés",
  "entry.cancel": "Mégse",
  "entry.history": "Előzmények",
  "entry.noHistory": "Nincs rögzített módosítás.",
  "entry.restore": "Ezen verzió visszaállítása",
  "entry.referencedBy": "Hivatkozik rá",
  "entry.noFields": "Nincsenek mezők.",
  "entry.notFound": "A rekord nem található.",
  "entry.lockWarning":
    "Valaki más éppen szerkeszti ezt a rekordot — a mentés felülírhatja a módosításait.",
  "entry.duplicate": "Duplikálás",
  "entry.close": "Bezárás",
  "entry.fullScreen": "Teljes képernyő",

  "tour.title": "Gyors bemutató",
  "tour.step1": "A táblák és mezők a Séma panelben élnek — ott tervezze meg adatait.",
  "tour.step2": "A rekordok középen jelennek meg: hozzáadás, keresés, szűrés, nézetváltás.",
  "tour.step3": "Az irányítópultok ábrázolják az adatait; az automatizálások dolgoztatják őket.",
  "tour.step4":
    "Hívjon meg munkatársakat a munkaterület oldaláról — a szerepek szabályozzák a jogokat.",
  "tour.done": "Értem",

  "theme.toggle": "Téma",
  "theme.light": "Világos",
  "theme.dark": "Sötét",
  "theme.system": "Rendszer",
  "lang.label": "Nyelv",
  "lang.suggest": "Folytatás {language} nyelven?",
  "lang.switch": "Váltás",
  "lang.keep": "Nem, köszönöm",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Próbálja ki fiók nélkül",
  "auth.acceptTermsPrefix": "Elfogadom a",
  "auth.termsOfService": "Szolgáltatási feltételeket",
  "auth.andThe": "és az",
  "auth.privacyPolicy": "Adatvédelmi irányelveket",
  "account.claimTitle": "Fiók megtartása",
  "account.claimBody":
    "Vendégfiókot használ. Adjon meg e-mailt és jelszót, hogy megőrizze adatait és bárhonnan bejelentkezhessen.",
  "account.claim": "Fiókom létrehozása",

  // AI assistant (M35)
  "ai.buildTitle": "Építés MI-vel",
  "ai.promptPlaceholder": "Írja le, milyen alkalmazásra van szüksége — táblák, mezők, kapcsolatok…",
  "ai.generate": "Generálás",
  "ai.generating": "Gondolkodik…",
  "ai.previewTitle": "Javasolt alkalmazás",
  "ai.previewHint": "még semmi sem jön létre — először nézze át a sémát",
  "ai.create": "Alkalmazás létrehozása",
  "ai.discard": "Elvetés",
  "ai.notConfigured": "Az MI nincs beállítva ehhez a munkaterülethez.",
  "ai.configureLink": "Állítson be szolgáltatót a munkaterület beállításaiban.",
  "ai.askTitle": "Kérdezze az MI-t",
  "ai.askPlaceholder": "Tegyen fel kérdést a tábla rekordjairól…",
  "ai.askButton": "Kérdezés",
  "ai.askRecords": "A {count} legfrissebb rekord alapján.",
  "ai.tierFree": "Az ingyenes modell válaszolt.",
  "ai.tierDegraded": "A mai MI-keret elfogyott — ez a válasz az ingyenes modelltől érkezett.",
  "ai.fields": "mező",
  "ai.settingsTitle": "MI-szolgáltató",
  "ai.provider": "Szolgáltató",
  "ai.model": "Modell",
  "ai.baseUrl": "Végpont URL",
  "ai.apiKey": "API-kulcs (üresen a tárolt marad)",
  "ai.save": "Mentés",
  "ai.clear": "Beállítás törlése",
  "ai.configured": "Beállítva: {provider} — {model}",
  "ai.fromPlatform":
    "Az MI-t ez a platform biztosítja ({model}) — nincs mit beállítani. Adja meg saját kulcsát alább, ha saját szolgáltatót és számlázást szeretne.",

  // Builder AI (M36)
  "ai.suggestFields": "Mezők javaslása",
  "ai.suggestNone": "Nincs új javaslat.",
  "ai.add": "Hozzáadás",
  "ai.formulaTitle": "Képlet leírásból",
  "ai.formulaPlaceholder": "pl. ár 20% áfával, 2 tizedesre kerekítve",
  "ai.formulaFieldName": "Az új mező neve",
  "ai.addCalculation": "Számított mező hozzáadása",
  "ai.suggestMapping": "Megfeleltetés javaslása",
  "ai.draftTitle": "Munkafolyamat vázolása MI-vel",
  "ai.draftPlaceholder": "pl. rekord létrejöttekor küldje el a webhookomra",
  "ai.draftButton": "Vázlat",
  "ai.draftCreated": "A vázlat kikapcsolva jött létre — nézze át, majd kapcsolja be.",

  // Global search (M42)
  "search.title": "Keresés",
  "search.placeholder": "Alkalmazások, táblák és rekordok keresése…",
  "search.noResults": "Nincs találat.",
  "search.hint": "Írjon be legalább 2 karaktert.",

  // UX shell (M43)
  "app.tables": "Adattípusok",
  "app.appMenu": "Alkalmazás",
  "app.documents": "Dokumentumok",
  "app.email": "E-mail",
  "app.exportZip": "Exportálás (.zip)",
  "app.terms": "Általános feltételek",
  "app.dataLicence": "Adatlicenc",

  // App main views (M44)
  "app.home": "Kezdőlap",

  // SaaS consent (B33)
  "terms.updated": "Feltételeink frissültek.",
  "terms.review": "Feltételek megtekintése",
  "terms.accept": "Elfogadom",

  // Research consent (M37 phase 0)
  "research.title": "Kutatás és fejlesztés",
  "research.consent": "Segítsen jobbá tenni az alkalmazásjavaslatokat",
  "research.consentHint":
    "Megosztja annak szerkezetét, amit épít — a típusok és mezők nevét, és azt, hogyan kapcsolódnak —, sosem a bennük lévő adatokat.",
  "research.accountHint":
    "A mostantól létrehozott munkaterületekre vonatkozik; a meglévők megtartják a saját beállításukat.",
  "research.unanswered": "Erre még nem válaszolt.",
  "research.workspaceConsent": "Ennek a munkaterületnek a szerkezetével való hozzájárulás",
  "research.withdrawHint":
    "A kikapcsolás leállítja a gyűjtést, és törli azt, amivel ez a munkaterület már hozzájárult.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Importálás v1-ből",
  "importV1.working": "Importálás…",
  "importV1.done": "{tables} tábla, {fields} mező és {records} rekord importálva.",
  "importV1.notCarried": "Ami nem jött át:",

  // Guest hand-over link (B38)
  "claim.title": "Vedd át ezt a munkát",
  "claim.explainer":
    "Egy asszisztens készítette önnek. Az átvételkor a fiókjába kerül; semmi sem kerül vissza megosztásra.",
  "claim.accept": "Hozzáadás a fiókomhoz",
  "claim.signInFirst": "Az átvételhez jelentkezzen be, vagy hozzon létre fiókot alább.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Bővítmények",
  "plugins.hint":
    "A bővítmények harmadik felek által készített nézetekkel egészítik ki a rendszert. Oldalaik minden tag böngészőjében, elszigetelt környezetben futnak, és csak azokat a rekordokat látják, amelyeket a tag amúgy is láthat — csak megbízható forrásból telepítsen.",
  "plugins.empty": "Nincs telepített bővítmény.",
  "plugins.install": "Telepítés",
  "plugins.uninstall": "Eltávolítás",
  "plugins.fetchFailed": "A manifest nem tölthető be: {error}",
  "plugins.viewMissing": "Ez a nézet egy olyan bővítményből származik, amely már nincs telepítve.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Folytatás ezzel: {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Most itt: {names}",
  "presence.someone": "Valaki más",

  // Force-released field claims (B47)
  "locks.revoked": "rendszergazda feloldotta",
  "locks.revokedDraft":
    "A(z) {fields} mezőn végzett mentetlen módosítása elveszett: egy rendszergazda feloldotta a mezőt, hogy más szerkeszthesse.",
  "locks.title": "Ki dolgozik éppen",
  "locks.hint":
    "A szerkesztők által éppen fogott mezők. A feloldás elveti a fogó fél mentetlen módosítását — akkor használja, ha egy nyitva hagyott űrlap másokat blokkol.",
  "locks.none": "Jelenleg senki sem fog mezőt.",
  "locks.release": "Feloldás",
  "locks.expiresIn": "lejár {seconds}mp múlva",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "a(z) {table} táblában",
  "locks.onRecord": "a(z) {table} tábla egyik rekordján",
  "locks.releaseConfirm":
    "Feloldja a(z) {field} mezőt? {name} minden mentetlen módosítása ezen a mezőn elveszik.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "rekordokat szerkeszt",
  "plugins.catalogue": "Telepíthető bővítmények",
  "plugins.choose": "Kiválasztás",
  "plugins.installed": "Telepítve",
  "plugins.about": "További információ",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Címtár-kiépítés (SCIM)",
  "scim.hint":
    "Hagyja, hogy a címtára automatikusan felvegye és eltávolítsa e munkaterület tagjait. A címtárból való eltávolítás itt a tagságot szünteti meg, nem a fiókot, amely más munkaterületekhez is tartozhat.",
  "scim.endpoint": "Adja meg ezt az URL-t a címtárának:",
  "scim.empty": "Még nincs címtárkapcsolat.",
  "scim.namePlaceholder": "A kapcsolat neve (pl. Entra, Okta)",
  "scim.create": "Token létrehozása",
  "scim.tokenOnce":
    "Token ehhez: {name}. Ez az egyetlen alkalom, amikor megjelenik — másolja most a címtárába.",
  "scim.provisionsAs": "{role} szerepkörrel adja hozzá az embereket",
  "scim.lastUsed": "utoljára használva: {when}",
  "scim.neverUsed": "még nem használt",
  "scim.revoke": "Visszavonás",
  "scim.revokeConfirm":
    "Visszavonja a(z) {name} kapcsolatot? A címtára többé nem tud tagokat felvenni vagy eltávolítani, a jelenlegi tagok pedig maradnak.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Nézet betöltése",
  "data.perspectiveSaveInto":
    "Átnevezés, és a jelenlegi szűrők, rendezés és megjelenítés mentése ebbe a nézetbe",
  "data.perspectiveDefault": "Alapértelmezett nézet",
  "data.perspectiveMakeDefault": "Legyen ez az alapértelmezett mindenkinek",
  "data.perspectiveSharedClickPrivate":
    "Megosztva a munkaterülettel – kattintson a priváttá tételhez",
  "data.perspectiveShare": "Megosztás a munkaterület minden tagjával",
  "data.perspectivePublicLink":
    "Nyilvános, csak olvasható hivatkozás (bárki, akinek megvan a link)",
  "data.perspectiveDelete": "Nézet törlése",
  "data.perspectiveMenu": "Nézetek – az adatok mentett nézetei",
  "data.perspectiveLabel": "Nézet",
  "data.perspectiveNamePrompt": "Nevezze el ezt a nézetet:",
  "data.displayAs": "Megjelenítés így",
  "data.viewTable": "Táblázat",
  "data.filterMenu": "Szűrés – egymásba ágyazott ÉS/VAGY feltételek",
  "data.filterClear": "Minden szűrő törlése",
  "data.issuesTitle": "Olyan rekordok, amelyek értékét a mezőjük már nem fogadja el",
  "data.issuesOnly": "Csak ezek a rekordok jelenjenek meg",
  "data.issuesStopOnly": "Ne csak az ilyen hibás rekordok jelenjenek meg",
  "data.fieldsSettings": "Mezők, beállítások és hozzáférési jogok",
  "data.statsPanels": "Statisztikai panelek",
  "data.importExport": "Adatok importálása / exportálása",
  "data.recalculate": "Az adattípus összes számított mezőjének újraszámolása",
  "data.sharedView": "Megosztott nézet",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Kattintson a helyben szerkesztéshez",
  "data.codePlaceholder": "Kód…",
  "data.findByCode": "Rekord keresése kód alapján",
  "data.columnOptions": "Oszlopbeállítások",
  "data.systemColumn": "Rendszeroszlop",
  "data.pageFirst": "Első oldal",
  "data.pagePrevious": "Előző oldal",
  "data.pageNext": "Következő oldal",
  "data.pageLast": "Utolsó oldal",
  "data.pageNumber": "Oldalszám",
  "data.rowsPerPage": "Sorok oldalanként",
  "data.searchPlaceholder": "Keresés…",
  "data.groupBy": "Sorok csoportosítása mező szerint",
  "data.groupNone": "Nincs csoportosítás",
  "data.toggleColumns": "Oszlopok megjelenítése / elrejtése",
  "data.sortBy": "Rendezés:",
  "data.sortToggleDirection": "Irány váltása",
  "data.sortRemove": "Eltávolítás",
  "data.sortAdd": "Rendezési mező hozzáadása",
  "data.sortAddOption": "＋ rendezés hozzáadása…",
  "data.editRowInPlace": "A sor mezőinek szerkesztése helyben, a rekord megnyitása nélkül",
  "data.noFieldsYet": "Ennek a táblának még nincsenek mezői.",
  "data.addFirstField": "Az első mező hozzáadása",
  "data.needsSchemaAccess":
    "Valakinek sémahozzáféréssel hozzá kell adnia egyet, mielőtt adat kerülhetne bele.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Az Ön nézetei",
  "data.perspectivesNoneYet": "Még egy sincs – mentse lent a jelenlegi nézetet.",
  "data.perspectivesShared": "Megosztva a munkaterülettel",
  "data.perspectiveSaveCurrent": "Jelenlegi mentése nézetként…",
  "data.perspectiveDeleteConfirm": "Törli a(z) „{name}” nézetet?",
  "data.clearFilters": "Szűrők törlése",
  "data.filter": "Szűrés",
  "data.issuesHeading": "Értékek, amelyeket a mezőjük már nem fogad el",
  "data.issuesRecordCount": "{count} rekord",
  "data.issuesPartial": "Az első {scanned} rekordban megszámolva – lehet, hogy több is van.",
  "data.exportAs": "{label} exportálása",
  "data.importFrom": "{label} importálása",
  "data.recalculating": "Újraszámolás…",
  "data.recalculateProgress": "{updated}/{scanned} frissítve",
  "data.recalculateAction": "Újraszámolás",
  "data.newEntry": "Új bejegyzés",
  "data.publicLink": "Nyilvános hivatkozás:",
  "data.copy": "Másolás",
  "data.revoke": "Visszavonás",
  "data.statsDescribingOne": "Az 1 kijelölt rekord leírása.",
  "data.statsDescribingMany": "A(z) {count} kijelölt rekord leírása.",
  "data.statsDescribingPartial":
    "A(z) {total} kijelölt rekordból {count} leírása – a többi más oldalakon van.",
  "data.statsDescribeAll": "Mindet leírni",
  "data.statsNone": "Ehhez az adattípushoz nincs statisztikát adó mező.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Valaki más",
  "data.noMatch": "Nincs találat",
  "data.save": "Mentés",
  "data.cancel": "Mégse",
  "data.metaCreated": "Létrehozva",
  "data.metaModified": "Módosítva",
  "data.sortAscending": "Növekvő sorrend",
  "data.sortDescending": "Csökkenő sorrend",
  "data.sortClear": "Rendezés törlése",
  "data.ungroup": "Csoportosítás megszüntetése",
  "data.groupByThisField": "Csoportosítás e mező szerint",
  "data.hideColumn": "Oszlop elrejtése",
  "data.editField": "Mező szerkesztése",
  "data.countResult": "találat",
  "data.countResults": "találat",
  "data.countRecord": "rekord",
  "data.countRecords": "rekord",
  "data.pagePrefix": "Oldal",
  "data.pageOfTotal": "/ {total}",
  "data.rowOnPageSelected": "Az oldal 1 sora ki van jelölve.",
  "data.rowsOnPageSelected": "Az oldal {count} sora ki van jelölve.",
  "data.selectAllMatchingOne": "Az 1 egyező rekord kijelölése",
  "data.selectAllMatching": "Mind a(z) {total} egyező rekord kijelölése",
  "data.selectAllCapped": "(az első {cap} elemre korlátozva)",
  "data.search": "Keresés",
  "data.groupByField": "Csoportosítás: {name}",
  "data.columns": "Oszlopok",
  "data.columnsHidden": "{count} rejtve",
  "data.columnsData": "Adatok",
  "data.columnsMetadata": "Metaadatok",
  "data.columnsAll": "Mind",
  "data.columnsNone": "Egyik sem",
  "data.showRows": "Mutasson",
  "data.perPage": "sort oldalanként",
  "data.sortClearAll": "törlés",
  "data.openRecord": "Megnyitás",
  "data.viewRecord": "Megtekintés",
  "data.editRecord": "Szerkesztés",
  "data.quickEdit": "Gyors szerkesztés",
  "data.formAccordion": "Űrlap",
  "data.formAccordionTitle":
    "A teljes szerkesztőűrlap megnyitása harmonikaként a sor alatt – minden mező, a maga kontextusában",
  "data.deleteRecord": "Törlés",
  "data.noResultsFor": "Nincs találat erre: „{query}”.",
  "data.noEntriesYet": "Még nincsenek bejegyzések.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "Azonosító",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Súgó a szinkronizálási ütemtervről",
  "schema.helpConnectorMatch": "Súgó a csatlakozó egyeztetőmezőjéről",
  "schema.helpDeliveryMatch": "Súgó a kézbesítés egyeztetőmezőjéről",
  "schema.helpCommaDecimals": "Súgó a tizedesvesszőről",
  "schema.helpNumberBase": "Súgó a számrendszerről",
  "schema.helpListSeparator": "Súgó a listaelválasztóról",
  "schema.helpCreateLink": "Súgó a nyilvános létrehozási hivatkozásról",
  "schema.helpReadOnly": "Súgó a csak olvasható beállításról",
  "schema.helpHelperField": "Súgó a segédmezőkről",
  "schema.helpIndexing": "Súgó az indexelésről",
  "schema.helpInlineEdit": "Súgó a helyben szerkesztésről",
  "schema.helpFieldEditor": "Súgó a mezőszerkesztőről",
  "schema.helpTranslatable": "Súgó a fordíthatóságról",
  "schema.helpValuePattern": "Súgó az érték mintájáról",
  "schema.helpPortalVisibility": "Súgó a portál láthatóságáról",
  "schema.helpClosedPeriods": "Súgó a lezárt időszakokról",
  "schema.helpRecordLabel": "Súgó a rekord címkéjéről",
  "schema.helpRecordColour": "Súgó a rekord színéről",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Automatikus szinkronizálás ezen ütemterv szerint, cron formában – {example} óránként. Üresen hagyva csak kézzel.",
  "schema.proseConnectorMatch":
    "Az a szinkronizált sor, amelynek itteni értéke már létezik, frissíti azt a rekordot ahelyett, hogy újat szúrna be.",
  "schema.proseDeliveryMatch":
    "Az a kézbesítés, amelynek itteni értéke már létezik, frissíti azt a rekordot ahelyett, hogy újat hozna létre. Csak a fent hozzárendelt mezők választhatók.",
  "schema.proseCommaDecimals": "A vessző tizedesjelként kezelése, így az „1 234,56” 1234.56 lesz.",
  "schema.proseNumberBase":
    "Egész számok értelmezése ebben a számrendszerben (2–36) – 16 a hexadecimálishoz, 2 a binárishoz. Üresen hagyva decimális.",
  "schema.proseListSeparator":
    "A lista elemeinek szétválasztása ezzel a karakterlánccal a vesszők helyett.",
  "schema.proseCreateLink":
    "Titkos URL, amellyel bárki beküldhet egy rekordot ebbe a táblába – fiók nélkül, és az alkalmazás többi részéhez való hozzáférés nélkül.",
  "schema.proseReadOnly":
    "Létrehozás után senki sem módosíthatja az értékeket – az adminisztrátorok sem. Gépi kezelésű vagy egyszer írható adatokhoz.",
  "schema.proseHelperFieldA":
    "Megtartja az értéket, elrejti a mezőt: nincs az űrlapon, nincs az oszloplistában. Egy számítás munkadarabjaihoz – egy részösszeghez, amelyre egy képletnek szüksége van, egy kódhoz, amelyet egy import hoz magával.",
  "schema.proseHelperFieldStrong": "Ez nem adatvédelmi beállítás",
  "schema.proseHelperFieldB":
    ": az érték továbbra is szerepel az exportokban és az API-ban. Ha el akarja rejteni az emberek elől, állítsa be inkább a mező olvasási jogosultságát.",
  "schema.proseIndexing":
    "Index fenntartása ezen a mezőn, hogy a szűrés és a rendezés gyors maradjon, ahogy a tábla nő. A háttérben épül; közben dolgozhat tovább.",
  "schema.proseInlineEdit":
    "A mező értékének szerkesztése közvetlenül a táblában, a cellájára kattintva (a régi rendszer helyben szerkesztése). Csak olvasható és számított mezőknél nem érhető el.",
  "schema.proseFieldEditor":
    "Melyik vezérlőt használják az emberek e mező kitöltéséhez. Egy bővítmény szerkesztője csak ezt változtatja meg – a tárolt érték továbbra is e mezőtípus saját értéke, ugyanúgy ellenőrizve, és olvasható az exportok, a képletek és az API számára, akár telepítve van a bővítmény, akár nem.",
  "schema.proseTranslatable":
    "A rekordok hordozhatják e mező fordításait az alkalmazás tartalomnyelvein (M58); a tárolt érték az alapértelmezett nyelven marad.",
  "schema.proseValuePattern":
    "Az értékeknek meg kell felelniük ennek a reguláris kifejezésnek; gépelés közben és a rekord mentésekor is ellenőrizve.",
  "schema.prosePortalVisibility":
    "A külső portálfelhasználók – akiknek nincs helyük ebben a munkaterületben – beküldhetnek ide rekordokat, és láthatják a saját beküldéseiket, mást nem.",
  "schema.proseClosedPeriods":
    "A zárónapon vagy azt megelőzően keltezett rekordok lezártak: nincs szerkesztés, nincs törlés, és semmi új nem keltezhető az időszakba – az altábla sorai a szülőjükkel együtt zárulnak le. Egy hónap lezárása a nap előremozgatása; az újranyitás a visszamozgatása, és mindkettő bekerül az alkalmazás konfigurációs előzményeibe.",
  "schema.proseRecordLabel":
    "Azok a mezők, amelyekből az egyes rekordok megjelenítési címkéje áll – mindenütt, ahol egy rekordot megneveznek, nem pedig teljes egészében megjelenítenek. Kattintson rájuk abban a sorrendben, ahogy olvasni szeretné őket.",
  "schema.proseRecordColour":
    "Az a mező, amelynek értéke színezi az egyes rekordokat ott, ahol egy nézet színt mutat – például egy mappacsempe szegélyét. Vagy egy színmező, vagy bármely választómező, amelynek beállítottak színt az opcióihoz (a „blokkolva” piros). Minden megjelenítéskor a mezőből olvasva, így a mező módosítása azonnal módosítja a színt.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Adattípus",
  "schema.rename": "Átnevezés",
  "schema.fieldName": "Mező neve",
  "schema.required": "kötelező",
  "schema.unique": "egyedi",
  "schema.readOnly": "csak olvasható",
  "schema.helperField": "segédmező",
  "schema.indexed": "indexelt",
  "schema.inlineEdit": "helyben szerkesztés",
  "schema.builtInEditor": "beépített szerkesztő",
  "schema.translatable": "fordítható",
  "schema.editableBy": "szerkesztheti",
  "schema.visibleTo": "látja",
  "schema.viewableBy": "megtekintheti",
  "schema.save": "Mentés",
  "schema.cancel": "Mégse",
  "schema.delete": "Törlés",
  "schema.addField": "Mező hozzáadása",
  "schema.editFieldTitle": "A mező beállításainak és hozzáférésének szerkesztése",
  "schema.uniqueValues": "egyedi értékek",
  "schema.requiredConditionally": "kötelező, feltételesen",
  "schema.roleRestricted": "szerepkörhöz kötött mező",
  "schema.valuePatternPlaceholder": "minta (regex)",
  "schema.defaultPlaceholder": "alapértelmezett",
  "schema.prefillsNewRecords": "Előre kitölti az új rekordokat",
  "schema.strandedWarning":
    "⚠ Ennek mentése {count}{more} rekordot hagyna olyan értékkel, amelyet ez a mező már nem fogadna el – például „{sample}”. Semmi sem törlődik: megmaradnak megjelölve, és megjelennek a tábla hibalistájában.",
  "schema.subTypes": "Altípusok",
  "schema.noSubTypes": "Nincs – egy altípus rekordjai egy szülőrekordon belül élnek.",
  "schema.addSubType": "Altípus hozzáadása",
  "schema.newSubTypeName": "Az új altípus neve",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "szín",
  "schema.reset": "visszaállítás",
  "schema.pageSize": "oldalméret",
  "schema.hideDisplayOnly": "Elrejtés (csak megjelenítés – nem hozzáférés-szabályozás)",
  "schema.recordOpening": "Rekord megnyitása (a régi rendszer felugró szerkesztője)",
  "schema.opensAs": "így nyílik meg",
  "schema.popupMode": "felugró mód",
  "schema.popupWidth": "felugró szélessége",
  "schema.hideOnRecordView": "Elrejtés a rekordnézetben (felugró vagy teljes oldal)",
  "schema.showAsTab": "megjelenítés fülként a szülőrekordon (egymásra rakott szakasz helyett)",
  "schema.membersSeeOwn": "a tagok csak a saját rekordjaikat látják",
  "schema.membersEditOwn": "a tagok csak a saját rekordjaikat szerkesztik",
  "schema.portalVisible": "a portálon látható (külső felhasználók)",
  "schema.closedPeriod": "Lezárt időszak",
  "schema.closedThrough": "lezárva eddig",
  "schema.recordsPerParent": "Rekordok szülőnként (a régi rendszer objektumkorlátai)",
  "schema.childCountHint":
    "A „legfeljebb” elutasítja azt a rekordot, amely túllépné; a „legalább” elutasítja azt a törlést, amely alá vinné – egy szülőnek a létrehozásakor nincsenek gyermekei, így alsó korlát csak lefelé haladva érvényesíthető.",
  "schema.recordLabel": "Rekord címkéje",
  "schema.recordLabelHint":
    "Válassza ki a mezőket (sorrendben), amelyek mindenütt megnevezik az egyes rekordokat – kapcsolatok, keresés, morzsamenü. Beállítatlan = automatikus (az első értékkel bíró szövegmező).",
  "schema.recordColour": "Rekord színe",
  "schema.noColourSources":
    "Adjon hozzá egy színmezőt ehhez a táblához, vagy állítson be színeket egy választómező opcióihoz ennek használatához.",
  "schema.dataLicence": "Adatlicenc",
  "schema.overrideForTable": "Felülbírálás ehhez a táblához",
  "schema.dataConnectors": "Adatcsatlakozók",
  "schema.connectorsHint":
    "Sorok behúzása külső forrásból ebbe a táblába. A forrásoszlopok név szerint párosulnak a mezőkhöz. Egy egyeztetőmező az azonos érték ismételt szinkronizálását frissítéssé alakítja új sor helyett; egy ütemterv automatikusan szinkronizál, nem csak kérésre.",
  "schema.syncNow": "Szinkronizálás most",
  "schema.addConnector": "Csatlakozó hozzáadása",
  "schema.matchOn": "egyeztetés",
  "schema.syncSchedulePlaceholder": "cron (ki)",
  "schema.syncSchedule": "Szinkronizálási ütemterv",
  "schema.matchField": "Egyeztetőmező",
  "schema.deliveryMatchField": "Kézbesítés egyeztetőmezője",
  "schema.inboundWebhook": "Bejövő webhook",
  "schema.webhookHint":
    "Egy URL, amelyre egy külső rendszer (n8n, Zapier, Stripe…) JSON-t POSTol, létrehozva vagy frissítve itt egy rekordot – fiók nélkül, űrlap nélkül.",
  "schema.incomingKeyPlaceholder": "bejövő JSON-kulcs (customer.email)",
  "schema.revoke": "visszavonás",
  "schema.rotate": "csere",
  "schema.mintNewSecret": "Új titok létrehozása – a régi hivatkozás megszűnik működni",
  "schema.publicCreateLink": "Nyilvános létrehozási hivatkozás",
  "schema.createLink": "Hivatkozás létrehozása",
  "schema.portalUsersSee": "a portál felhasználói ezt látják",
  "schema.acceptSubmissions": "beküldések elfogadása",
  "schema.remove": "eltávolítás",
  "schema.valuePlaceholder": "érték",
  "schema.valueOrMePlaceholder": "érték vagy {{me.email}}",
  "schema.optionLabelsIn": "opciócímkék ezen a nyelven",
  "schema.saveLabels": "Címkék mentése",
  "schema.changeKindTo": "típus módosítása erre",
  "schema.commaDecimals": "tizedesvessző",
  "schema.radixPlaceholder": "alap",
  "schema.numberBase": "Számrendszer",
  "schema.separatorPlaceholder": "elválasztó",
  "schema.listSeparator": "Listaelválasztó",
  "schema.previewConversion": "Átalakítás előnézete",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Érték mintája",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "egyeztetés: {name}",
  "schema.addRule": "＋ szabály hozzáadása",
  "schema.portalRulesA":
    "A szabályok ÉS kapcsolattal állnak össze. Az értékek hivatkozhatnak a bejelentkezett felhasználóra:",
  "schema.portalRulesB": "A klasszikus felállás: egy e-mail mező, amely",
  "schema.portalRulesEquals": "egyenlő",
  "schema.portalRulesC":
    "minden ügyfélnek megmutatja azokat a sorokat, amelyeket egy készítő az ő címe alá iktatott.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "mentés",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Új {table}",
  "createLink.intro": "Töltse ki az alábbi űrlapot — a beküldése egyenesen a munkaterületre kerül.",
  "createLink.thanks": "Köszönjük — a beküldését rögzítettük.",
  "createLink.again": "Másik beküldése",
  "createLink.loading": "Betöltés…",
  "createLink.gone":
    "Ez az űrlap nem érhető el. Lehet, hogy a hivatkozást visszavonták, vagy a cím hiányos.",
  "share.loading": "Betöltés…",
  "share.poweredBy": "Működteti: Simitless",
  "share.readOnly": "{table} · csak olvasható",
  "share.noEntries": "Nincsenek bejegyzések.",
  "share.viewGone":
    "Ez a nézet nem érhető el. Lehet, hogy a közzétételt visszavonták, vagy a cím hiányos.",
  "share.pageGone":
    "Ez az oldal nem érhető el. Lehet, hogy a közzétételt visszavonták, vagy a cím hiányos.",
  "invite.loading": "Meghívó betöltése…",
  "invite.join": "Csatlakozás ehhez: {workspace}",
  "invite.asRole": "Meghívták önt mint {role}.",
  "invite.accept": "Meghívó elfogadása",
  "invite.needsAccount": "Jelentkezzen be, vagy hozzon létre fiókot alább az elfogadásához.",
  "invite.spentAccepted":
    "Ezt a meghívót már felhasználták. Jelentkezzen be, és a munkaterületnek ott kell várnia önre.",
  "invite.spentDeclined": "Ezt a meghívót elutasították. Kérjen újat attól, aki küldte.",
  "invite.spentExpired": "Ez a meghívó lejárt. Kérjen újat attól, aki küldte.",
  "invite.unknown": "Ez a meghívó hivatkozás érvénytelen. Kérjen újat attól, aki küldte.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Betöltés…",
  "portal.pages": "Oldalak",
  "portal.allPages": "← Összes oldal",
  "portal.checkInbox": "Nézze meg a postaládáját",
  "portal.checkInboxBody":
    "Ha a(z) {email} itt használható, küldtünk rá egy hivatkozást. A bejelentkezéshez kövesse a hivatkozást.",
  "portal.backToLogin": "Vissza a bejelentkezéshez",
  "portal.signInOrCreate": "Jelentkezzen be, vagy hozzon létre fiókot a kezdéshez.",
  "portal.signInOnly": "A folytatáshoz jelentkezzen be.",
  "portal.createAccount": "Fiók létrehozása",
  "portal.logIn": "Bejelentkezés",
  "portal.logOut": "Kijelentkezés",
  "portal.yourName": "Az Ön neve",
  "portal.email": "E-mail",
  "portal.password": "Jelszó (8+ karakter)",
  "portal.emailMeALink": "Küldjenek hivatkozást e-mailben",
  "portal.noPassword": "Nincs jelszó? Küldjenek inkább bejelentkezési hivatkozást e-mailben",
  "portal.usePassword": "Inkább jelszót használok",
  "portal.submit": "Beküldés",
  "portal.save": "Mentés",
  "portal.cancel": "Mégse",
  "portal.edit": "Szerkesztés",
  "portal.emptyOwn": "Még nem adott hozzá semmit.",
  "portal.emptyAll": "Itt még nincs semmi.",
  "portal.verifyTitle": "Erősítse meg az e-mail-címét.",
  "portal.verifyBody":
    "Küldtünk egy megerősítő hivatkozást a postaládájába. Amint megerősíti, a rekordjai itt jelennek meg.",
  "portal.noTables": "Ennek a portálnak még nincsenek adattípusai.",
  "portal.unavailable":
    "Ez a portál nem érhető el. Lehet, hogy a hivatkozást eltávolították, vagy a cím hiányos.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Betöltés…",
  "openApp.poweredBy": "Működteti: Simitless",
  "openApp.openApp": "Alkalmazás megnyitása →",
  "openApp.protected": "Ez az alkalmazás védett",
  "openApp.passphrase": "Jelmondat",
  "openApp.open": "Megnyitás",
  "openApp.introduceYourself":
    "Az alkalmazás közzétevője arra kéri a látogatókat, hogy mutatkozzanak be.",
  "openApp.captureName": "Név",
  "openApp.captureEmail": "E-mail",
  "openApp.capturePhone": "Telefon",
  "openApp.continue": "Folytatás",
  "openApp.requestJoin": "Csatlakozás kérése ehhez a munkaterülethez",
  "openApp.joinSent": "Kérés elküldve — egy rendszergazda megvizsgálja.",
  "openApp.signInToRequest": "Jelentkezzen be a hozzáférés kéréséhez",
  "openApp.contentLanguage": "A tartalom nyelve",
  "openApp.langDefault": "alapértelmezett",
  "openApp.submitEntry": "+ Bejegyzés beküldése",
  "openApp.entryRecorded": "Köszönjük — a bejegyzését rögzítettük.",
  "openApp.noRecords": "Még nincsenek rekordok.",
  "openApp.footer": "Nyilvános, csak olvasható nézet · működteti: Simitless ·",
  "openApp.termsLink": "Feltételek és adatlicenc",
  "legal.publicOnly": "Ez az oldal csak nyilvános alkalmazásokhoz érhető el.",
  "legal.title": "Felhasználási feltételek és adatlicenc",
  "legal.composedA": "Automatikusan összeállítva abból, amit",
  "legal.composedB": " megad.",
  "legal.theApp": "Az alkalmazás",
  "legal.noDescription": "(még nincs megadva leírás)",
  "legal.operator": "Üzemeltető",
  "legal.aWorkspace": "Egy Simitless munkaterület",
  "legal.administeredBy": ", üzemeltető: {name}",
  "legal.contactOperator": ". Az üzemeltetővel magán az alkalmazáson keresztül léphet kapcsolatba.",
  "legal.access": "Hozzáférés",
  "legal.publiclyReadable": "Ez az alkalmazás nyilvánosan olvasható.",
  "legal.visitorsMaySubmit":
    "A látogatók új rekordokat is beküldhetnek; a beküldések az üzemeltető adatszerkezetén haladnak át, és moderálhatók vagy eltávolíthatók.",
  "legal.membersOnlyWrite":
    "Csak a munkaterület tagjai adhatnak hozzá vagy módosíthatnak rekordokat.",
  "legal.dataLicence": "Adatlicenc",
  "legal.providedUnder": "Az itt közzétett adatok licence:",
  "legal.attribution": "A forrás megjelölése kötelező.",
  "legal.noCommercial": "A kereskedelmi felhasználás nem megengedett.",
  "legal.noModified": "A módosított továbbterjesztés nem megengedett.",
  "legal.shareAlike": "A származtatott adatoknak ugyanazt a licencet kell megtartaniuk.",
  "legal.noLicence":
    "Nincs kifejezett adatlicenc megadva — eltérő rendelkezés hiányában minden jog az üzemeltetőé.",
  "legal.operatorTerms": "Az üzemeltető feltételei",
  "legal.additionalTerms": "Az üzemeltető további feltételeket tesz közzé:",
  "legal.platform": "Platform",
  "legal.hosted":
    "A Simitless ad neki otthont. A platform az üzemeltető nevében tárolja az adatokat, és nem támaszt rájuk jogigényt.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menü",
  "shell.closeMenu": "Menü bezárása",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} ({field} mezőben)",
  "presence.reading": "{name} (olvas)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Alapértelmezett nézet",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Az Ön adatai",
  "portal.download": "Másolat letöltése",
  "portal.eraseMe": "Hozzáférésem törlése",
  "portal.eraseConfirm":
    "Eltávolítja a hozzáférését ehhez az alkalmazáshoz? Az Ön által beküldött rekordok az alkalmazás tulajdonosánál maradnak, de többé nem kapcsolódnak a fiókjához.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "{org} tagjai",
  "portal.orgAdmin": "rendszergazda",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Adja meg a hitelesítő alkalmazás hat számjegyű kódját.",
  "auth.twoFactorCode": "Hat számjegyű kód",
  "auth.twoFactorVerify": "Ellenőrzés",
  "auth.twoFactorHint": "Elveszett a telefonja? Adja meg helyette az egyik helyreállítási kódját.",
  "auth.twoFactorBad": "A kódot nem fogadtuk el.",
  "account.twoFactor": "Kétlépcsős azonosítás",
  "account.twoFactorBody":
    "Bejelentkezéskor a jelszó mellett kérjen kódot a hitelesítő alkalmazásból.",
  "account.twoFactorEnabled": "A kétlépcsős azonosítás be van kapcsolva.",
  "account.twoFactorTurnOn": "Kétlépcsős azonosítás bekapcsolása",
  "account.twoFactorTurnOff": "Kétlépcsős azonosítás kikapcsolása",
  "account.twoFactorScan":
    "Olvassa be ezt a hitelesítő alkalmazásban, vagy illessze be oda a címet, majd erősítse meg a megjelenő kóddal.",
  "account.twoFactorCode": "Hat számjegyű kód",
  "account.twoFactorConfirm": "Kód megerősítése",
  "account.twoFactorCodesTitle": "Helyreállítási kódok",
  "account.twoFactorCodesBody":
    "Tartsa ezeket biztonságos helyen. Mindegyik egyszer jelentkezteti be, ha elveszíti a telefonját, és csak most jelennek meg.",
  "account.twoFactorOn": "A kétlépcsős azonosítás mostantól be van kapcsolva.",
  "account.twoFactorOff": "A kétlépcsős azonosítás mostantól ki van kapcsolva.",
  "account.twoFactorFailed": "A jelszót nem fogadtuk el.",
  "account.twoFactorBadCode": "A kódot nem fogadtuk el.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Belépési kulcsok",
  "account.passkeysBody":
    "Jelentkezzen be ujjlenyomattal, arccal vagy biztonsági kulccsal. A belépési kulcsot nem lehet adathalászattal megszerezni: a böngésző ellenőrzi az oldalt, mielőtt használná.",
  "account.passkeyName": "Adjon nevet ennek a kulcsnak",
  "account.passkeyAdd": "Belépési kulcs hozzáadása",
  "account.passkeyAdded": "Belépési kulcs hozzáadva.",
  "account.passkeyFailed": "Ezt a belépési kulcsot nem sikerült hozzáadni.",
  "account.passkeyRemove": "Eltávolítás",
  "account.passkeyNone": "Még nincs belépési kulcs.",
  "account.passkeySynced": "szinkronizált",
  "account.passkeyThisDevice": "csak ezen az eszközön",
  "account.passkeyUnnamed": "Névtelen belépési kulcs",
  "account.passkeyOnlyOne":
    "Ez az egyetlen belépési kulcsa. Vegyen fel egy másikat egy másik eszközön — az egyetlen eszközön élő kulcs elvész vele együtt.",
  "auth.passkeySignIn": "Bejelentkezés belépési kulccsal",
  "auth.passkeyFailed": "Ez a belépési kulcs nem jelentkeztette be.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Erősítse meg, hogy Ön az",
  "stepUp.body":
    "Ez egyszerre sok adatot ad ki, ezért újra megkérdezzük. A válasza {minutes} percig érvényes.",
  "stepUp.confirm": "Megerősítés",
  "stepUp.cancel": "Mégse",
  "stepUp.failed": "Ezt nem fogadtuk el.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Eszközök",
  "account.devicesBody":
    "Böngészők, amelyekből ez a fiók bejelentkezett. Új esetén e-mail megy ki, így megtudja, ha valaki más használja a jelszavát. Egy böngésző elfelejtése azt jelenti, hogy a következő bejelentkezés onnan újnak számít.",
  "account.deviceForget": "Elfelejtés",
  "account.deviceNone": "Még nincs rögzített eszköz.",
  "account.deviceUnknownNetwork": "ismeretlen hálózat",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Ellenőrzés az identitásszolgáltatóval",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "A módosítás nem mentődött el — a kiszolgáló nem érhető el. Ellenőrizze a kapcsolatot, és próbálja újra.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Még nincs elküldve — úgy tűnik, nincs kapcsolat. Elküldjük, amint a kapcsolat visszatér; hagyja nyitva ezt a lapot.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Rekord kijelölése",
  "data.selectAllRows": "Az oldal összes rekordjának kijelölése",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Tábla neve",
  "schema.fieldKindLabel": "Mező típusa",
  "schema.connectorKindLabel": "Csatlakozó típusa",
  "schema.mapToFieldLabel": "A mező, amelyre ez a kulcs mutat",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Munkaterület neve",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Ennek a tagnak a szerepköre",
  "members.roleForInviteLabel": "A meghívott személy szerepköre",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Ezen az eszközön tárolva",
  "capture.notRecordsYet":
    "Kapcsolat nélkül rögzítve. Ezek addig nem rekordok, amíg a kiszolgáló el nem fogadja őket.",
  "capture.waiting": "{count} vár elküldésre.",
  "capture.refused": "{count} nem lett elfogadva",
  "capture.retry": "Újrapróbálkozás",
  "capture.discard": "Elvetés",
  "capture.taken": "Ezen az eszközön tárolva — elküldjük, amint újra online lesz.",
  "capture.unavailable": "Ez a böngésző nem tud offline tárolni, ezért a mentéshez kapcsolat kell.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Hol jár",
  "app.tablesNav": "Az alkalmazás adattípusai",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Műveletek",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Ez megváltoztatja, hová mennek a bejelentkezések és a jelszó-visszaállítások, ezért előbb újra megkérdezzük. A válaszod {minutes} percig érvényes.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Nem találjuk ezt az oldalt",
  "notFound.body":
    "Lehet, hogy elírta a címet, az oldalt átnevezték vagy eltávolították, vagy nincs hozzáférése.",
  "notFound.home": "Ugrás a munkaterületeimhez",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Alkalmazás szerkesztése",
  "build.done": "Szerkesztés befejezése",
  "build.banner":
    "Ön most szerkeszti ezt az alkalmazást. Akik csak használják, nem látják ezeket a vezérlőket.",
  "app.nothingYet": "Itt még semmi sincs beállítva.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Leírás — a mező neve alatt jelenik meg",
  "schema.fieldUnit": "Mértékegység (kg, €, h)",
  "schema.fieldHelp": "Súgó — hosszabb útmutatás, a beviteli mező alatt",
  "schema.fieldDefault": "Alapértelmezett érték az új rekordokhoz",
  "schema.moveEarlier": "Előrébb",
  "schema.moveLater": "Hátrébb",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "A módosítások menet közben mentődnek.",
  "autosave.pending": "Mentés hamarosan…",
  "autosave.saving": "Mentés…",
  "autosave.saved": "Minden módosítás mentve.",
  "autosave.failed": "Még nincs mentve.",
  "autosave.done": "Kész",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Megjelenítés",
  "data.moreActions": "További műveletek ehhez a rekordhoz",
  "data.confirmDeleteRecord": "Törli ezt a rekordot?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Szélesség az űrlapon",
  "schema.widthHalf": "A sor fele",
  "schema.widthFull": "A teljes sor",
  "schema.widthThird": "A sor harmada",
  "schema.fieldSection": "Új szakasz kezdése itt, ezzel a címmel",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Új lap kezdése itt, ezzel a címmel",
  "schema.hideLabel": "Név elrejtése az űrlapon",
  "form.tabHasError": "Ezen a lapon valami figyelmet igényel",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Rögzített érték",
  "schema.defaultNone": "Nincs alapértelmezett érték",
  "schema.defaultToday": "A rekord létrehozásának napja",
  "schema.defaultYesterday": "Az előző nap",
  "schema.defaultTomorrow": "A következő nap",
  "schema.defaultNow": "A rekord létrehozásának pillanata",
  "schema.defaultCurrentUser": "Aki a rekordot létrehozza",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Fél óra, a rekord létrehozásától kezdve",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Időzóna",
  "wsSettings.zoneUnset": "Nincs beállítva (UTC-ként értelmezve)",
  "wsSettings.defaultZoneHint":
    "Kinek a naptárát jelenti a „ma”, amikor senki sem ül a képernyő előtt: munkafolyamat, webhook, mentett szabály. A dátumokat és időpontokat mindenki továbbra is a saját időzónájában látja.",
  "wsSettings.useMyZone": "A sajátom használata ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Egyéni domainek",
  "domains.intro":
    "Nyissa meg ezt a saját címéről. Adjon hozzá egy domaint, igazolja, hogy az Öné (DNS TXT rekorddal vagy a webhelyen elhelyezett fájllal), majd irányítsa erre a platformra.",
  "domains.failed": "Az ellenőrzés sikertelen",
  "domains.wholeWorkspace": "A teljes munkaterület",
  "domains.appGone": "egy már nem létező alkalmazás",
  "domains.opens": "Megnyitja",
  "domains.verified": "ellenőrizve",
  "domains.failing": "az ellenőrzés sikertelen",
  "domains.failingUntil": "az ellenőrzés sikertelen, {days} nap múlva lejár",
  "domains.expired": "lejárt",
  "domains.pending": "függőben",
  "domains.recheck": "Újraellenőrzés",
  "domains.verify": "Ellenőrzés",
  "domains.remove": "Eltávolítás",
  "domains.dnsRecord": "DNS TXT rekord",
  "domains.orHttp": "vagy szolgálja ki ezt az értéket egyszerű szövegként itt:",
  "domains.lastCheck": "Utolsó ellenőrzés: {error}",
  "domains.name": "Domainnév",
  "domains.add": "Domain hozzáadása",

  // The zone a schedule is read in (#390)
  "schedule.zone": "{zone} szerinti idő alapján fut",
  "schedule.zoneUnset": "UTC szerint fut: ehhez a munkaterülethez nincs időzóna beállítva",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Hagyja meg ezt a rekordot. A domaint minden nap újra ellenőrizzük, és ez az a bizonyíték, amely akkor is működik, amikor a domain már ide mutat.",
  "domains.httpUntil": "A fájl csak addig működik, amíg a domain nem ide mutat.",
  "domains.pointHere": "Irányítsa ide:",
  "domains.pointApex":
    "Aldomain nélküli domain (example.com) esetén, ahol a CNAME nem megengedett, használjon ALIAS vagy ANAME rekordot a következőre: {target}, vagy A rekordot annak címére.",
  "domains.verifiedKeep": "Tartsa meg a TXT rekordot, amelyet naponta ellenőrzünk:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "él",
  "domains.notReaching": "még nem ide mutat",
  "domains.reachHint":
    "Ez a név az Öné, de ez az oldal még nem válaszol rajta. Adja hozzá az alábbi rekordot, majd ellenőrizze újra. Egy új rekord nem mindenhol látszik azonnal.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "A fiókját a(z) {platform} címen kezelheti",
  "confined.body":
    "A(z) {domain} egyetlen munkaterület címe. Az itteni bejelentkezés azt a munkaterületet nyitja meg, és semmi mást. A jelszava, a kétlépcsős ellenőrzés, az értesítések és a többi munkaterület a(z) {platform} címen található.",
  "confined.open": "Fiókom megnyitása itt: {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Bejelentkezés a(z) {platform} oldalon keresztül",
  "handover.doorHint":
    "Azonosítókulcshoz vagy a szervezete bejelentkezéséhez, vagy ha ott már be van jelentkezve.",
  "handover.failed": "Ezt a bejelentkezést nem sikerült befejezni. Próbálja újra.",
  "handover.signInFor": "Jelentkezzen be a folytatáshoz: {domain}",
  "handover.askTitle": "Bejelentkezik ide: {domain}?",
  "handover.askBody":
    "A(z) {domain} oldalt egyik ügyfelünk üzemelteti. Ha folytatja, {email} néven fogja ismerni Önt.",
  "handover.continue": "Folytatás mint {email}",
  "handover.cancel": "Ne jelentkezzen be oda",
  "handover.working": "Bejelentkezés ide: {domain}…",
  "handover.unknownDomain":
    "A(z) {domain} nem általunk kiszolgált oldal, így nincs mibe bejelentkezni.",
  "handover.incomplete":
    "Ez a hivatkozás hiányos. Térjen vissza arra az oldalra, ahonnan jött, és válassza újra a bejelentkezést.",
  "handover.error":
    "Nem sikerült bejelentkeztetni ide: {domain}. Térjen vissza oda, és próbálja újra.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "A(z) {platform} oldalon jelentkezik be vagy hoz létre fiókot, és azonnal visszakerül ide.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Az új jelszót a(z) {platform} oldalon lehet beállítani, nem itt.",
  "auth.resetElsewhereLink": "Folytatás a(z) {platform} oldalon",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Előtte ellenőriznünk kell, hogy még mindig Ön az. Ez a(z) {platform} oldalon történik, és azonnal visszakerül ide.",
  "stepUp.elsewhereContinue": "Folytatás a(z) {platform} oldalon",
  "handover.proofTitle": "Erősítse meg, hogy Ön az, a(z) {domain} számára",
  "handover.proofBody":
    "A(z) {domain} arra kért minket, hogy ellenőrizzük, még mindig Ön az, mielőtt átadna valamit. A megerősítés után azonnal visszakerül oda.",
  "handover.proofButton": "Erősítse meg, hogy Ön az",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Nincs hozzáférés ehhez: {app}",
  "portal.noAccessBody": "{email} néven van bejelentkezve. Ez a fiók itt nem kapott hozzáférést.",
  "portal.noAccessHint":
    "Ha másik címmel kapott hozzáférést, jelentkezzen ki, és jelentkezzen be azzal.",
  "portal.useAnotherAccount": "Kijelentkezés és másik fiók használata",

  // B138 — a portal that could not be read
  "portal.loadFailed":
    "Az oldalt nem sikerült betölteni. Ellenőrizze a kapcsolatot, és próbálja újra.",
  "portal.retry": "Újrapróbálás",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "ezen keresztül: {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Ez a meghívó a(z) {email} címre szól. A belépéshez jelentkezzen be ezzel a címmel.",
  "portal.noAccessUnconfirmed":
    "Ezt a címet még nem erősítették meg. Ha meghívást kapott ide, előbb erősítse meg: ehhez elég a címre e-mailben küldött hivatkozással bejelentkezni.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Személyek meghívása",
  "portalInvite.noPortal":
    "Személyek meghívásához előbb jelenítsen meg egy táblát a portálon: a tábla beállításaiban jelölje be „a portálon látható” lehetőséget.",
  "portalInvite.addressesLabel": "Meghívandó e-mail-címek",
  "portalInvite.addressesPlaceholder":
    "E-mail-címek — soronként egy, vagy vesszővel elválasztva, egyszerre legfeljebb {max}",
  "portalInvite.orgLabel": "A meghívottak szervezete",
  "portalInvite.noOrg": "nincs szervezet",
  "portalInvite.roleLabel": "Szerepkör a szervezetben",
  "portalInvite.roleAdmin": "a szervezet rendszergazdája",
  "portalInvite.resultMailed":
    "Meghívva: {count}. A portál címét mindegyiküknek elküldjük e-mailben.",
  "portalInvite.resultNotMailed": "Meghívva: {count}. Nem ment ki e-mail.",
  "portalInvite.resultAlready": "Már meghívva: {list}.",
  "portalInvite.resultHasAccess": "Már van hozzáférése: {list}.",
  "portalInvite.resultInvalid": "Nem e-mail-cím: {list}.",
  "portalInvite.addressMail": "A meghívottak itt jelentkeznek be:",
  "portalInvite.addressNoMail":
    "Ez a kiszolgáló nem küld e-mailt. Kérje meg a meghívottakat, hogy a meghívott címmel jelentkezzenek be itt:",
  "portalInvite.copied": "Másolva ✓",
  "portalInvite.pendingTitle": "Meghívva, még nem jelentkezett be ({count})",
  "portalInvite.emailedOn": "e-mail elküldve: {date}",
  "portalInvite.notEmailed": "nem ment ki e-mail",
  "portalInvite.send": "E-mail küldése",
  "portalInvite.sendAgain": "Újraküldés",
  "portalInvite.revokeConfirm": "Visszavonja {email} meghívóját?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Utolsó frissítés: {date}",
  "stamp.title": "Telepítve: {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "„{name}” automatizálás",
  "history.byDeletedAutomation": "egy törölt automatizálás",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "„{name}” adatcsatlakozó",
  "history.byDeletedConnector": "egy törölt adatcsatlakozó",
  "history.byWebhook": "bejövő webhook",
  "history.byForm": "nyilvános létrehozási hivatkozás",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Fiók nélkül próbálod a Simitlesst. Minden, amit itt létrehozol, megmarad, amint létrehozol egy fiókot.",
  "guest.keep": "Munkám megtartása",
  "guest.signOutConfirm":
    "Még nem hoztál létre fiókot. Ha kijelentkezel, nem tudsz visszatérni ehhez a munkaterülethez. Mégis kijelentkezel?",

  // B168: a record's timeline
  "timeline.title": "Idővonal",
  "timeline.all": "Minden",
  "timeline.changes": "Módosítások",
  "timeline.comments": "Hozzászólások",
  "timeline.emails": "E-mailek",
  "timeline.related": "Kapcsolt rekordok",
  "timeline.created": "Rekord létrehozva",
  "timeline.changed": "Rekord módosítva",
  "timeline.restored": "Korábbi változat visszaállítva",
  "timeline.emptied": "kiürítve",
  "timeline.emailTo": "E-mail ide: {address}",
  "timeline.emailHidden":
    "E-mail erről a rekordról. A szövege nem látható, mert Ön elől rejtett mezőt idézhet.",
  "timeline.emailFailed": "Nem lett elküldve",
  "timeline.emailLogged": "Nem lett elküldve: nincs beállítva levelezőszerver",
  "timeline.earlier": "Korábbiak megjelenítése",
  "timeline.empty": "Még nincs itt semmi.",
  "schema.timelineDate": "Dátum más rekordok idővonalán",
  "schema.timelineAdded": "amikor a rekord létrejött",
  "schema.timelineNever": "ne jelenjenek meg ott",
  "schema.timelineHint":
    "E tábla rekordja megjelenik minden olyan rekord idővonalán, amelyhez kapcsolódik vagy amely alá tartozik.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Mindkét oldal egyeztetése",
  "twoWay.intro":
    "Az itteni változások bekerülnek a szolgáltatásba, az ottaniak pedig ide. Az egyik oldalon törölt rekord a másikon megmarad.",
  "twoWay.field": "Mező",
  "twoWay.column": "Oszlop a szolgáltatásban",
  "twoWay.direction": "Melyik irányba",
  "twoWay.off": "Nincs egyeztetve",
  "twoWay.both": "Mindkét irányba",
  "twoWay.in": "Csak behozva",
  "twoWay.out": "Csak elküldve",
  "twoWay.match": "A rekordok azonosak, ha ez megegyezik",
  "twoWay.prefer": "Ha mindkét oldal ugyanazt a mezőt módosította",
  "twoWay.preferThere": "A szolgáltatás értéke marad",
  "twoWay.preferHere": "Az itteni érték marad",
  "twoWay.save": "Mentés",
  "twoWay.preview": "Mit tenne egy szinkronizálás",
  "twoWay.stop": "Csak rekordok behozása",
  "twoWay.wouldDo": "Még semmi sem íródott. Egy szinkronizálás ezt tenné:",
  "twoWay.nothing": "A két oldal már megegyezik",
  "twoWay.inserted": "Ide felvéve: {count}",
  "twoWay.updated": "Itt módosítva: {count}",
  "twoWay.sentNew": "A szolgáltatásba felvéve: {count}",
  "twoWay.sentChanged": "A szolgáltatásban módosítva: {count}",
  "twoWay.conflicts": "Mindkét oldalon módosított mezők: {count}",
  "twoWay.gone": "Az egyik oldalon törölve, a másikon megtartva: {count}",
  "twoWay.unclear": "Kihagyva, mert az azonosító mező üres vagy többször szerepel: {count}",
  "twoWay.waiting": "A következő szinkronizálásra marad: {count}",
  "twoWay.failed": "Elutasítva: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Adatok",
  "recordPage.numbers": "Kulcsszámok",
  "recordPage.timeline": "Idővonal",
  "recordPage.comments": "Megjegyzések",
  "recordPage.history": "Előzmények",
  "recordPage.links": "Hivatkozó rekordok",
  "recordPage.none": "Még nincs itt semmi.",
  "recordPage.add": "Hozzáadás",
  "recordPage.all": "Mind a(z) {count} megjelenítése",
  "recordPage.fewer": "Kevesebb megjelenítése",
  "recordPage.arrange": "Oldal elrendezése",
  "recordPage.columns": "Hasábok",
  "recordPage.column": "{number}. hasáb",
  "recordPage.top": "Felül, teljes szélességben",
  "recordPage.narrow": "Keskeny",
  "recordPage.wide": "Széles",
  "recordPage.addBlock": "Blokk hozzáadása…",
  "recordPage.blockTitle": "A blokk címe",
  "recordPage.place": "{name} helye",
  "recordPage.up": "{name} feljebb",
  "recordPage.down": "{name} lejjebb",
  "recordPage.remove": "{name} eltávolítása",
  "recordPage.folded": "Kezdetben becsukva",
  "recordPage.chooseFields": "Mezők",
  "recordPage.restHint":
    "Ne jelöljön be semmit, ha minden olyan mezőt látni szeretne, amelyet más blokk nem mutat.",
  "recordPage.firstHint": "Ne jelöljön be semmit az első négy megjelenítéséhez.",
  "recordPage.order": "{name} sorrendje",
  "recordPage.newest": "Szokásos sorrend",
  "recordPage.save": "Oldal mentése",
  "recordPage.cancel": "Mégse",
  "recordPage.standard": "Vissza az alapértelmezett oldalhoz",
  "data.compact": "Tömör sorok",

  // B179 — issued records
  "issue.button": "Kiállítás",
  "issue.confirm": "Kiállítom",
  "issue.draft": "Piszkozat. A számot kiállításkor kapja.",
  "issue.warning":
    "Megkapja a következő számot, és többé nem módosítható és nem törölhető. A hibát ezután egy másik bizonylat javítja, például egy jóváíró számla.",
  "issue.done": "Kiállítva, száma: {number}. A tartalma többé nem változhat.",
  "issue.rule": "Kiállított bizonylatok",
  "issue.ruleHelp": "Súgó a kiállított bizonylatokhoz",
  "issue.ruleProse":
    "Számlákhoz, jóváírásokhoz és mindenhez, ami számot kap, majd rögzül. A kiállított bizonylat hézag nélkül kapja a következő számot. Ezután csak az itt bejelölt mezők változhatnak, és nem törölhető. Képletei megtartják az értéküket.",
  "issue.numberIn": "Szám mezője",
  "issue.never": "a rekordokat nem állítjuk ki",
  "issue.dateIn": "dátum mezője",
  "issue.prefix": "így kezdődik:",
  "issue.digits": "számjegy",
  "issue.first": "első szám",
  "issue.open": "Utána is változhat",
  "recordPage.copies": "Átkerül az újba",

  "issue.unnumbered": "Piszkozat",
  // B180 — themes
  "theme.title": "Téma",
  "theme.hint": "Hogyan néz ki az alkalmazás mindenhol, ahol látható.",
  "theme.choose": "Téma választása",
  "theme.close": "Bezárás",
  "theme.build": "Igazítsa a saját ízléséhez",
  "theme.buildClose": "Beállítások elrejtése",
  "theme.remove": "Téma nélkül",
  "theme.onlyYou": "Mentésig csak Ön látja ezt.",
  "theme.save": "Téma mentése",
  "theme.cancel": "Mégse",
  "theme.inLight": "Világos módban",
  "theme.inDark": "Sötét módban",
  "theme.colours": "Színek",
  "theme.main": "Fő szín",
  "theme.accent": "Második szín",
  "theme.page": "Oldal háttere",
  "theme.panel": "Panelek",
  "theme.text": "Szöveg",
  "theme.readable":
    "A szöveg és a hivatkozások sötétebbek lesznek, ahol nem lennének olvashatók. A sötét mód ezekből a színekből készül.",
  "theme.lightened": "A háttérnek világosnak kell lennie, ezért ez világosabb lett.",
  "theme.borders": "Szegélyek",
  "theme.border": "Vonalak",
  "theme.border.none": "Nincs",
  "theme.border.light": "Halvány",
  "theme.border.strong": "Erős",
  "theme.borderWidth": "Vastagság",
  "theme.borderWidth.thin": "Vékony",
  "theme.borderWidth.thick": "Vastag",
  "theme.ownBorderColor": "Saját szín",
  "theme.borderColor": "Szegély színe",
  "theme.shapes": "Formák",
  "theme.corners": "Sarkok",
  "theme.corners.square": "Szögletes",
  "theme.corners.slight": "Enyhén kerek",
  "theme.corners.normal": "Normál",
  "theme.corners.round": "Nagyon kerek",
  "theme.depth": "Mélység",
  "theme.depth.flat": "Lapos",
  "theme.depth.soft": "Lágy árnyékok",
  "theme.depth.deep": "Mély árnyékok",
  "theme.spacing": "Térköz",
  "theme.spacing.compact": "Tömör",
  "theme.spacing.normal": "Normál",
  "theme.spacing.roomy": "Tágas",
  "theme.letters": "Betűk",
  "theme.fontText": "Szöveg betűtípusa",
  "theme.fontTitle": "Címek betűtípusa",
  "theme.font.system": "Az olvasó sajátja",
  "theme.font.serif": "Talpas",
  "theme.font.mono": "Írógép",
  "theme.size": "Méret",
  "theme.size.small": "Kicsi",
  "theme.size.normal": "Normál",
  "theme.size.large": "Nagy",
  "theme.sampleTitle": "Ügyfelek",
  "theme.sampleText": "Látogatás kedden",
  "theme.sampleNote": "Ma módosítva",
  "theme.sampleButton": "Hozzáadás",
  "theme.sampleTag": "Új",
};
