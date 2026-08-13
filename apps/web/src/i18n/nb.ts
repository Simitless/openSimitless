import type { TranslationKey } from "./en";

/** Norwegian (bokmål) UI strings. */
export const nb: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Logg ut",
  "shell.loading": "Laster…",
  "shell.notifications": "Varsler",
  "shell.markAllRead": "Merk alle som lest",
  "shell.noNotifications": "Ingen varsler.",

  "auth.signInTitle": "Logg inn på kontoen din",
  "auth.signUpTitle": "Opprett kontoen din",
  "auth.forgotTitle": "Tilbakestill passordet ditt",
  "auth.name": "Navn",
  "auth.email": "E-post",
  "auth.password": "Passord (minst 8 tegn)",
  "auth.signIn": "Logg inn",
  "auth.signUp": "Opprett konto",
  "auth.sendResetLink": "Send tilbakestillingslenke",
  "auth.resetSent": "Hvis adressen har en konto, er en lenke på vei.",
  "auth.toSignUp": "Ingen konto ennå? Opprett en",
  "auth.toSignIn": "Har du allerede en konto? Logg inn",
  "auth.forgotLink": "Glemt passordet?",
  "auth.newPasswordTitle": "Velg et nytt passord",
  "auth.newPassword": "Nytt passord (minst 8 tegn)",
  "auth.setNewPassword": "Lagre nytt passord",
  "auth.resetDone": "Passordet ditt er oppdatert. Du kan logge inn nå.",
  "auth.goToSignIn": "Til innlogging",
  "auth.invalidResetLink": "Lenken er ugyldig eller ufullstendig.",

  "workspaces.title": "Arbeidsområdene dine",
  "workspaces.newPlaceholder": "Navn på nytt arbeidsområde",
  "workspaces.create": "Opprett",
  "workspaces.welcomeTitle": "Velkommen til Simitless!",
  "workspaces.welcomeBody":
    "Et arbeidsområde samler appene dine, dataene deres og folkene du deler dem med. Opprett ditt første arbeidsområde for å komme i gang — du kan gi det nytt navn når som helst.",

  "workspace.apps": "apper",
  "workspace.settings": "Innstillinger",
  "workspace.noApps": "Ingen apper ennå — opprett en nedenfor.",
  "workspace.searchApps": "Søk apper…",
  "workspace.allLabels": "Alle",
  "workspace.noAppsMatch": "Ingen apper samsvarer.",
  "workspace.newAppPlaceholder": "Navn på ny app",
  "workspace.create": "Opprett",

  "members.title": "Medlemmer",
  "members.you": "(du)",
  "members.online": "pålogget",
  "members.offline": "frakoblet",
  "members.leave": "Forlat",
  "members.remove": "Fjern",
  "members.leaveConfirm": "Forlate dette arbeidsområdet?",
  "members.removeConfirm": "Fjerne {name} fra arbeidsområdet?",
  "members.pending": "Ventende invitasjoner",
  "members.revoke": "Trekk tilbake",
  "members.invite": "Inviter",
  "members.role.viewer": "leser",
  "members.role.member": "medlem",
  "members.role.admin": "admin",
  "members.role.owner": "eier",

  "wsSettings.title": "Innstillinger for arbeidsområdet",
  "wsSettings.general": "Generelt",
  "wsSettings.rename": "Gi nytt navn",
  "wsSettings.saved": "Lagret.",
  "wsSettings.profile": "Profil",
  "wsSettings.postalAddress": "Hovedpostadresse",
  "wsSettings.website": "Nettstedsadresse",
  "wsSettings.supportContact": "Støttekontakt",
  "wsSettings.defaultLanguage": "Standardspråk",
  "wsSettings.saveProfile": "Lagre profil",
  "wsSettings.yourRole": "Din rolle:",
  "wsSettings.danger": "Faresone",
  "wsSettings.dangerBody":
    "Å slette et arbeidsområde fjerner alle appene, postene og historikken permanent.",
  "wsSettings.delete": "Slett dette arbeidsområdet",
  "wsSettings.deleteConfirm":
    "Vil du virkelig slette «{name}» og ALLE data? Dette kan ikke angres.",
  "wsSettings.notFound": "Fant ikke arbeidsområdet.",

  "account.title": "Kontoinnstillinger",
  "account.profile": "Profil",
  "account.saveName": "Lagre navn",
  "account.nameSaved": "Navnet er oppdatert.",
  "account.email": "E-post",
  "account.verified": "bekreftet",
  "account.notVerified": "ikke bekreftet",
  "account.resendVerification": "Send bekreftelses-e-post på nytt",
  "account.verificationSent": "Bekreftelses-e-post sendt.",
  "account.changePassword": "Bytt passord",
  "account.currentPassword": "Nåværende passord",
  "account.passwordChanged": "Passordet er byttet. Andre økter ble logget ut.",

  "breadcrumbs.appMenu": "Applikasjonsmeny",
  "app.dashboards": "Dashbord",
  "app.workflows": "Automatiseringer",
  "app.newTablePlaceholder": "Navn på ny datatype",
  "app.addTable": "Legg til datatype",
  "app.noTables": "Ingen datatyper ennå — legg til en for å definere dataene dine.",
  "app.schema": "Skjema",
  "app.import": "Importer",
  "app.export": "Eksporter CSV",

  // M60 P1: notebook pages
  "app.pages": "Sider",
  "app.newPage": "Ny side",
  "app.noPages": "Ingen sider ennå.",
  "page.title": "Tittel",
  "page.untitled": "Uten tittel",
  "page.body": "Innhold",
  "page.addSubpage": "+ Legg til underside",
  "page.subpages": "Undersider",
  "page.delete": "Slett side",
  "page.deleteConfirm": "Slette denne siden og undersidene?",
  "page.back": "Tilbake til appen",

  "entry.edit": "Rediger",
  "entry.cancelEdit": "Avbryt redigering",
  "entry.delete": "Slett",
  "entry.save": "Lagre",
  "entry.cancel": "Avbryt",
  "entry.history": "Historikk",
  "entry.noHistory": "Ingen registrerte endringer.",
  "entry.restore": "Gjenopprett denne versjonen",
  "entry.referencedBy": "Referert av",
  "entry.noFields": "Ingen felter.",
  "entry.notFound": "Fant ikke posten.",
  "entry.lockWarning":
    "Noen andre redigerer denne posten akkurat nå — å lagre kan overskrive endringene deres.",
  "entry.duplicate": "Dupliser",
  "entry.close": "Lukk",
  "entry.fullScreen": "Fullskjerm",

  "tour.title": "Rask omvisning",
  "tour.step1": "Tabeller og felter bor i skjemapanelet — utform dataene dine der.",
  "tour.step2": "Poster vises i midten: legg til, søk, filtrer og bytt visning.",
  "tour.step3": "Dashbord visualiserer dataene dine; automatiseringer setter dem i arbeid.",
  "tour.step4": "Inviter kolleger fra arbeidsområdesiden — roller styrer rettighetene.",
  "tour.done": "Skjønner",

  "theme.toggle": "Tema",
  "theme.light": "Lyst",
  "theme.dark": "Mørkt",
  "theme.system": "System",
  "lang.label": "Språk",
  "lang.suggest": "Fortsette på {language}?",
  "lang.switch": "Bytt",
  "lang.keep": "Nei takk",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Prøv uten konto",
  "auth.acceptTermsPrefix": "Jeg godtar",
  "auth.termsOfService": "vilkårene for bruk",
  "auth.andThe": "og",
  "auth.privacyPolicy": "personvernerklæringen",
  "account.claimTitle": "Gjør kontoen til din",
  "account.claimBody":
    "Du bruker en gjestekonto. Legg til e-post og passord for å beholde dataene dine og logge inn hvor som helst.",
  "account.claim": "Opprett kontoen min",

  // AI assistant (M35)
  "ai.buildTitle": "Bygg med KI",
  "ai.promptPlaceholder": "Beskriv appen du trenger — tabeller, felter, relasjoner…",
  "ai.generate": "Generer",
  "ai.generating": "Tenker…",
  "ai.previewTitle": "Foreslått app",
  "ai.previewHint": "ingenting er opprettet ennå — se over skjemaet først",
  "ai.create": "Opprett denne appen",
  "ai.discard": "Forkast",
  "ai.notConfigured": "KI er ikke konfigurert for dette arbeidsområdet.",
  "ai.configureLink": "Konfigurer en leverandør i innstillingene for arbeidsområdet.",
  "ai.askTitle": "Spør KI",
  "ai.askPlaceholder": "Still et spørsmål om postene i denne tabellen…",
  "ai.askButton": "Spør",
  "ai.askRecords": "Basert på de {count} nyeste postene.",
  "ai.tierFree": "Besvart av gratismodellen.",
  "ai.tierDegraded": "Dagens KI-kvote er brukt opp — dette svaret kom fra gratismodellen.",
  "ai.fields": "felter",
  "ai.settingsTitle": "KI-leverandør",
  "ai.provider": "Leverandør",
  "ai.model": "Modell",
  "ai.baseUrl": "Endepunkt-URL",
  "ai.apiKey": "API-nøkkel (tom beholder den lagrede)",
  "ai.save": "Lagre",
  "ai.clear": "Fjern konfigurasjonen",
  "ai.configured": "Konfigurert: {provider} — {model}",
  "ai.fromPlatform":
    "KI leveres av denne plattformen ({model}) — ingenting å sette opp. Legg til din egen nøkkel nedenfor for å bruke din egen leverandør og fakturering.",

  // Builder AI (M36)
  "ai.suggestFields": "Foreslå felter",
  "ai.suggestNone": "Ingen nye forslag.",
  "ai.add": "Legg til",
  "ai.formulaTitle": "Formel fra en beskrivelse",
  "ai.formulaPlaceholder": "f.eks. pris med 20 % mva, avrundet til 2 desimaler",
  "ai.formulaFieldName": "Navn på nytt felt",
  "ai.addCalculation": "Legg til beregningsfelt",
  "ai.suggestMapping": "Foreslå tilordning",
  "ai.draftTitle": "Utkast til arbeidsflyt med KI",
  "ai.draftPlaceholder": "f.eks. når en post opprettes, send den til min webhook",
  "ai.draftButton": "Utkast",
  "ai.draftCreated": "Utkastet ble opprettet deaktivert — se over og aktiver det.",

  // Global search (M42)
  "search.title": "Søk",
  "search.placeholder": "Søk i apper, tabeller og poster…",
  "search.noResults": "Ingen treff.",
  "search.hint": "Skriv minst 2 tegn.",

  // UX shell (M43)
  "app.tables": "Datatyper",
  "app.appMenu": "App",
  "app.documents": "Dokumenter",
  "app.email": "E-post",
  "app.exportZip": "Eksporter (.zip)",
  "app.terms": "Vilkår",
  "app.dataLicence": "Datalisens",

  // App main views (M44)
  "app.home": "Hjem",

  // SaaS consent (B33)
  "terms.updated": "Vilkårene våre er oppdatert.",
  "terms.review": "Se gjennom vilkårene",
  "terms.accept": "Godta",

  // Research consent (M37 phase 0)
  "research.title": "Forskning og forbedring",
  "research.consent": "Hjelp til med å forbedre appforslagene",
  "research.consentHint":
    "Deler strukturen i det du bygger — navn på typer og felter, og hvordan de henger sammen — aldri dataene i dem.",
  "research.accountHint":
    "Gjelder arbeidsområder du oppretter fra nå av; eksisterende beholder sin egen innstilling.",
  "research.unanswered": "Du har ikke svart på dette ennå.",
  "research.workspaceConsent": "Bidra med strukturen til dette arbeidsområdet",
  "research.withdrawHint":
    "Å slå dette av stopper innsamlingen og sletter det arbeidsområdet allerede har bidratt med.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Importer fra v1",
  "importV1.working": "Importerer…",
  "importV1.done": "Importerte {tables} tabell(er), {fields} felt og {records} poster.",
  "importV1.notCarried": "Det som ikke ble med:",

  // Guest hand-over link (B38)
  "claim.title": "Overta dette arbeidet",
  "claim.explainer":
    "En assistent bygde dette for deg. Det flyttes til kontoen din når du overtar — ingenting deles tilbake.",
  "claim.accept": "Legg til på kontoen min",
  "claim.signInFirst": "Logg inn eller opprett en konto nedenfor for å overta det.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Utvidelser",
  "plugins.hint":
    "Utvidelser legger til ekstra visninger laget av tredjeparter. Sidene deres kjører i hvert medlems nettleser, i en sandkasse, og ser bare postene medlemmet allerede kan se — installer bare kilder du stoler på.",
  "plugins.empty": "Ingen utvidelser installert.",
  "plugins.install": "Installer",
  "plugins.uninstall": "Avinstaller",
  "plugins.fetchFailed": "Manifestet kunne ikke hentes: {error}",
  "plugins.viewMissing": "Denne visningen kommer fra en utvidelse som ikke lenger er installert.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Fortsett med {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Her nå: {names}",
  "presence.someone": "Noen andre",

  // Force-released field claims (B47)
  "locks.revoked": "frigjort av en administrator",
  "locks.revokedDraft":
    "Den ulagrede endringen din i {fields} ble forkastet: en administrator frigjorde feltet slik at noen andre kunne redigere det.",
  "locks.title": "Hvem jobber nå",
  "locks.hint":
    "Felt som redaktører holder akkurat nå. Å frigjøre ett forkaster innehaverens ulagrede endring — bruk det når et skjema som står åpent blokkerer andre.",
  "locks.none": "Ingen holder et felt akkurat nå.",
  "locks.release": "Frigjør",
  "locks.expiresIn": "utløper om {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "i {table}",
  "locks.onRecord": "på en post i {table}",
  "locks.releaseConfirm":
    "Frigjøre {field}? Enhver ulagret endring {name} har gjort i det feltet blir forkastet.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "redigerer poster",
  "plugins.catalogue": "Tilgjengelig for installasjon",
  "plugins.choose": "Velg",
  "plugins.installed": "Installert",
  "plugins.about": "Les mer",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Katalogklargjøring (SCIM)",
  "scim.hint":
    "La katalogen din legge til og fjerne medlemmer i dette arbeidsområdet automatisk. Å fjerne noen i katalogen avslutter medlemskapet her — ikke kontoen, som kan tilhøre andre arbeidsområder.",
  "scim.endpoint": "Gi katalogen din denne URL-en:",
  "scim.empty": "Ingen katalogtilkobling ennå.",
  "scim.namePlaceholder": "Navn på tilkoblingen (f.eks. Entra, Okta)",
  "scim.create": "Opprett token",
  "scim.tokenOnce":
    "Token for {name}. Dette er eneste gang det vises — kopier det inn i katalogen din nå.",
  "scim.provisionsAs": "legger til folk som {role}",
  "scim.lastUsed": "sist brukt {when}",
  "scim.neverUsed": "ikke brukt ennå",
  "scim.revoke": "Trekk tilbake",
  "scim.revokeConfirm":
    "Trekke tilbake {name}? Katalogen din vil ikke lenger kunne legge til eller fjerne medlemmer, og de nåværende medlemmene blir.",
};
