import type { TranslationKey } from "./en";

/** Finnish UI strings. */
export const fi: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Kirjaudu ulos",
  "shell.loading": "Ladataan…",
  "shell.notifications": "Ilmoitukset",
  "shell.markAllRead": "Merkitse kaikki luetuiksi",
  "shell.noNotifications": "Ei ilmoituksia.",

  "auth.signInTitle": "Kirjaudu tilillesi",
  "auth.signUpTitle": "Luo tilisi",
  "auth.forgotTitle": "Nollaa salasanasi",
  "auth.name": "Nimi",
  "auth.email": "Sähköposti",
  "auth.password": "Salasana (väh. 8 merkkiä)",
  "auth.signIn": "Kirjaudu",
  "auth.signUp": "Luo tili",
  "auth.sendResetLink": "Lähetä nollauslinkki",
  "auth.resetSent": "Jos osoitteella on tili, linkki on matkalla.",
  "auth.toSignUp": "Ei vielä tiliä? Luo sellainen",
  "auth.toSignIn": "Onko sinulla jo tili? Kirjaudu",
  "auth.forgotLink": "Unohditko salasanasi?",
  "auth.newPasswordTitle": "Valitse uusi salasana",
  "auth.newPassword": "Uusi salasana (väh. 8 merkkiä)",
  "auth.setNewPassword": "Tallenna uusi salasana",
  "auth.resetDone": "Salasanasi on päivitetty. Voit nyt kirjautua.",
  "auth.goToSignIn": "Kirjautumiseen",
  "auth.invalidResetLink": "Tämä linkki on virheellinen tai puutteellinen.",

  "workspaces.title": "Työtilasi",
  "workspaces.newPlaceholder": "Uuden työtilan nimi",
  "workspaces.create": "Luo",
  "workspaces.welcomeTitle": "Tervetuloa Simitlessiin!",
  "workspaces.welcomeBody":
    "Työtila kokoaa sovelluksesi, niiden tiedot ja ihmiset, joiden kanssa jaat ne. Luo ensimmäinen työtilasi — voit nimetä sen uudelleen milloin tahansa.",

  "workspace.apps": "sovellukset",
  "workspace.settings": "Asetukset",
  "workspace.noApps": "Ei vielä sovelluksia — luo yksi alta.",
  "workspace.searchApps": "Hae sovelluksia…",
  "workspace.allLabels": "Kaikki",
  "workspace.noAppsMatch": "Ei osumia.",
  "workspace.newAppPlaceholder": "Uuden sovelluksen nimi",
  "workspace.create": "Luo",

  "members.title": "Jäsenet",
  "members.you": "(sinä)",
  "members.online": "paikalla",
  "members.offline": "poissa",
  "members.leave": "Poistu",
  "members.remove": "Poista",
  "members.leaveConfirm": "Poistutaanko tästä työtilasta?",
  "members.removeConfirm": "Poistetaanko {name} työtilasta?",
  "members.pending": "Odottavat kutsut",
  "members.revoke": "Peru",
  "members.invite": "Kutsu",
  "members.role.viewer": "lukija",
  "members.role.member": "jäsen",
  "members.role.admin": "ylläpitäjä",
  "members.role.owner": "omistaja",

  "wsSettings.title": "Työtilan asetukset",
  "wsSettings.general": "Yleiset",
  "wsSettings.rename": "Nimeä uudelleen",
  "wsSettings.saved": "Tallennettu.",
  "wsSettings.profile": "Profiili",
  "wsSettings.postalAddress": "Ensisijainen postiosoite",
  "wsSettings.website": "Verkkosivun osoite",
  "wsSettings.supportContact": "Tukiyhteystieto",
  "wsSettings.defaultLanguage": "Oletuskieli",
  "wsSettings.saveProfile": "Tallenna profiili",
  "wsSettings.yourRole": "Roolisi:",
  "wsSettings.danger": "Vaaravyöhyke",
  "wsSettings.dangerBody":
    "Työtilan poistaminen hävittää pysyvästi kaikki sen sovellukset, tietueet ja historian.",
  "wsSettings.delete": "Poista tämä työtila",
  "wsSettings.deleteConfirm": "Poistetaanko ”{name}” ja KAIKKI sen tiedot? Tätä ei voi perua.",
  "wsSettings.notFound": "Työtilaa ei löytynyt.",

  "account.title": "Tilin asetukset",
  "account.profile": "Profiili",
  "account.saveName": "Tallenna nimi",
  "account.nameSaved": "Nimi päivitetty.",
  "account.email": "Sähköposti",
  "account.verified": "vahvistettu",
  "account.notVerified": "vahvistamaton",
  "account.resendVerification": "Lähetä vahvistusviesti uudelleen",
  "account.verificationSent": "Vahvistusviesti lähetetty.",
  "account.changePassword": "Vaihda salasana",
  "account.currentPassword": "Nykyinen salasana",
  "account.passwordChanged": "Salasana vaihdettu. Muut istunnot kirjattiin ulos.",

  "breadcrumbs.appMenu": "Sovellusvalikko",
  "app.dashboards": "Koontinäytöt",
  "app.workflows": "Automaatiot",
  "app.newTablePlaceholder": "Uuden tietotyypin nimi",
  "app.addTable": "Lisää tietotyyppi",
  "app.noTables": "Ei vielä tietotyyppejä — lisää yksi määrittääksesi tietosi.",
  "app.schema": "Rakenne",
  "app.import": "Tuo",
  "app.export": "Vie CSV",

  // M60 P1: notebook pages
  "app.pages": "Sivut",
  "app.newPage": "Uusi sivu",
  "app.noPages": "Ei vielä sivuja.",
  "page.title": "Otsikko",
  "page.untitled": "Nimetön",
  "page.body": "Sisältö",
  "page.addSubpage": "+ Lisää alisivu",
  "page.subpages": "Alisivut",
  "page.delete": "Poista sivu",
  "page.deleteConfirm": "Poistetaanko tämä sivu ja sen alisivut?",
  "page.back": "Takaisin sovellukseen",

  "entry.edit": "Muokkaa",
  "entry.cancelEdit": "Peru muokkaus",
  "entry.delete": "Poista",
  "entry.save": "Tallenna",
  "entry.cancel": "Peruuta",
  "entry.history": "Historia",
  "entry.noHistory": "Ei kirjattuja muutoksia.",
  "entry.restore": "Palauta tämä versio",
  "entry.referencedBy": "Viittaukset",
  "entry.noFields": "Ei kenttiä.",
  "entry.notFound": "Tietuetta ei löytynyt.",
  "entry.lockWarning":
    "Joku muu muokkaa tätä tietuetta juuri nyt — tallentaminen voi ylikirjoittaa hänen muutoksensa.",
  "entry.duplicate": "Monista",
  "entry.close": "Sulje",
  "entry.fullScreen": "Koko näyttö",

  "tour.title": "Pikakierros",
  "tour.step1": "Taulut ja kentät asuvat Rakenne-paneelissa — suunnittele tietosi siellä.",
  "tour.step2": "Tietueet näkyvät keskellä: lisää, hae, suodata ja vaihda näkymää.",
  "tour.step3": "Koontinäytöt havainnollistavat tietosi; automaatiot laittavat ne töihin.",
  "tour.step4": "Kutsu työkavereita työtilan sivulta — roolit määräävät oikeudet.",
  "tour.done": "Selvä",

  "theme.toggle": "Teema",
  "theme.light": "Vaalea",
  "theme.dark": "Tumma",
  "theme.system": "Järjestelmä",
  "lang.label": "Kieli",
  "lang.suggest": "Jatketaanko kielellä {language}?",
  "lang.switch": "Vaihda",
  "lang.keep": "Ei kiitos",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Kokeile ilman tiliä",
  "auth.acceptTermsPrefix": "Hyväksyn",
  "auth.termsOfService": "käyttöehdot",
  "auth.andThe": "ja",
  "auth.privacyPolicy": "tietosuojakäytännön",
  "account.claimTitle": "Lunasta tilisi",
  "account.claimBody":
    "Käytät vierastiliä. Lisää sähköposti ja salasana säilyttääksesi tietosi ja kirjautuaksesi mistä tahansa.",
  "account.claim": "Luo tilini",

  // AI assistant (M35)
  "ai.buildTitle": "Rakenna tekoälyllä",
  "ai.promptPlaceholder": "Kuvaile tarvitsemasi sovellus — taulut, kentät, suhteet…",
  "ai.generate": "Luo",
  "ai.generating": "Miettii…",
  "ai.previewTitle": "Ehdotettu sovellus",
  "ai.previewHint": "mitään ei ole vielä luotu — tarkista ensin rakenne",
  "ai.create": "Luo tämä sovellus",
  "ai.discard": "Hylkää",
  "ai.notConfigured": "Tekoälyä ei ole määritetty tälle työtilalle.",
  "ai.configureLink": "Määritä palveluntarjoaja työtilan asetuksissa.",
  "ai.askTitle": "Kysy tekoälyltä",
  "ai.askPlaceholder": "Kysy kysymys tämän taulun tietueista…",
  "ai.askButton": "Kysy",
  "ai.askRecords": "Perustuu {count} uusimpaan tietueeseen.",
  "ai.tierFree": "Vastauksen antoi ilmainen malli.",
  "ai.tierDegraded":
    "Tämän päivän tekoälykiintiö on käytetty — tämä vastaus tuli ilmaisesta mallista.",
  "ai.fields": "kenttää",
  "ai.settingsTitle": "Tekoälyn tarjoaja",
  "ai.provider": "Tarjoaja",
  "ai.model": "Malli",
  "ai.baseUrl": "Päätepisteen URL",
  "ai.apiKey": "API-avain (tyhjä säilyttää tallennetun)",
  "ai.save": "Tallenna",
  "ai.clear": "Poista määritys",
  "ai.configured": "Määritetty: {provider} — {model}",
  "ai.fromPlatform":
    "Tekoälyn tarjoaa tämä alusta ({model}) — mitään ei tarvitse määrittää. Lisää alle oma avaimesi käyttääksesi omaa palveluntarjoajaasi ja laskutustasi.",

  // Builder AI (M36)
  "ai.suggestFields": "Ehdota kenttiä",
  "ai.suggestNone": "Ei uusia ehdotuksia.",
  "ai.add": "Lisää",
  "ai.formulaTitle": "Kaava kuvauksesta",
  "ai.formulaPlaceholder": "esim. hinta 20 %:n ALV:lla, pyöristettynä 2 desimaaliin",
  "ai.formulaFieldName": "Uuden kentän nimi",
  "ai.addCalculation": "Lisää laskentakenttä",
  "ai.suggestMapping": "Ehdota vastaavuutta",
  "ai.draftTitle": "Luonnostele työnkulku tekoälyllä",
  "ai.draftPlaceholder": "esim. kun tietue luodaan, lähetä se webhookiini",
  "ai.draftButton": "Luonnos",
  "ai.draftCreated": "Luonnos luotiin pois käytöstä — tarkista ja ota käyttöön.",

  // Global search (M42)
  "search.title": "Haku",
  "search.placeholder": "Hae sovelluksia, tauluja ja tietueita…",
  "search.noResults": "Ei tuloksia.",
  "search.hint": "Kirjoita vähintään 2 merkkiä.",

  // UX shell (M43)
  "app.tables": "Tietotyypit",
  "app.appMenu": "Sovellus",
  "app.documents": "Asiakirjat",
  "app.email": "Sähköposti",
  "app.exportZip": "Vie (.zip)",
  "app.terms": "Käyttöehdot",
  "app.dataLicence": "Datalisenssi",

  // App main views (M44)
  "app.home": "Etusivu",

  // SaaS consent (B33)
  "terms.updated": "Ehtomme on päivitetty.",
  "terms.review": "Tarkista ehdot",
  "terms.accept": "Hyväksy",

  // Research consent (M37 phase 0)
  "research.title": "Tutkimus ja kehittäminen",
  "research.consent": "Auta parantamaan sovellusehdotuksia",
  "research.consentHint":
    "Jakaa rakentamasi rakenteen — tyyppien ja kenttien nimet ja niiden yhteydet — ei koskaan niiden sisältämiä tietoja.",
  "research.accountHint":
    "Koskee työtiloja, jotka luot tästä lähtien; olemassa olevat säilyttävät oman asetuksensa.",
  "research.unanswered": "Et ole vielä vastannut tähän.",
  "research.workspaceConsent": "Jaa tämän työtilan rakenne",
  "research.withdrawHint":
    "Poistaminen käytöstä lopettaa keräämisen ja poistaa sen, mitä tämä työtila on jo jakanut.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Tuo v1:stä",
  "importV1.working": "Tuodaan…",
  "importV1.done": "Tuotu {tables} taulua, {fields} kenttää ja {records} tietuetta.",
  "importV1.notCarried": "Mikä ei tullut mukana:",

  // Guest hand-over link (B38)
  "claim.title": "Ota tämä työ haltuusi",
  "claim.explainer":
    "Avustaja rakensi tämän sinulle. Se siirtyy tilillesi, kun otat sen — mitään ei jaeta takaisin.",
  "claim.accept": "Lisää tililleni",
  "claim.signInFirst": "Kirjaudu sisään tai luo tili alta ottaaksesi sen.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Liitännäiset",
  "plugins.hint":
    "Liitännäiset lisäävät kolmansien osapuolten rakentamia näkymiä. Niiden sivut toimivat jokaisen jäsenen selaimessa hiekkalaatikossa ja näkevät vain tietueet, jotka jäsen voi jo nähdä — asenna vain luotettavia lähteitä.",
  "plugins.empty": "Ei asennettuja liitännäisiä.",
  "plugins.install": "Asenna",
  "plugins.uninstall": "Poista asennus",
  "plugins.fetchFailed": "Manifestia ei voitu noutaa: {error}",
  "plugins.viewMissing": "Tämä näkymä on peräisin liitännäisestä, jota ei ole enää asennettu.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Jatka palvelulla {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Paikalla nyt: {names}",
  "presence.someone": "Joku muu",

  // Force-released field claims (B47)
  "locks.revoked": "ylläpitäjä vapautti",
  "locks.revokedDraft":
    "Tallentamaton muutoksesi kenttään {fields} hylättiin: ylläpitäjä vapautti kentän, jotta joku muu voi muokata sitä.",
  "locks.title": "Kuka työskentelee",
  "locks.hint":
    "Kentät, joita muokkaajat pitävät juuri nyt. Vapauttaminen hylkää pitäjän tallentamattoman muutoksen — käytä sitä, kun auki jätetty lomake estää muita.",
  "locks.none": "Kukaan ei pidä kenttää juuri nyt.",
  "locks.release": "Vapauta",
  "locks.expiresIn": "vanhenee {seconds}s kuluttua",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "taulukossa {table}",
  "locks.onRecord": "tietueella taulukossa {table}",
  "locks.releaseConfirm":
    "Vapautetaanko {field}? Kaikki käyttäjän {name} tallentamattomat muutokset kyseiseen kenttään hylätään.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "muokkaa tietueita",
  "plugins.catalogue": "Asennettavissa",
  "plugins.choose": "Valitse",
  "plugins.installed": "Asennettu",
  "plugins.about": "Lue lisää",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Hakemiston käyttäjähallinta (SCIM)",
  "scim.hint":
    "Anna hakemistosi lisätä ja poistaa tämän työtilan jäseniä automaattisesti. Hakemistosta poistaminen päättää jäsenyyden täällä — ei tiliä, joka voi kuulua muihin työtiloihin.",
  "scim.endpoint": "Anna hakemistollesi tämä URL-osoite:",
  "scim.empty": "Ei vielä hakemistoyhteyttä.",
  "scim.namePlaceholder": "Yhteyden nimi (esim. Entra, Okta)",
  "scim.create": "Luo tunniste",
  "scim.tokenOnce":
    "Tunniste yhteydelle {name}. Tämä on ainoa kerta, kun se näytetään — kopioi se nyt hakemistoosi.",
  "scim.provisionsAs": "lisää käyttäjät roolilla {role}",
  "scim.lastUsed": "viimeksi käytetty {when}",
  "scim.neverUsed": "ei vielä käytetty",
  "scim.revoke": "Kumoa",
  "scim.revokeConfirm":
    "Kumotaanko {name}? Hakemistosi ei enää voi lisätä tai poistaa jäseniä, ja nykyiset jäsenet jäävät.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Lataa tämä näkymä",
  "data.perspectiveSaveInto":
    "Nimeä uudelleen ja tallenna nykyiset suodattimet, järjestys ja näyttötapa tähän näkymään",
  "data.perspectiveDefault": "Oletusnäkymä",
  "data.perspectiveMakeDefault": "Aseta oletukseksi kaikille",
  "data.perspectiveSharedClickPrivate": "Jaettu työtilan kanssa — tee yksityiseksi napsauttamalla",
  "data.perspectiveShare": "Jaa kaikille työtilassa",
  "data.perspectivePublicLink": "Julkinen vain luku -linkki (kuka tahansa linkin haltija)",
  "data.perspectiveDelete": "Poista näkymä",
  "data.perspectiveMenu": "Näkymät — tallennetut näkymät tähän dataan",
  "data.perspectiveLabel": "Näkymä",
  "data.perspectiveNamePrompt": "Anna näkymälle nimi:",
  "data.displayAs": "Näytä muodossa",
  "data.viewTable": "Taulukko",
  "data.filterMenu": "Suodata — sisäkkäiset JA/TAI-ehdot",
  "data.filterClear": "Tyhjennä kaikki suodattimet",
  "data.issuesTitle": "Tietueet, joiden arvoa kenttä ei enää hyväksy",
  "data.issuesOnly": "Näytä vain nämä tietueet",
  "data.issuesStopOnly": "Lopeta vain tämän ongelman tietueiden näyttäminen",
  "data.fieldsSettings": "Kentät, asetukset ja käyttöoikeudet",
  "data.statsPanels": "Tilastopaneelit",
  "data.importExport": "Tuo / vie tietoja",
  "data.recalculate": "Laske tämän tietotyypin kaikki lasketut kentät uudelleen",
  "data.sharedView": "Jaettu näkymä",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Muokkaa paikan päällä napsauttamalla",
  "data.codePlaceholder": "Koodi…",
  "data.findByCode": "Etsi tietue koodin perusteella",
  "data.columnOptions": "Sarakkeen asetukset",
  "data.systemColumn": "Järjestelmäsarake",
  "data.pageFirst": "Ensimmäinen sivu",
  "data.pagePrevious": "Edellinen sivu",
  "data.pageNext": "Seuraava sivu",
  "data.pageLast": "Viimeinen sivu",
  "data.pageNumber": "Sivunumero",
  "data.rowsPerPage": "Rivejä sivulla",
  "data.searchPlaceholder": "Hae…",
  "data.groupBy": "Ryhmittele rivit kentän mukaan",
  "data.groupNone": "Ei ryhmittelyä",
  "data.toggleColumns": "Näytä / piilota sarakkeita",
  "data.sortBy": "Järjestä:",
  "data.sortToggleDirection": "Vaihda suuntaa",
  "data.sortRemove": "Poista",
  "data.sortAdd": "Lisää järjestyskenttä",
  "data.sortAddOption": "＋ lisää järjestys…",
  "data.editRowInPlace": "Muokkaa rivin kenttiä paikan päällä avaamatta tietuetta",
  "data.noFieldsYet": "Tässä taulukossa ei ole vielä kenttiä.",
  "data.addFirstField": "Lisää ensimmäinen kenttä",
  "data.needsSchemaAccess":
    "Jonkun, jolla on skeeman käyttöoikeus, on lisättävä kenttä ennen kuin tietoja voi syöttää.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Omat näkymäsi",
  "data.perspectivesNoneYet": "Ei vielä yhtään — tallenna nykyinen näkymä alta.",
  "data.perspectivesShared": "Jaettu työtilan kanssa",
  "data.perspectiveSaveCurrent": "Tallenna nykyinen näkymäksi…",
  "data.perspectiveDeleteConfirm": "Poistetaanko näkymä ”{name}”?",
  "data.clearFilters": "Tyhjennä suodattimet",
  "data.filter": "Suodata",
  "data.issuesHeading": "Arvot, joita kenttä ei enää hyväksy",
  "data.issuesRecordCount": "{count} tietue(tta)",
  "data.issuesPartial": "Laskettu ensimmäisistä {scanned} tietueesta — niitä voi olla enemmän.",
  "data.exportAs": "Vie {label}",
  "data.importFrom": "Tuo {label}",
  "data.recalculating": "Lasketaan uudelleen…",
  "data.recalculateProgress": "{updated}/{scanned} päivitetty",
  "data.recalculateAction": "Laske uudelleen",
  "data.newEntry": "Uusi tietue",
  "data.publicLink": "Julkinen linkki:",
  "data.copy": "Kopioi",
  "data.revoke": "Peruuta",
  "data.statsDescribingOne": "Kuvaillaan 1 valittua tietuetta.",
  "data.statsDescribingMany": "Kuvaillaan {count} valittua tietuetta.",
  "data.statsDescribingPartial":
    "Kuvaillaan {count} valitusta {total} tietueesta — loput ovat muilla sivuilla.",
  "data.statsDescribeAll": "Kuvaile kaikki",
  "data.statsNone": "Tässä tietotyypissä ei ole kenttiä, joilla on tilastoja.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Joku muu",
  "data.noMatch": "Ei osumaa",
  "data.save": "Tallenna",
  "data.cancel": "Peruuta",
  "data.metaCreated": "Luotu",
  "data.metaModified": "Muokattu",
  "data.sortAscending": "Järjestä nousevasti",
  "data.sortDescending": "Järjestä laskevasti",
  "data.sortClear": "Poista järjestys",
  "data.ungroup": "Poista ryhmittely",
  "data.groupByThisField": "Ryhmittele tämän kentän mukaan",
  "data.hideColumn": "Piilota sarake",
  "data.editField": "Muokkaa kenttää",
  "data.countResult": "tulos",
  "data.countResults": "tulosta",
  "data.countRecord": "tietue",
  "data.countRecords": "tietuetta",
  "data.pagePrefix": "Sivu",
  "data.pageOfTotal": "/ {total}",
  "data.rowOnPageSelected": "Tämän sivun 1 rivi on valittu.",
  "data.rowsOnPageSelected": "Tämän sivun {count} riviä on valittu.",
  "data.selectAllMatchingOne": "Valitse 1 vastaava tietue",
  "data.selectAllMatching": "Valitse kaikki {total} vastaavaa tietuetta",
  "data.selectAllCapped": "(rajattu ensimmäiseen {cap})",
  "data.search": "Hae",
  "data.groupByField": "Ryhmittele: {name}",
  "data.columns": "Sarakkeet",
  "data.columnsHidden": "{count} piilotettu",
  "data.columnsData": "Tiedot",
  "data.columnsMetadata": "Metatiedot",
  "data.columnsAll": "Kaikki",
  "data.columnsNone": "Ei mitään",
  "data.showRows": "Näytä",
  "data.perPage": "riviä sivulla",
  "data.sortClearAll": "tyhjennä",
  "data.openRecord": "Avaa",
  "data.viewRecord": "Näytä",
  "data.editRecord": "Muokkaa",
  "data.quickEdit": "Pikamuokkaus",
  "data.formAccordion": "Lomake",
  "data.formAccordionTitle":
    "Avaa koko muokkauslomake haitarina tämän rivin alle — kaikki kentät asiayhteydessään",
  "data.deleteRecord": "Poista",
  "data.noResultsFor": "Ei tuloksia haulle ”{query}”.",
  "data.noEntriesYet": "Ei vielä tietueita.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "Tunnus",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Ohje synkronointiaikataulusta",
  "schema.helpConnectorMatch": "Ohje liittimen vastaavuuskentästä",
  "schema.helpDeliveryMatch": "Ohje toimituksen vastaavuuskentästä",
  "schema.helpCommaDecimals": "Ohje pilkkudesimaaleista",
  "schema.helpNumberBase": "Ohje lukujärjestelmästä",
  "schema.helpListSeparator": "Ohje luettelon erottimesta",
  "schema.helpCreateLink": "Ohje julkisesta luontilinkistä",
  "schema.helpReadOnly": "Ohje vain luku -asetuksesta",
  "schema.helpHelperField": "Ohje apukentistä",
  "schema.helpIndexing": "Ohje indeksoinnista",
  "schema.helpInlineEdit": "Ohje suorasta muokkauksesta",
  "schema.helpFieldEditor": "Ohje kentän muokkaimesta",
  "schema.helpTranslatable": "Ohje käännettävyydestä",
  "schema.helpValuePattern": "Ohje arvon mallista",
  "schema.helpPortalVisibility": "Ohje portaalinäkyvyydestä",
  "schema.helpClosedPeriods": "Ohje suljetuista jaksoista",
  "schema.helpRecordLabel": "Ohje tietueen nimestä",
  "schema.helpRecordColour": "Ohje tietueen väristä",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Synkronoi automaattisesti tämän aikataulun mukaan, cron-muodossa — {example} tunneittain. Tyhjä tarkoittaa vain manuaalista.",
  "schema.proseConnectorMatch":
    "Synkronoitu rivi, jonka arvo on täällä jo olemassa, päivittää kyseisen tietueen sen sijaan että lisäisi uuden.",
  "schema.proseDeliveryMatch":
    "Toimitus, jonka arvo on täällä jo olemassa, päivittää kyseisen tietueen sen sijaan että loisi uuden. Vain yllä liittämäsi kentät ovat valittavissa.",
  "schema.proseCommaDecimals":
    "Käsittele pilkkua desimaalierottimena, jolloin ”1 234,56” muuntuu arvoksi 1234.56.",
  "schema.proseNumberBase":
    "Tulkitse kokonaisluvut tässä kannassa (2–36) — 16 heksadesimaalille, 2 binäärille. Tyhjä tarkoittaa desimaalia.",
  "schema.proseListSeparator": "Jaa luettelon kohteet tällä merkkijonolla pilkkujen sijaan.",
  "schema.proseCreateLink":
    "Salainen URL-osoite, jolla kuka tahansa voi lähettää yhden tietueen tähän taulukkoon — tiliä ei tarvita eikä sovelluksen muihin osiin pääse.",
  "schema.proseReadOnly":
    "Kukaan ei voi muuttaa arvoja luonnin jälkeen — ei myöskään ylläpitäjä. Koneen hallitsemalle tai kerran kirjoitettavalle datalle.",
  "schema.proseHelperFieldA":
    "Säilyttää arvon, piilottaa kentän: pois lomakkeelta, pois sarakeluettelosta. Laskennan työosille — välisummalle, jota kaava tarvitsee, koodille, jonka tuonti tuo mukanaan.",
  "schema.proseHelperFieldStrong": "Ei ole yksityisyysasetus",
  "schema.proseHelperFieldB":
    ": arvo on edelleen vienneissä ja API:ssa. Jos haluat pitää sen ihmisiltä salassa, aseta kentän lukuoikeus.",
  "schema.proseIndexing":
    "Pidä tälle kentälle indeksi, jotta suodatus ja järjestäminen pysyvät nopeina taulukon kasvaessa. Rakennetaan taustalla; voit jatkaa työskentelyä.",
  "schema.proseInlineEdit":
    "Muokkaa tämän kentän arvoa suoraan taulukossa napsauttamalla sen solua (vanhan järjestelmän suora muokkaus). Ei tarjolla vain luku- tai laskettuihin kenttiin.",
  "schema.proseFieldEditor":
    "Millä säätimellä ihmiset täyttävät tämän kentän. Lisäosan muokkain muuttaa vain sen — tallennettava on edelleen tämän kenttätyypin oma arvo, samalla tavalla validoitu ja luettavissa vienneille, kaavoille ja API:lle riippumatta siitä, onko lisäosa asennettu.",
  "schema.proseTranslatable":
    "Tietueet voivat sisältää tämän kentän käännöksiä sovelluksen sisältökielillä (M58); tallennettu arvo pysyy oletuskielellä.",
  "schema.proseValuePattern":
    "Arvojen on vastattava tätä säännöllistä lauseketta; tarkistetaan kirjoittaessa ja uudelleen tietuetta tallennettaessa.",
  "schema.prosePortalVisibility":
    "Ulkoiset portaalin käyttäjät — ihmiset, joilla ei ole paikkaa tässä työtilassa — voivat lähettää tänne tietueita ja nähdä lähettämänsä, ei muuta.",
  "schema.proseClosedPeriods":
    "Sulkemispäivänä tai sitä ennen päivätyt tietueet ovat lukittuja: ei muokkauksia, ei poistoja eikä mitään uutta jaksolle päivättynä — alitaulukon rivit lukittuvat emonsa mukana. Kuukauden sulkeminen on päivän siirtämistä eteenpäin; avaaminen on sen siirtämistä taaksepäin, ja molemmat päätyvät sovelluksen asetushistoriaan.",
  "schema.proseRecordLabel":
    "Kentät, joista kunkin tietueen näyttönimi koostuu — kaikkialla, missä tietue nimetään sen sijaan että se näytettäisiin kokonaan. Napsauta niitä siinä järjestyksessä, jossa haluat ne luettavan.",
  "schema.proseRecordColour":
    "Kenttä, jonka arvo värittää kunkin tietueen siellä missä näkymä väriä näyttää — esimerkiksi kansioruudun reunan. Joko värikenttä tai mikä tahansa valintakenttä, jonka vaihtoehdoille on asetettu värit (”estetty” on punainen). Luetaan kentästä joka näyttökerralla, joten kentän muuttaminen muuttaa värin heti.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Tietotyyppi",
  "schema.rename": "Nimeä uudelleen",
  "schema.fieldName": "Kentän nimi",
  "schema.required": "pakollinen",
  "schema.unique": "yksilöllinen",
  "schema.readOnly": "vain luku",
  "schema.helperField": "apukenttä",
  "schema.indexed": "indeksoitu",
  "schema.inlineEdit": "suora muokkaus",
  "schema.builtInEditor": "sisäänrakennettu muokkain",
  "schema.translatable": "käännettävä",
  "schema.editableBy": "muokattavissa",
  "schema.visibleTo": "näkyy",
  "schema.viewableBy": "katseltavissa",
  "schema.save": "Tallenna",
  "schema.cancel": "Peruuta",
  "schema.delete": "Poista",
  "schema.addField": "Lisää kenttä",
  "schema.editFieldTitle": "Muokkaa kentän asetuksia ja käyttöoikeuksia",
  "schema.uniqueValues": "yksilölliset arvot",
  "schema.requiredConditionally": "pakollinen, ehdollisesti",
  "schema.roleRestricted": "roolirajoitettu kenttä",
  "schema.valuePatternPlaceholder": "malli (regex)",
  "schema.defaultPlaceholder": "oletus",
  "schema.prefillsNewRecords": "Esitäyttää uudet tietueet",
  "schema.strandedWarning":
    "⚠ Tämän tallentaminen jättäisi {count}{more} tietuetta, joissa on arvo jota tämä kenttä ei enää hyväksyisi — esimerkiksi ”{sample}”. Mitään ei poisteta: ne jäävät merkittyinä ja näkyvät taulukon ongelmaluettelossa.",
  "schema.subTypes": "Alityypit",
  "schema.noSubTypes": "Ei yhtään — alityypin tietueet elävät emotietueen sisällä.",
  "schema.addSubType": "Lisää alityyppi",
  "schema.newSubTypeName": "Uuden alityypin nimi",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "väri",
  "schema.reset": "palauta",
  "schema.pageSize": "sivun koko",
  "schema.hideDisplayOnly": "Piilota (vain näyttö — ei käyttöoikeuksien hallinta)",
  "schema.recordOpening": "Tietueen avaaminen (vanha ponnahdusmuokkain)",
  "schema.opensAs": "avautuu muodossa",
  "schema.popupMode": "ponnahdustila",
  "schema.popupWidth": "ponnahdusikkunan leveys",
  "schema.hideOnRecordView": "Piilota tietuenäkymässä (ponnahdus tai koko sivu)",
  "schema.showAsTab": "näytä välilehtenä emotietueessa (pinotun osion sijaan)",
  "schema.membersSeeOwn": "jäsenet näkevät vain omat tietueensa",
  "schema.membersEditOwn": "jäsenet muokkaavat vain omia tietueitaan",
  "schema.portalVisible": "näkyy portaalissa (ulkoiset käyttäjät)",
  "schema.closedPeriod": "Suljettu jakso",
  "schema.closedThrough": "suljettu asti",
  "schema.recordsPerParent": "Tietueita emoa kohden (vanhat objektirajoitteet)",
  "schema.childCountHint":
    "”Enintään” hylkää tietueen, joka ylittäisi sen; ”vähintään” hylkää poiston, joka alittaisi sen — emolla ei ole lapsia kun se luodaan, joten alarajaa voi valvoa vain alaspäin mentäessä.",
  "schema.recordLabel": "Tietueen nimi",
  "schema.recordLabelHint":
    "Valitse kentät (järjestyksessä), jotka nimeävät kunkin tietueen kaikkialla — suhteet, haku, murupolut. Asettamatta = automaattinen (ensimmäinen tekstikenttä jolla on arvo).",
  "schema.recordColour": "Tietueen väri",
  "schema.noColourSources":
    "Lisää tähän taulukkoon värikenttä tai aseta värit valintakentän vaihtoehdoille käyttääksesi tätä.",
  "schema.dataLicence": "Datalisenssi",
  "schema.overrideForTable": "Ohita tälle taulukolle",
  "schema.dataConnectors": "Tietoliittimet",
  "schema.connectorsHint":
    "Hae rivejä ulkoisesta lähteestä tähän taulukkoon. Lähdesarakkeet liitetään kenttiin nimen perusteella. Vastaavuuskenttä muuttaa saman arvon toistuvan synkronoinnin päivitykseksi uuden rivin sijaan; aikataulu synkronoi automaattisesti eikä vain pyynnöstä.",
  "schema.syncNow": "Synkronoi nyt",
  "schema.addConnector": "Lisää liitin",
  "schema.matchOn": "vastaavuus",
  "schema.syncSchedulePlaceholder": "cron (pois)",
  "schema.syncSchedule": "Synkronointiaikataulu",
  "schema.matchField": "Vastaavuuskenttä",
  "schema.deliveryMatchField": "Toimituksen vastaavuuskenttä",
  "schema.inboundWebhook": "Saapuva webhook",
  "schema.webhookHint":
    "URL-osoite, johon ulkoinen järjestelmä (n8n, Zapier, Stripe…) lähettää JSONia POSTilla luoden tai päivittäen yhden tietueen tänne — ei tiliä, ei lomaketta.",
  "schema.incomingKeyPlaceholder": "saapuva JSON-avain (customer.email)",
  "schema.revoke": "peruuta",
  "schema.rotate": "vaihda",
  "schema.mintNewSecret": "Luo uusi salaisuus — vanha linkki lakkaa toimimasta",
  "schema.publicCreateLink": "Julkinen luontilinkki",
  "schema.createLink": "Luo linkki",
  "schema.portalUsersSee": "portaalin käyttäjät näkevät",
  "schema.acceptSubmissions": "hyväksy lähetykset",
  "schema.remove": "poista",
  "schema.valuePlaceholder": "arvo",
  "schema.valueOrMePlaceholder": "arvo tai {{me.email}}",
  "schema.optionLabelsIn": "vaihtoehtojen nimet kielellä",
  "schema.saveLabels": "Tallenna nimet",
  "schema.changeKindTo": "muuta tyypiksi",
  "schema.commaDecimals": "pilkkudesimaalit",
  "schema.radixPlaceholder": "kantaluku",
  "schema.numberBase": "Lukujärjestelmä",
  "schema.separatorPlaceholder": "erotin",
  "schema.listSeparator": "Luettelon erotin",
  "schema.previewConversion": "Esikatsele muunnos",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Arvon malli",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "vastaavuus: {name}",
  "schema.addRule": "＋ lisää sääntö",
  "schema.portalRulesA":
    "Säännöt yhdistyvät JA-operaattorilla. Arvot voivat viitata kirjautuneeseen käyttäjään:",
  "schema.portalRulesB": "Klassinen asetelma: sähköpostikenttä, joka",
  "schema.portalRulesEquals": "on yhtä kuin",
  "schema.portalRulesC":
    "näyttää kullekin asiakkaalle rivit, jotka tekijä on kirjannut hänen osoitteensa alle.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "tallenna",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Uusi: {table}",
  "createLink.intro": "Täytä alla oleva lomake — lähetyksesi menee suoraan työtilaan.",
  "createLink.thanks": "Kiitos — lähetyksesi on tallennettu.",
  "createLink.again": "Lähetä toinen",
  "createLink.loading": "Ladataan…",
  "createLink.gone":
    "Tämä lomake ei ole käytettävissä. Linkki on ehkä peruutettu tai osoite on puutteellinen.",
  "share.loading": "Ladataan…",
  "share.poweredBy": "Toteutus: Simitless",
  "share.readOnly": "{table} · vain luku",
  "share.noEntries": "Ei merkintöjä.",
  "share.viewGone":
    "Tämä näkymä ei ole käytettävissä. Julkaisu on ehkä peruttu tai osoite on puutteellinen.",
  "share.pageGone":
    "Tämä sivu ei ole käytettävissä. Julkaisu on ehkä peruttu tai osoite on puutteellinen.",
  "invite.loading": "Ladataan kutsua…",
  "invite.join": "Liity työtilaan {workspace}",
  "invite.asRole": "Sinut on kutsuttu roolilla {role}.",
  "invite.accept": "Hyväksy kutsu",
  "invite.needsAccount": "Kirjaudu sisään tai luo tili alta hyväksyäksesi sen.",
  "invite.spentAccepted":
    "Tämä kutsu on jo käytetty. Kirjaudu sisään, niin työtilan pitäisi odottaa sinua.",
  "invite.spentDeclined": "Tämä kutsu hylättiin. Pyydä uusi siltä, joka sen lähetti.",
  "invite.spentExpired": "Tämä kutsu on vanhentunut. Pyydä uusi siltä, joka sen lähetti.",
  "invite.unknown": "Tämä kutsulinkki ei kelpaa. Pyydä uusi siltä, joka sen lähetti.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Ladataan…",
  "portal.pages": "Sivut",
  "portal.allPages": "← Kaikki sivut",
  "portal.checkInbox": "Tarkista sähköpostisi",
  "portal.checkInboxBody":
    "Jos osoitetta {email} voi käyttää täällä, lähetimme siihen linkin. Kirjaudu sisään linkin kautta.",
  "portal.backToLogin": "Takaisin kirjautumiseen",
  "portal.signInOrCreate": "Kirjaudu sisään tai luo tili päästäksesi alkuun.",
  "portal.signInOnly": "Kirjaudu sisään jatkaaksesi.",
  "portal.createAccount": "Luo tili",
  "portal.logIn": "Kirjaudu sisään",
  "portal.logOut": "Kirjaudu ulos",
  "portal.yourName": "Nimesi",
  "portal.email": "Sähköposti",
  "portal.password": "Salasana (8+ merkkiä)",
  "portal.emailMeALink": "Lähetä minulle linkki",
  "portal.noPassword": "Eikö salasanaa? Lähetä minulle kirjautumislinkki sen sijaan",
  "portal.usePassword": "Käytä sen sijaan salasanaa",
  "portal.submit": "Lähetä",
  "portal.save": "Tallenna",
  "portal.cancel": "Peruuta",
  "portal.edit": "Muokkaa",
  "portal.emptyOwn": "Et ole vielä lisännyt mitään.",
  "portal.emptyAll": "Täällä ei ole vielä mitään.",
  "portal.verifyTitle": "Vahvista sähköpostiosoitteesi.",
  "portal.verifyBody":
    "Lähetimme vahvistuslinkin sähköpostiisi. Kun vahvistat sen, tietueesi näkyvät täällä.",
  "portal.noTables": "Tällä portaalilla ei ole vielä tietotyyppejä.",
  "portal.unavailable":
    "Tämä portaali ei ole käytettävissä. Linkki on ehkä poistettu tai osoite on puutteellinen.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Ladataan…",
  "openApp.poweredBy": "Toteutus: Simitless",
  "openApp.openApp": "Avaa sovellus →",
  "openApp.protected": "Tämä sovellus on suojattu",
  "openApp.passphrase": "Tunnuslause",
  "openApp.open": "Avaa",
  "openApp.introduceYourself": "Tämän sovelluksen julkaisija pyytää vierailijoita esittäytymään.",
  "openApp.captureName": "Nimi",
  "openApp.captureEmail": "Sähköposti",
  "openApp.capturePhone": "Puhelin",
  "openApp.continue": "Jatka",
  "openApp.requestJoin": "Pyydä liittymistä tähän työtilaan",
  "openApp.joinSent": "Pyyntö lähetetty — ylläpitäjä käsittelee sen.",
  "openApp.signInToRequest": "Kirjaudu sisään pyytääksesi käyttöoikeutta",
  "openApp.contentLanguage": "Sisällön kieli",
  "openApp.langDefault": "oletus",
  "openApp.submitEntry": "+ Lähetä merkintä",
  "openApp.entryRecorded": "Kiitos — merkintäsi on tallennettu.",
  "openApp.noRecords": "Ei vielä tietueita.",
  "openApp.footer": "Julkinen vain luku -näkymä · toteutus: Simitless ·",
  "openApp.termsLink": "Ehdot ja datalisenssi",
  "legal.publicOnly": "Tämä sivu on käytettävissä vain julkisille sovelluksille.",
  "legal.title": "Käyttöehdot ja datalisenssi",
  "legal.composedA": "Koottu automaattisesti siitä, mitä",
  "legal.composedB": " ilmoittaa.",
  "legal.theApp": "Sovellus",
  "legal.noDescription": "(kuvausta ei ole vielä asetettu)",
  "legal.operator": "Ylläpitäjä",
  "legal.aWorkspace": "Simitless-työtila",
  "legal.administeredBy": ", ylläpitäjänä {name}",
  "legal.contactOperator": ". Ota yhteyttä ylläpitäjään sovelluksen kautta.",
  "legal.access": "Käyttöoikeus",
  "legal.publiclyReadable": "Tämä sovellus on julkisesti luettavissa.",
  "legal.visitorsMaySubmit":
    "Vierailijat voivat myös lähettää uusia tietueita; lähetykset kulkevat ylläpitäjän tietorakenteen läpi, ja niitä voidaan valvoa tai poistaa.",
  "legal.membersOnlyWrite": "Vain työtilan jäsenet voivat lisätä tai muuttaa tietueita.",
  "legal.dataLicence": "Datalisenssi",
  "legal.providedUnder": "Täällä julkaistu data tarjotaan lisenssillä",
  "legal.attribution": "Nimeäminen vaaditaan.",
  "legal.noCommercial": "Kaupallinen käyttö ei ole sallittua.",
  "legal.noModified": "Muokattu edelleenjakelu ei ole sallittua.",
  "legal.shareAlike": "Johdetun datan on säilytettävä sama lisenssi.",
  "legal.noLicence":
    "Nimenomaista datalisenssiä ei ole asetettu — kaikki oikeudet pidätetään ylläpitäjälle, ellei toisin mainita.",
  "legal.operatorTerms": "Ylläpitäjän ehdot",
  "legal.additionalTerms": "Ylläpitäjä julkaisee lisäehtoja:",
  "legal.platform": "Alusta",
  "legal.hosted":
    "Isännöity Simitlessissä. Alusta säilyttää datan ylläpitäjän puolesta eikä vaadi siihen oikeuksia.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Valikko",
  "shell.closeMenu": "Sulje valikko",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (kentässä {field})",
  "presence.reading": "{name} (lukee)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Oletusnäkymä",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Omat tietosi",
  "portal.download": "Lataa kopio",
  "portal.eraseMe": "Poista käyttöoikeuteni",
  "portal.eraseConfirm":
    "Poistetaanko käyttöoikeutesi tähän sovellukseen? Lähettämäsi tietueet jäävät sovelluksen omistajalle, mutta niitä ei enää yhdistetä tiliisi.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Henkilöt kohteessa {org}",
  "portal.orgAdmin": "ylläpitäjä",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Anna kuusinumeroinen koodi todennussovelluksestasi.",
  "auth.twoFactorCode": "Kuusinumeroinen koodi",
  "auth.twoFactorVerify": "Vahvista",
  "auth.twoFactorHint": "Katosiko puhelin? Anna sen sijaan jokin palautuskoodeistasi.",
  "auth.twoFactorBad": "Koodia ei hyväksytty.",
  "account.twoFactor": "Kaksivaiheinen tunnistautuminen",
  "account.twoFactorBody": "Pyydä kirjautuessa salasanan lisäksi koodi todennussovelluksestasi.",
  "account.twoFactorEnabled": "Kaksivaiheinen tunnistautuminen on käytössä.",
  "account.twoFactorTurnOn": "Ota kaksivaiheinen käyttöön",
  "account.twoFactorTurnOff": "Poista kaksivaiheinen käytöstä",
  "account.twoFactorScan":
    "Skannaa tämä todennussovellukseesi tai liitä osoite siihen, ja vahvista sen näyttämällä koodilla.",
  "account.twoFactorCode": "Kuusinumeroinen koodi",
  "account.twoFactorConfirm": "Vahvista koodi",
  "account.twoFactorCodesTitle": "Palautuskoodit",
  "account.twoFactorCodesBody":
    "Säilytä nämä turvallisessa paikassa. Kukin koodi kirjaa sinut sisään kerran, jos puhelin katoaa, ja ne näytetään vain nyt.",
  "account.twoFactorOn": "Kaksivaiheinen tunnistautuminen on nyt käytössä.",
  "account.twoFactorOff": "Kaksivaiheinen tunnistautuminen on nyt poissa käytöstä.",
  "account.twoFactorFailed": "Salasanaa ei hyväksytty.",
  "account.twoFactorBadCode": "Koodia ei hyväksytty.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Avainkoodit",
  "account.passkeysBody":
    "Kirjaudu sormenjäljellä, kasvoilla tai suojausavaimella. Avainkoodia ei voi kalastella: selain tarkistaa sivuston ennen kuin käyttää sitä.",
  "account.passkeyName": "Anna tälle avainkoodille nimi",
  "account.passkeyAdd": "Lisää avainkoodi",
  "account.passkeyAdded": "Avainkoodi lisätty.",
  "account.passkeyFailed": "Avainkoodia ei voitu lisätä.",
  "account.passkeyRemove": "Poista",
  "account.passkeyNone": "Ei vielä avainkoodeja.",
  "account.passkeySynced": "synkronoitu",
  "account.passkeyThisDevice": "vain tällä laitteella",
  "account.passkeyUnnamed": "Nimetön avainkoodi",
  "account.passkeyOnlyOne":
    "Tämä on ainoa avainkoodisi. Lisää toinen toiselle laitteelle — yhdellä laitteella oleva avainkoodi katoaa sen mukana.",
  "auth.passkeySignIn": "Kirjaudu avainkoodilla",
  "auth.passkeyFailed": "Avainkoodi ei kirjannut sinua sisään.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Vahvista, että se olet sinä",
  "stepUp.body":
    "Tämä luovuttaa paljon tietoa kerralla, joten kysymme uudelleen. Vastauksesi on voimassa {minutes} minuuttia.",
  "stepUp.confirm": "Vahvista",
  "stepUp.cancel": "Peruuta",
  "stepUp.failed": "Sitä ei hyväksytty.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Laitteet",
  "account.devicesBody":
    "Selaimet, joista tälle tilille on kirjauduttu. Uudesta lähtee sähköposti, joten saat tietää, jos joku muu käyttää salasanaasi. Selaimen unohtaminen tarkoittaa, että seuraava kirjautuminen siitä käsitellään uutena.",
  "account.deviceForget": "Unohda",
  "account.deviceNone": "Ei vielä kirjattuja laitteita.",
  "account.deviceUnknownNetwork": "tuntematon verkko",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Vahvista tunnistautumispalvelussasi",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Muutostasi ei tallennettu — palvelimeen ei saatu yhteyttä. Tarkista yhteys ja yritä uudelleen.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Ei vielä lähetetty — näytät olevan offline-tilassa. Lähetys tapahtuu, kun yhteys palaa; pidä tämä välilehti auki.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Valitse tämä tietue",
  "data.selectAllRows": "Valitse kaikki tämän sivun tietueet",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Taulun nimi",
  "schema.fieldKindLabel": "Kentän tyyppi",
  "schema.connectorKindLabel": "Liittimen tyyppi",
  "schema.mapToFieldLabel": "Kenttä, johon tämä avain viittaa",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Työtilan nimi",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Tämän jäsenen rooli",
  "members.roleForInviteLabel": "Kutsuttavan henkilön rooli",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Säilytetään tällä laitteella",
  "capture.notRecordsYet":
    "Tallennettu ilman yhteyttä. Näistä tulee tietueita vasta, kun palvelin hyväksyy ne.",
  "capture.waiting": "{count} odottaa lähettämistä.",
  "capture.refused": "{count} ei hyväksytty",
  "capture.retry": "Yritä uudelleen",
  "capture.discard": "Hylkää",
  "capture.taken": "Säilytetään tällä laitteella — lähetetään, kun yhteys palaa.",
  "capture.unavailable":
    "Tämä selain ei voi säilyttää mitään offline-tilassa, joten tallentaminen vaatii yhteyden.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Missä olet",
  "app.tablesNav": "Tämän sovelluksen tietotyypit",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Toiminnot",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Tämä muuttaa sen, minne kirjautuminen ja salasanan palautukset menevät, joten kysymme ensin uudelleen. Vastauksesi on voimassa {minutes} minuuttia.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Emme löydä tätä sivua",
  "notFound.body":
    "Osoitteessa voi olla kirjoitusvirhe, sivu on voitu nimetä uudelleen tai poistaa, tai sinulla ei ehkä ole pääsyä siihen.",
  "notFound.home": "Siirry työtiloihini",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Muokkaa sovellusta",
  "build.done": "Lopeta muokkaus",
  "build.banner": "Muokkaat tätä sovellusta. Sen käyttäjät eivät näe näitä hallintatoimintoja.",
  "app.nothingYet": "Täällä ei ole vielä määritetty mitään.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Kuvaus – näkyy kentän nimen alla",
  "schema.fieldUnit": "Yksikkö (kg, €, h)",
  "schema.fieldHelp": "Ohje – pidempi opastus, näkyy syöttökentän alla",
  "schema.fieldDefault": "Oletusarvo uusille tietueille",
  "schema.moveEarlier": "Aiemmaksi",
  "schema.moveLater": "Myöhemmäksi",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Muutokset tallentuvat sitä mukaa kuin teet niitä.",
  "autosave.pending": "Tallennetaan hetken kuluttua…",
  "autosave.saving": "Tallennetaan…",
  "autosave.saved": "Kaikki muutokset tallennettu.",
  "autosave.failed": "Ei vielä tallennettu.",
  "autosave.done": "Valmis",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Näkymä",
  "data.moreActions": "Lisää toimintoja tälle tietueelle",
  "data.confirmDeleteRecord": "Poistetaanko tämä tietue?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Leveys lomakkeella",
  "schema.widthHalf": "Puoli riviä",
  "schema.widthFull": "Koko rivi",
  "schema.widthThird": "Kolmannes rivistä",
  "schema.fieldSection": "Aloita tästä uusi osio, otsikkona",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Aloita tästä uusi välilehti, otsikkona",
  "schema.hideLabel": "Piilota nimi lomakkeelta",
  "form.tabHasError": "Jokin tällä välilehdellä vaatii huomiota",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Kiinteä arvo",
  "schema.defaultNone": "Ei oletusarvoa",
  "schema.defaultToday": "Päivä, jona tietue luodaan",
  "schema.defaultYesterday": "Edellinen päivä",
  "schema.defaultTomorrow": "Seuraava päivä",
  "schema.defaultNow": "Hetki, jona tietue luodaan",
  "schema.defaultCurrentUser": "Tietueen luoja",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Puoli tuntia tietueen luontihetkestä alkaen",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Aikavyöhyke",
  "wsSettings.zoneUnset": "Ei asetettu (tulkitaan UTC:ksi)",
  "wsSettings.defaultZoneHint":
    "Kenen kalenteria ”tänään” tarkoittaa, kun kukaan ei ole ruudun ääressä: työnkulku, webhook, tallennettu sääntö. Jokainen näkee päivämäärät ja kellonajat edelleen omalla aikavyöhykkeellään.",
  "wsSettings.useMyZone": "Käytä omaani ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Omat verkkotunnukset",
  "domains.intro":
    "Avaa tämä omasta osoitteestasi. Lisää verkkotunnus, osoita että se on sinun (DNS TXT -tietue tai tiedosto sivustolla) ja ohjaa se sitten tälle alustalle.",
  "domains.failed": "Vahvistus epäonnistui",
  "domains.wholeWorkspace": "Koko työtila",
  "domains.appGone": "sovellus, jota ei enää ole",
  "domains.opens": "Avaa",
  "domains.verified": "vahvistettu",
  "domains.failing": "tarkistus epäonnistuu",
  "domains.failingUntil": "tarkistus epäonnistuu, vanhenee {days} päivän kuluttua",
  "domains.expired": "vanhentunut",
  "domains.pending": "odottaa",
  "domains.recheck": "Tarkista uudelleen",
  "domains.verify": "Vahvista",
  "domains.remove": "Poista",
  "domains.dnsRecord": "DNS TXT -tietue",
  "domains.orHttp": "tai tarjoa tuo arvo pelkkänä tekstinä osoitteessa",
  "domains.lastCheck": "Viimeisin tarkistus: {error}",
  "domains.name": "Verkkotunnus",
  "domains.add": "Lisää verkkotunnus",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Ajetaan aikavyöhykkeen {zone} mukaan",
  "schedule.zoneUnset": "Ajetaan UTC-ajassa: tälle työtilalle ei ole asetettu aikavyöhykettä",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Jätä tämä tietue paikalleen. Verkkotunnus tarkistetaan uudelleen joka päivä, ja tämä on se todiste, joka toimii edelleen, kun tunnus osoittaa tänne.",
  "domains.httpUntil": "Tiedosto toimii vain siihen asti, kun verkkotunnus osoittaa tänne.",
  "domains.pointHere": "Ohjaa se tänne:",
  "domains.pointApex":
    "Jos verkkotunnuksessa ei ole aliverkkotunnusta (example.com) eikä CNAME ole sallittu, käytä ALIAS- tai ANAME-tietuetta kohteeseen {target} tai A-tietuetta sen osoitteeseen.",
  "domains.verifiedKeep": "Säilytä TXT-tietue, joka tarkistetaan joka päivä:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "toiminnassa",
  "domains.notReaching": "ei osoita vielä tänne",
  "domains.reachHint":
    "Nimi on sinun, mutta tämä sivusto ei vielä vastaa siinä. Lisää alla oleva tietue ja tarkista uudelleen. Uuden tietueen näkyminen kaikkialla voi kestää hetken.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Tiliäsi hallitaan osoitteessa {platform}",
  "confined.body":
    "{domain} on yhden työtilan osoite. Kirjautuminen täällä avaa sen työtilan eikä mitään muuta. Salasanasi, kaksivaiheinen vahvistus, ilmoitukset ja muut työtilat ovat osoitteessa {platform}.",
  "confined.open": "Avaa tilini osoitteessa {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Kirjaudu palvelun {platform} kautta",
  "handover.doorHint":
    "Pääsyavaimelle tai organisaatiosi kirjautumiselle, tai jos olet jo kirjautunut sinne.",
  "handover.failed": "Kirjautumista ei voitu viedä loppuun. Yritä uudelleen.",
  "handover.signInFor": "Kirjaudu sisään jatkaaksesi sivustolle {domain}",
  "handover.askTitle": "Kirjaudutaanko sivustolle {domain}?",
  "handover.askBody":
    "Sivustoa {domain} ylläpitää yksi asiakkaistamme. Jos jatkat, se tuntee sinut osoitteella {email}.",
  "handover.continue": "Jatka käyttäjänä {email}",
  "handover.cancel": "Älä kirjaudu sinne",
  "handover.working": "Kirjaudutaan sivustolle {domain}…",
  "handover.unknownDomain":
    "{domain} ei ole meidän palvelemamme sivusto, joten ei ole mitään, mihin kirjautua.",
  "handover.incomplete":
    "Tämä linkki on puutteellinen. Palaa sivustolle, jolta tulit, ja valitse kirjautuminen uudelleen.",
  "handover.error":
    "Emme voineet kirjata sinua sivustolle {domain}. Palaa sinne ja yritä uudelleen.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Kirjaudut sisään tai luot tilin palvelussa {platform} ja palaat suoraan tänne.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Uusi salasana asetetaan palvelussa {platform}, ei täällä.",
  "auth.resetElsewhereLink": "Jatka palvelussa {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Sitä ennen meidän on varmistettava, että se olet edelleen sinä. Se tehdään palvelussa {platform}, ja palaat suoraan tänne.",
  "stepUp.elsewhereContinue": "Jatka palvelussa {platform}",
  "handover.proofTitle": "Vahvista sivustoa {domain} varten, että se olet sinä",
  "handover.proofBody":
    "{domain} pyysi meitä varmistamaan, että se olet edelleen sinä, ennen kuin se luovuttaa jotakin. Kun olet vahvistanut, palaat suoraan sinne.",
  "handover.proofButton": "Vahvista, että se olet sinä",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Ei pääsyä kohteeseen {app}",
  "portal.noAccessBody":
    "Olet kirjautunut käyttäjänä {email}. Tälle tilille ei ole annettu pääsyä tänne.",
  "portal.noAccessHint":
    "Jos sait pääsyn toisella osoitteella, kirjaudu ulos ja kirjaudu sisään sillä.",
  "portal.useAnotherAccount": "Kirjaudu ulos ja käytä toista tiliä",

  // B138 — a portal that could not be read
  "portal.loadFailed": "Tätä sivua ei voitu ladata. Tarkista yhteytesi ja yritä uudelleen.",
  "portal.retry": "Yritä uudelleen",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "sivuston {domain} kautta",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Tämä kutsu on osoitteelle {email}. Kirjaudu sisään sillä osoitteella, niin pääset sisään.",
  "portal.noAccessUnconfirmed":
    "Tätä osoitetta ei ole vielä vahvistettu. Jos sinut on kutsuttu tänne, vahvista se ensin: riittää, että kirjaudut sisään siihen sähköpostitse lähetetyllä linkillä.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Kutsu henkilöitä",
  "portalInvite.noPortal":
    "Jos haluat kutsua henkilöitä, näytä ensin jokin taulu portaalissa: valitse taulun asetuksista ”näkyy portaalissa”.",
  "portalInvite.addressesLabel": "Kutsuttavat sähköpostiosoitteet",
  "portalInvite.addressesPlaceholder":
    "Sähköpostiosoitteet — yksi riville tai pilkuilla erotettuina, enintään {max} kerralla",
  "portalInvite.orgLabel": "Kutsuttavien organisaatio",
  "portalInvite.noOrg": "ei organisaatiota",
  "portalInvite.roleLabel": "Rooli organisaatiossa",
  "portalInvite.roleAdmin": "organisaation ylläpitäjä",
  "portalInvite.resultMailed":
    "Kutsuttu: {count}. Portaalin osoite lähetetään kullekin sähköpostitse.",
  "portalInvite.resultNotMailed": "Kutsuttu: {count}. Sähköpostia ei lähetetty.",
  "portalInvite.resultAlready": "Jo kutsuttu: {list}.",
  "portalInvite.resultHasAccess": "Pääsy on jo: {list}.",
  "portalInvite.resultInvalid": "Ei ole sähköpostiosoite: {list}.",
  "portalInvite.addressMail": "Kutsutut kirjautuvat sisään osoitteessa:",
  "portalInvite.addressNoMail":
    "Tämä palvelin ei lähetä sähköpostia. Pyydä kutsumiasi henkilöitä kirjautumaan sisään kutsumallasi osoitteella täällä:",
  "portalInvite.copied": "Kopioitu ✓",
  "portalInvite.pendingTitle": "Kutsuttu, ei vielä kirjautunut ({count})",
  "portalInvite.emailedOn": "sähköposti lähetetty {date}",
  "portalInvite.notEmailed": "sähköpostia ei lähetetty",
  "portalInvite.send": "Lähetä sähköposti",
  "portalInvite.sendAgain": "Lähetä uudelleen",
  "portalInvite.revokeConfirm": "Perutaanko osoitteen {email} kutsu?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Päivitetty viimeksi {date}",
  "stamp.title": "Otettu käyttöön {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "automaatio ”{name}”",
  "history.byDeletedAutomation": "poistettu automaatio",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "tietoliitin ”{name}”",
  "history.byDeletedConnector": "poistettu tietoliitin",
  "history.byWebhook": "saapuva webhook",
  "history.byForm": "julkinen luontilinkki",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Kokeilet Simitlessiä ilman tiliä. Kaikki, mitä teet täällä, säilyy heti kun luot tilin.",
  "guest.keep": "Säilytä työni",
  "guest.signOutConfirm":
    "Et ole vielä luonut tiliä. Jos kirjaudut ulos, et pääse enää takaisin tähän työtilaan. Kirjaudutaanko ulos silti?",

  // B168: a record's timeline
  "timeline.title": "Aikajana",
  "timeline.all": "Kaikki",
  "timeline.changes": "Muutokset",
  "timeline.comments": "Kommentit",
  "timeline.emails": "Sähköpostit",
  "timeline.related": "Linkitetyt tietueet",
  "timeline.created": "Tietue luotu",
  "timeline.changed": "Tietuetta muutettu",
  "timeline.restored": "Aiempi versio palautettu",
  "timeline.emptied": "tyhjennetty",
  "timeline.emailTo": "Sähköposti osoitteeseen {address}",
  "timeline.emailHidden":
    "Tätä tietuetta koskeva sähköposti. Tekstiä ei näytetä, koska siinä voi olla sinulta piilotetun kentän sisältöä.",
  "timeline.emailFailed": "Ei lähetetty",
  "timeline.emailLogged": "Ei lähetetty: sähköpostipalvelinta ei ole määritetty",
  "timeline.earlier": "Näytä aiemmat",
  "timeline.empty": "Täällä ei ole vielä mitään.",
  "schema.timelineDate": "Päivämäärä muiden tietueiden aikajanalla",
  "schema.timelineAdded": "milloin tietue lisättiin",
  "schema.timelineNever": "älä näytä niitä siellä",
  "schema.timelineHint":
    "Tämän taulukon tietue näkyy jokaisen sellaisen tietueen aikajanalla, johon se linkittyy tai jonka alla se on.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Pidä molemmat puolet ajan tasalla",
  "twoWay.intro":
    "Täällä tehdyt muutokset kirjoitetaan palveluun ja siellä tehdyt tuodaan tänne. Toiselta puolelta poistettu tietue säilyy toisella.",
  "twoWay.field": "Kenttä",
  "twoWay.column": "Sarake palvelussa",
  "twoWay.direction": "Mihin suuntaan",
  "twoWay.off": "Ei synkronoida",
  "twoWay.both": "Molempiin suuntiin",
  "twoWay.in": "Vain tuodaan tänne",
  "twoWay.out": "Vain lähetetään",
  "twoWay.match": "Tietueet ovat samat, kun tämä on sama",
  "twoWay.prefer": "Kun molemmat puolet ovat muuttaneet samaa kenttää",
  "twoWay.preferThere": "Säilytä palvelun arvo",
  "twoWay.preferHere": "Säilytä täällä oleva arvo",
  "twoWay.save": "Tallenna",
  "twoWay.preview": "Näytä, mitä synkronointi tekisi",
  "twoWay.stop": "Vain tuo tietueita",
  "twoWay.wouldDo": "Mitään ei ole vielä kirjoitettu. Synkronointi tekisi tämän:",
  "twoWay.nothing": "Molemmat puolet täsmäävät jo",
  "twoWay.inserted": "Lisätty tänne: {count}",
  "twoWay.updated": "Muutettu täällä: {count}",
  "twoWay.sentNew": "Lisätty palveluun: {count}",
  "twoWay.sentChanged": "Muutettu palvelussa: {count}",
  "twoWay.conflicts": "Molemmilla puolilla muutetut kentät: {count}",
  "twoWay.gone": "Poistettu toiselta puolelta, säilytetty toisella: {count}",
  "twoWay.unclear": "Jätetty pois, koska tunnistava kenttä on tyhjä tai usealla sama: {count}",
  "twoWay.waiting": "Jäi seuraavaan synkronointiin: {count}",
  "twoWay.failed": "Hylätty: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Tiedot",
  "recordPage.numbers": "Avainluvut",
  "recordPage.timeline": "Aikajana",
  "recordPage.comments": "Kommentit",
  "recordPage.history": "Historia",
  "recordPage.links": "Viittaavat tietueet",
  "recordPage.none": "Täällä ei ole vielä mitään.",
  "recordPage.add": "Lisää",
  "recordPage.all": "Näytä kaikki ({count})",
  "recordPage.fewer": "Näytä vähemmän",
  "recordPage.arrange": "Järjestä sivu",
  "recordPage.columns": "Palstat",
  "recordPage.column": "Palsta {number}",
  "recordPage.top": "Ylhäällä, koko leveydellä",
  "recordPage.narrow": "Kapea",
  "recordPage.wide": "Leveä",
  "recordPage.addBlock": "Lisää lohko…",
  "recordPage.blockTitle": "Lohkon otsikko",
  "recordPage.place": "Lohkon {name} paikka",
  "recordPage.up": "Siirrä ylös: {name}",
  "recordPage.down": "Siirrä alas: {name}",
  "recordPage.remove": "Poista {name}",
  "recordPage.folded": "Aluksi suljettu",
  "recordPage.chooseFields": "Kentät",
  "recordPage.restHint":
    "Älä valitse mitään, niin näytetään kaikki kentät, joita muut lohkot eivät näytä.",
  "recordPage.firstHint": "Älä valitse mitään, niin näytetään neljä ensimmäistä.",
  "recordPage.order": "Järjestys: {name}",
  "recordPage.newest": "Tavallinen järjestys",
  "recordPage.save": "Tallenna sivu",
  "recordPage.cancel": "Peruuta",
  "recordPage.standard": "Palauta vakiosivu",
  "data.compact": "Tiiviit rivit",

  // B179 — issued records
  "issue.button": "Anna ulos",
  "issue.confirm": "Anna ulos nyt",
  "issue.draft": "Luonnos. Numero annetaan, kun se annetaan ulos.",
  "issue.warning":
    "Se saa seuraavan numeron, eikä sitä voi enää muuttaa tai poistaa. Virhe korjataan sen jälkeen toisella tietueella, kuten hyvityslaskulla.",
  "issue.done": "Annettu ulos numerolla {number}. Sisältöä ei voi enää muuttaa.",
  "issue.rule": "Ulos annetut tietueet",
  "issue.ruleHelp": "Ohje ulos annetuista tietueista",
  "issue.ruleProse":
    "Laskuille, hyvityslaskuille ja kaikelle, mikä numeroidaan ja sitten lukitaan. Ulos annettu tietue saa seuraavan numeron ilman aukkoja. Sen jälkeen vain tässä valitut kentät voivat muuttua, eikä sitä voi poistaa. Sen kaavat säilyttävät arvonsa.",
  "issue.numberIn": "Numero kentässä",
  "issue.never": "tietueita ei anneta ulos",
  "issue.dateIn": "päivä kentässä",
  "issue.prefix": "alkaa",
  "issue.digits": "numeroa",
  "issue.first": "ensimmäinen numero",
  "issue.open": "Voi muuttua jälkeenpäinkin",
  "recordPage.copies": "Kopioidaan uuteen",

  "issue.unnumbered": "Luonnos",
  // B180 — themes
  "theme.title": "Teema",
  "theme.hint": "Miltä sovellus näyttää kaikkialla, missä se näkyy.",
  "theme.choose": "Valitse teema",
  "theme.close": "Sulje",
  "theme.build": "Muokkaa mieleiseksesi",
  "theme.buildClose": "Piilota valinnat",
  "theme.remove": "Ei teemaa",
  "theme.onlyYou": "Vain sinä näet tämän, kunnes tallennat.",
  "theme.save": "Tallenna teema",
  "theme.cancel": "Peruuta",
  "theme.inLight": "Vaaleassa tilassa",
  "theme.inDark": "Tummassa tilassa",
  "theme.colours": "Värit",
  "theme.main": "Pääväri",
  "theme.accent": "Toinen väri",
  "theme.page": "Sivun tausta",
  "theme.panel": "Paneelit",
  "theme.text": "Teksti",
  "theme.readable":
    "Tekstiä ja linkkejä tummennetaan, jos niitä ei muuten voisi lukea. Tumma tila lasketaan näistä väreistä.",
  "theme.lightened": "Taustan on oltava vaalea, joten tätä vaalennettiin.",
  "theme.borders": "Reunat",
  "theme.border": "Viivat",
  "theme.border.none": "Ei mitään",
  "theme.border.light": "Hillityt",
  "theme.border.strong": "Voimakkaat",
  "theme.borderWidth": "Paksuus",
  "theme.borderWidth.thin": "Ohut",
  "theme.borderWidth.thick": "Paksu",
  "theme.ownBorderColor": "Oma väri",
  "theme.borderColor": "Reunojen väri",
  "theme.shapes": "Muodot",
  "theme.corners": "Kulmat",
  "theme.corners.square": "Terävät",
  "theme.corners.slight": "Hieman pyöreät",
  "theme.corners.normal": "Tavalliset",
  "theme.corners.round": "Hyvin pyöreät",
  "theme.depth": "Syvyys",
  "theme.depth.flat": "Litteä",
  "theme.depth.soft": "Pehmeät varjot",
  "theme.depth.deep": "Syvät varjot",
  "theme.spacing": "Välistys",
  "theme.spacing.compact": "Tiivis",
  "theme.spacing.normal": "Tavallinen",
  "theme.spacing.roomy": "Väljä",
  "theme.letters": "Kirjaimet",
  "theme.fontText": "Tekstin fontti",
  "theme.fontTitle": "Otsikoiden fontti",
  "theme.font.system": "Lukijan oma",
  "theme.font.serif": "Päätteellinen",
  "theme.font.mono": "Kirjoituskone",
  "theme.size": "Koko",
  "theme.size.small": "Pieni",
  "theme.size.normal": "Tavallinen",
  "theme.size.large": "Suuri",
  "theme.sampleTitle": "Asiakkaat",
  "theme.sampleText": "Käynti tiistaina",
  "theme.sampleNote": "Muutettu tänään",
  "theme.sampleButton": "Lisää",
  "theme.sampleTag": "Uusi",
};
