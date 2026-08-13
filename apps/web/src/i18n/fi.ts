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
};
