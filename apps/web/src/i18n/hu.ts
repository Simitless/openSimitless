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
};
