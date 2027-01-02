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

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Last dette perspektivet",
  "data.perspectiveSaveInto":
    "Gi nytt navn og lagre gjeldende filtre, sortering og visning i dette perspektivet",
  "data.perspectiveDefault": "Standardperspektiv",
  "data.perspectiveMakeDefault": "Gjør til standard for alle",
  "data.perspectiveSharedClickPrivate": "Delt med arbeidsområdet – klikk for å gjøre privat",
  "data.perspectiveShare": "Del med alle i arbeidsområdet",
  "data.perspectivePublicLink": "Offentlig skrivebeskyttet lenke (alle med lenken)",
  "data.perspectiveDelete": "Slett perspektiv",
  "data.perspectiveMenu": "Perspektiver – lagrede visninger av disse dataene",
  "data.perspectiveLabel": "Perspektiv",
  "data.perspectiveNamePrompt": "Gi dette perspektivet et navn:",
  "data.displayAs": "Vis som",
  "data.viewTable": "Tabell",
  "data.filterMenu": "Filtrer – nøstede OG/ELLER-betingelser",
  "data.filterClear": "Fjern alle filtre",
  "data.issuesTitle": "Poster med en verdi feltet deres ikke lenger godtar",
  "data.issuesOnly": "Vis bare disse postene",
  "data.issuesStopOnly": "Slutt å vise bare postene med dette problemet",
  "data.fieldsSettings": "Felt, innstillinger og tilgangsrettigheter",
  "data.statsPanels": "Statistikkpaneler",
  "data.importExport": "Importer / eksporter data",
  "data.recalculate": "Beregn alle utregnede felt for denne datatypen på nytt",
  "data.sharedView": "Delt visning",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Klikk for å redigere direkte",
  "data.codePlaceholder": "Kode…",
  "data.findByCode": "Finn en post med koden",
  "data.columnOptions": "Kolonnevalg",
  "data.systemColumn": "Systemkolonne",
  "data.pageFirst": "Første side",
  "data.pagePrevious": "Forrige side",
  "data.pageNext": "Neste side",
  "data.pageLast": "Siste side",
  "data.pageNumber": "Sidetall",
  "data.rowsPerPage": "Rader per side",
  "data.searchPlaceholder": "Søk…",
  "data.groupBy": "Grupper rader etter et felt",
  "data.groupNone": "Ingen gruppering",
  "data.toggleColumns": "Vis / skjul kolonner",
  "data.sortBy": "Sorter etter:",
  "data.sortToggleDirection": "Bytt retning",
  "data.sortRemove": "Fjern",
  "data.sortAdd": "Legg til et sorteringsfelt",
  "data.sortAddOption": "＋ legg til sortering…",
  "data.editRowInPlace": "Rediger feltene i denne raden direkte, uten å åpne posten",
  "data.noFieldsYet": "Denne tabellen har ingen felt ennå.",
  "data.addFirstField": "Legg til det første feltet",
  "data.needsSchemaAccess": "Noen med skjematilgang må legge til ett før data kan legges inn.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Dine perspektiver",
  "data.perspectivesNoneYet": "Ingen ennå – lagre gjeldende visning nedenfor.",
  "data.perspectivesShared": "Delt med arbeidsområdet",
  "data.perspectiveSaveCurrent": "Lagre gjeldende som perspektiv…",
  "data.perspectiveDeleteConfirm": "Vil du slette perspektivet «{name}»?",
  "data.clearFilters": "Fjern filtre",
  "data.filter": "Filtrer",
  "data.issuesHeading": "Verdier feltet deres ikke lenger godtar",
  "data.issuesRecordCount": "{count} post(er)",
  "data.issuesPartial": "Talt i de første {scanned} postene – det kan være flere.",
  "data.exportAs": "Eksporter {label}",
  "data.importFrom": "Importer {label}",
  "data.recalculating": "Beregner på nytt…",
  "data.recalculateProgress": "{updated}/{scanned} oppdatert",
  "data.recalculateAction": "Beregn på nytt",
  "data.newEntry": "Ny post",
  "data.publicLink": "Offentlig lenke:",
  "data.copy": "Kopier",
  "data.revoke": "Opphev",
  "data.statsDescribingOne": "Beskriver den 1 valgte posten.",
  "data.statsDescribingMany": "Beskriver de {count} valgte postene.",
  "data.statsDescribingPartial":
    "Beskriver {count} av de {total} valgte postene – resten er på andre sider.",
  "data.statsDescribeAll": "Beskriv alle",
  "data.statsNone": "Ingen felt med statistikk på denne datatypen.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Noen andre",
  "data.noMatch": "Ingen treff",
  "data.save": "Lagre",
  "data.cancel": "Avbryt",
  "data.metaCreated": "Opprettet",
  "data.metaModified": "Endret",
  "data.sortAscending": "Sorter stigende",
  "data.sortDescending": "Sorter synkende",
  "data.sortClear": "Fjern sortering",
  "data.ungroup": "Opphev gruppering",
  "data.groupByThisField": "Grupper etter dette feltet",
  "data.hideColumn": "Skjul kolonne",
  "data.editField": "Rediger felt",
  "data.countResult": "resultat",
  "data.countResults": "resultater",
  "data.countRecord": "post",
  "data.countRecords": "poster",
  "data.pagePrefix": "Side",
  "data.pageOfTotal": "av {total}",
  "data.rowOnPageSelected": "Den 1 raden på denne siden er valgt.",
  "data.rowsOnPageSelected": "De {count} radene på denne siden er valgt.",
  "data.selectAllMatchingOne": "Velg den 1 samsvarende posten",
  "data.selectAllMatching": "Velg alle {total} samsvarende poster",
  "data.selectAllCapped": "(begrenset til de første {cap})",
  "data.search": "Søk",
  "data.groupByField": "Grupper etter {name}",
  "data.columns": "Kolonner",
  "data.columnsHidden": "{count} skjult",
  "data.columnsData": "Data",
  "data.columnsMetadata": "Metadata",
  "data.columnsAll": "Alle",
  "data.columnsNone": "Ingen",
  "data.showRows": "Vis",
  "data.perPage": "per side",
  "data.sortClearAll": "fjern",
  "data.openRecord": "Åpne",
  "data.viewRecord": "Vis",
  "data.editRecord": "Rediger",
  "data.quickEdit": "Hurtigredigering",
  "data.formAccordion": "Skjema",
  "data.formAccordionTitle":
    "Åpne hele redigeringsskjemaet som et trekkspill under denne raden – hvert felt, i kontekst",
  "data.deleteRecord": "Slett",
  "data.noResultsFor": "Ingen resultater for «{query}».",
  "data.noEntriesYet": "Ingen poster ennå.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Hjelp om synkroniseringsplanen",
  "schema.helpConnectorMatch": "Hjelp om koblingens samsvarsfelt",
  "schema.helpDeliveryMatch": "Hjelp om leveransens samsvarsfelt",
  "schema.helpCommaDecimals": "Hjelp om kommadesimaler",
  "schema.helpNumberBase": "Hjelp om tallbasen",
  "schema.helpListSeparator": "Hjelp om listeskilletegnet",
  "schema.helpCreateLink": "Hjelp om den offentlige opprettingslenken",
  "schema.helpReadOnly": "Hjelp om skrivebeskyttet",
  "schema.helpHelperField": "Hjelp om hjelpefelt",
  "schema.helpIndexing": "Hjelp om indeksering",
  "schema.helpInlineEdit": "Hjelp om direkte redigering",
  "schema.helpFieldEditor": "Hjelp om feltredigereren",
  "schema.helpTranslatable": "Hjelp om oversettbart",
  "schema.helpValuePattern": "Hjelp om verdimønsteret",
  "schema.helpPortalVisibility": "Hjelp om portalsynlighet",
  "schema.helpClosedPeriods": "Hjelp om lukkede perioder",
  "schema.helpRecordLabel": "Hjelp om postetiketten",
  "schema.helpRecordColour": "Hjelp om postfargen",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Synkroniser automatisk etter denne planen, skrevet som cron — {example} for hver time. Tomt betyr bare manuelt.",
  "schema.proseConnectorMatch":
    "En synkronisert rad hvis verdi allerede finnes her, oppdaterer den posten i stedet for å sette inn en ny.",
  "schema.proseDeliveryMatch":
    "En leveranse hvis verdi allerede finnes her, oppdaterer den posten i stedet for å lage en ny. Bare felt du tilordner ovenfor kan velges.",
  "schema.proseCommaDecimals":
    "Behandle komma som desimalskilletegn, slik at «1 234,56» blir 1234.56.",
  "schema.proseNumberBase":
    "Tolk heltall i denne basen (2–36) — 16 for heksadesimal, 2 for binær. Tomt betyr desimal.",
  "schema.proseListSeparator": "Del listeelementer på denne strengen i stedet for på komma.",
  "schema.proseCreateLink":
    "En hemmelig URL hvem som helst kan bruke til å sende inn én post til denne tabellen — uten konto, og uten tilgang til resten av appen.",
  "schema.proseReadOnly":
    "Ingen kan endre verdier etter oppretting — heller ikke administratorer. For maskinstyrte data eller data som skrives én gang.",
  "schema.proseHelperFieldA":
    "Beholder verdien, skjuler feltet: bort fra skjemaet, ut av kolonnelisten. For arbeidsdelene i en beregning — en delsum en formel trenger, en kode en import bærer med seg.",
  "schema.proseHelperFieldStrong": "Ikke en personverninnstilling",
  "schema.proseHelperFieldB":
    ": verdien er fortsatt med i eksporter og i API-et. For å holde den skjult for folk, sett feltets lesetillatelse i stedet.",
  "schema.proseIndexing":
    "Behold en indeks på dette feltet slik at filtrering og sortering holder seg raske etter hvert som tabellen vokser. Bygges i bakgrunnen; du kan fortsette å jobbe.",
  "schema.proseInlineEdit":
    "Rediger verdien i dette feltet direkte i tabellen ved å klikke på cellen (arvet direkte redigering). Tilbys ikke på skrivebeskyttede eller beregnede felt.",
  "schema.proseFieldEditor":
    "Hvilken kontroll folk bruker til å fylle ut dette feltet. En utvidelses redigerer endrer bare det — det som lagres er fortsatt denne felttypens egen verdi, validert på samme måte og lesbar for eksporter, formler og API-et enten utvidelsen er installert eller ikke.",
  "schema.proseTranslatable":
    "Poster kan bære oversettelser av dette feltet i appens innholdsspråk (M58); den lagrede verdien blir værende på standardspråket.",
  "schema.proseValuePattern":
    "Verdier må samsvare med dette regulære uttrykket, som sjekkes mens du skriver og igjen når posten lagres.",
  "schema.prosePortalVisibility":
    "Eksterne portalbrukere — folk uten plass i dette arbeidsområdet — kan sende inn poster her og se dem de selv har sendt inn, ikke noe mer.",
  "schema.proseClosedPeriods":
    "Poster datert på eller før avslutningsdagen er låst: ingen redigeringer, ingen slettinger, og ingenting nytt datert inn i perioden — undertabellrader låses sammen med forelderen sin. Å lukke en måned er å flytte dagen fremover; å gjenåpne er å flytte den tilbake, og begge havner i appens konfigurasjonshistorikk.",
  "schema.proseRecordLabel":
    "Feltene som utgjør visningsetiketten til hver post — overalt der en post navngis i stedet for å vises i sin helhet. Klikk på dem i den rekkefølgen du vil at de skal leses.",
  "schema.proseRecordColour":
    "Feltet hvis verdi farger hver post der en visning viser farge — kanten på en mappeflis, for eksempel. Enten et fargefelt, eller et hvilket som helst valgfelt som har farger satt på alternativene sine («blokkert» er rødt). Leses fra feltet hver gang det vises, så en endring i feltet endrer fargen umiddelbart.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Datatype",
  "schema.rename": "Gi nytt navn",
  "schema.fieldName": "Feltnavn",
  "schema.required": "påkrevd",
  "schema.unique": "unik",
  "schema.readOnly": "skrivebeskyttet",
  "schema.helperField": "hjelpefelt",
  "schema.indexed": "indeksert",
  "schema.inlineEdit": "direkte redigering",
  "schema.builtInEditor": "innebygd redigerer",
  "schema.translatable": "oversettbart",
  "schema.editableBy": "kan redigeres av",
  "schema.visibleTo": "synlig for",
  "schema.viewableBy": "kan ses av",
  "schema.save": "Lagre",
  "schema.cancel": "Avbryt",
  "schema.delete": "Slett",
  "schema.addField": "Legg til felt",
  "schema.editFieldTitle": "Rediger feltets innstillinger og tilgang",
  "schema.uniqueValues": "unike verdier",
  "schema.requiredConditionally": "påkrevd, betinget",
  "schema.roleRestricted": "rollebegrenset felt",
  "schema.valuePatternPlaceholder": "mønster (regex)",
  "schema.defaultPlaceholder": "standard",
  "schema.prefillsNewRecords": "Forhåndsutfyller nye poster",
  "schema.strandedWarning":
    "⚠ Å lagre dette ville etterlate {count}{more} post(er) med en verdi dette feltet ikke lenger ville godta — for eksempel «{sample}». Ingenting slettes: de blir værende, flagget, og vises i tabellens problemliste.",
  "schema.subTypes": "Undertyper",
  "schema.noSubTypes": "Ingen — poster av en undertype lever inne i en overordnet post.",
  "schema.addSubType": "Legg til undertype",
  "schema.newSubTypeName": "Navn på ny undertype",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "farge",
  "schema.reset": "tilbakestill",
  "schema.pageSize": "sidestørrelse",
  "schema.hideDisplayOnly": "Skjul (kun visning — ikke tilgangskontroll)",
  "schema.recordOpening": "Åpning av poster (arvet popup-redigerer)",
  "schema.opensAs": "åpnes som",
  "schema.popupMode": "popup-modus",
  "schema.popupWidth": "popup-bredde",
  "schema.hideOnRecordView": "Skjul i postvisningen (popup eller helside)",
  "schema.showAsTab": "vis som en fane på den overordnede posten (i stedet for en stablet seksjon)",
  "schema.membersSeeOwn": "medlemmer ser bare sine egne poster",
  "schema.membersEditOwn": "medlemmer redigerer bare sine egne poster",
  "schema.portalVisible": "synlig i portalen (eksterne brukere)",
  "schema.closedPeriod": "Lukket periode",
  "schema.closedThrough": "lukket til og med",
  "schema.recordsPerParent": "Poster per forelder (arvede objektbegrensninger)",
  "schema.childCountHint":
    "«Høyst» avviser posten som ville overskride det; «minst» avviser slettingen som ville falle under det — en forelder har ingen barn når den opprettes, så en nedre grense kan bare håndheves på vei ned.",
  "schema.recordLabel": "Postetikett",
  "schema.recordLabelHint":
    "Velg feltene (i rekkefølge) som navngir hver post overalt — relasjoner, søk, brødsmuler. Ikke satt = automatisk (første tekstfelt med en verdi).",
  "schema.recordColour": "Postfarge",
  "schema.noColourSources":
    "Legg til et fargefelt i denne tabellen, eller sett farger på alternativene i et valgfelt, for å bruke dette.",
  "schema.dataLicence": "Datalisens",
  "schema.overrideForTable": "Overstyr for denne tabellen",
  "schema.dataConnectors": "Datakoblinger",
  "schema.connectorsHint":
    "Hent rader fra en ekstern kilde inn i denne tabellen. Kildekolonner tilordnes felt etter navn. Et samsvarsfelt gjør en gjentatt synkronisering av samme verdi til en oppdatering i stedet for en ny rad; en plan synkroniserer automatisk i stedet for bare på forespørsel.",
  "schema.syncNow": "Synkroniser nå",
  "schema.addConnector": "Legg til kobling",
  "schema.matchOn": "samsvar på",
  "schema.syncSchedulePlaceholder": "cron (av)",
  "schema.syncSchedule": "Synkroniseringsplan",
  "schema.matchField": "Samsvarsfelt",
  "schema.deliveryMatchField": "Leveransens samsvarsfelt",
  "schema.inboundWebhook": "Innkommende webhook",
  "schema.webhookHint":
    "En URL som et eksternt system (n8n, Zapier, Stripe…) POSTer JSON til, og som oppretter eller oppdaterer én post her — uten konto, uten skjema.",
  "schema.incomingKeyPlaceholder": "innkommende JSON-nøkkel (customer.email)",
  "schema.revoke": "opphev",
  "schema.rotate": "roter",
  "schema.mintNewSecret": "Lag en ny hemmelighet — den gamle lenken slutter å virke",
  "schema.publicCreateLink": "Offentlig opprettingslenke",
  "schema.createLink": "Opprett lenke",
  "schema.portalUsersSee": "portalbrukere ser",
  "schema.acceptSubmissions": "ta imot innsendinger",
  "schema.remove": "fjern",
  "schema.valuePlaceholder": "verdi",
  "schema.valueOrMePlaceholder": "verdi eller {{me.email}}",
  "schema.optionLabelsIn": "alternativetiketter på",
  "schema.saveLabels": "Lagre etiketter",
  "schema.changeKindTo": "endre type til",
  "schema.commaDecimals": "kommadesimaler",
  "schema.radixPlaceholder": "base",
  "schema.numberBase": "Tallbase",
  "schema.separatorPlaceholder": "skilletegn",
  "schema.listSeparator": "Listeskilletegn",
  "schema.previewConversion": "Forhåndsvis konvertering",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Verdimønster",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "samsvar på {name}",
  "schema.addRule": "＋ legg til regel",
  "schema.portalRulesA":
    "Regler kombineres med OG. Verdier kan referere til den innloggede brukeren:",
  "schema.portalRulesB": "Det klassiske oppsettet: et e-postfelt som",
  "schema.portalRulesEquals": "er lik",
  "schema.portalRulesC": "viser hver kunde radene en utformer har lagt inn under adressen deres.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "lagre",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Ny {table}",
  "createLink.intro":
    "Fyll ut skjemaet nedenfor — det du sender inn går rett inn i arbeidsområdet.",
  "createLink.thanks": "Takk — det du sendte inn er registrert.",
  "createLink.again": "Send inn en til",
  "createLink.loading": "Laster…",
  "createLink.gone":
    "Dette skjemaet er ikke tilgjengelig. Lenken kan være trukket tilbake, eller adressen kan være ufullstendig.",
  "share.loading": "Laster…",
  "share.poweredBy": "Drevet av Simitless",
  "share.readOnly": "{table} · skrivebeskyttet",
  "share.noEntries": "Ingen oppføringer.",
  "share.viewGone":
    "Denne visningen er ikke tilgjengelig. Publiseringen kan være trukket tilbake, eller adressen kan være ufullstendig.",
  "share.pageGone":
    "Denne siden er ikke tilgjengelig. Publiseringen kan være trukket tilbake, eller adressen kan være ufullstendig.",
  "invite.loading": "Laster invitasjonen…",
  "invite.join": "Bli med i {workspace}",
  "invite.asRole": "Du er invitert som {role}.",
  "invite.accept": "Godta invitasjonen",
  "invite.needsAccount": "Logg inn eller opprett en konto nedenfor for å godta den.",
  "invite.spentAccepted":
    "Denne invitasjonen er allerede brukt. Logg inn, så skal arbeidsområdet vente på deg.",
  "invite.spentDeclined": "Denne invitasjonen ble avslått. Be den som sendte den om en ny.",
  "invite.spentExpired": "Denne invitasjonen har utløpt. Be den som sendte den om en ny.",
  "invite.unknown": "Denne invitasjonslenken er ikke gyldig. Be den som sendte den om en ny.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Laster…",
  "portal.pages": "Sider",
  "portal.allPages": "← Alle sider",
  "portal.checkInbox": "Sjekk innboksen din",
  "portal.checkInboxBody":
    "Hvis {email} kan brukes her, har vi sendt en lenke dit. Følg lenken for å logge inn.",
  "portal.backToLogin": "Tilbake til innlogging",
  "portal.signInOrCreate": "Logg inn, eller opprett en konto for å komme i gang.",
  "portal.signInOnly": "Logg inn for å fortsette.",
  "portal.createAccount": "Opprett konto",
  "portal.logIn": "Logg inn",
  "portal.logOut": "Logg ut",
  "portal.yourName": "Navnet ditt",
  "portal.email": "E-post",
  "portal.password": "Passord (8+ tegn)",
  "portal.emailMeALink": "Send meg en lenke på e-post",
  "portal.noPassword": "Ingen passord? Send meg heller en innloggingslenke på e-post",
  "portal.usePassword": "Bruk passord i stedet",
  "portal.submit": "Send inn",
  "portal.save": "Lagre",
  "portal.cancel": "Avbryt",
  "portal.edit": "Rediger",
  "portal.emptyOwn": "Du har ikke lagt til noe ennå.",
  "portal.emptyAll": "Ingenting her ennå.",
  "portal.verifyTitle": "Bekreft e-postadressen din.",
  "portal.verifyBody":
    "Vi har sendt en bekreftelseslenke til innboksen din. Når du bekrefter den, dukker oppføringene dine opp her.",
  "portal.noTables": "Denne portalen har ingen datatyper ennå.",
  "portal.unavailable":
    "Denne portalen er ikke tilgjengelig. Lenken kan være fjernet, eller adressen kan være ufullstendig.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Laster…",
  "openApp.poweredBy": "Drevet av Simitless",
  "openApp.openApp": "Åpne appen →",
  "openApp.protected": "Denne appen er beskyttet",
  "openApp.passphrase": "Passordfrase",
  "openApp.open": "Åpne",
  "openApp.introduceYourself": "Utgiveren av denne appen ber besøkende presentere seg.",
  "openApp.captureName": "Navn",
  "openApp.captureEmail": "E-post",
  "openApp.capturePhone": "Telefon",
  "openApp.continue": "Fortsett",
  "openApp.requestJoin": "Be om å bli med i dette arbeidsområdet",
  "openApp.joinSent": "Forespørselen er sendt — en administrator vil se på den.",
  "openApp.signInToRequest": "Logg inn for å be om tilgang",
  "openApp.contentLanguage": "Innholdsspråk",
  "openApp.langDefault": "standard",
  "openApp.submitEntry": "+ Send inn en oppføring",
  "openApp.entryRecorded": "Takk — oppføringen din er registrert.",
  "openApp.noRecords": "Ingen oppføringer ennå.",
  "openApp.footer": "Offentlig skrivebeskyttet visning · drevet av Simitless ·",
  "openApp.termsLink": "Vilkår og datalisens",
  "legal.publicOnly": "Denne siden finnes bare for offentlige apper.",
  "legal.title": "Bruksvilkår og datalisens",
  "legal.composedA": "Satt sammen automatisk ut fra det",
  "legal.composedB": " oppgir.",
  "legal.theApp": "Applikasjonen",
  "legal.noDescription": "(ingen beskrivelse angitt ennå)",
  "legal.operator": "Operatør",
  "legal.aWorkspace": "Et Simitless-arbeidsområde",
  "legal.administeredBy": ", administrert av {name}",
  "legal.contactOperator": ". Kontakt operatøren gjennom applikasjonen selv.",
  "legal.access": "Tilgang",
  "legal.publiclyReadable": "Denne applikasjonen er offentlig lesbar.",
  "legal.visitorsMaySubmit":
    "Besøkende kan også sende inn nye oppføringer; det som sendes inn går gjennom operatørens datastruktur og kan modereres eller fjernes.",
  "legal.membersOnlyWrite":
    "Bare medlemmer av arbeidsområdet kan legge til eller endre oppføringer.",
  "legal.dataLicence": "Datalisens",
  "legal.providedUnder": "Dataene som publiseres her, tilbys under",
  "legal.attribution": "Navngivelse er påkrevd.",
  "legal.noCommercial": "Kommersiell bruk er ikke tillatt.",
  "legal.noModified": "Videreformidling i endret form er ikke tillatt.",
  "legal.shareAlike": "Avledede data må beholde samme lisens.",
  "legal.noLicence":
    "Ingen uttrykkelig datalisens er angitt — alle rettigheter forbeholdes operatøren om ikke annet er oppgitt.",
  "legal.operatorTerms": "Operatørens vilkår",
  "legal.additionalTerms": "Operatøren publiserer tilleggsvilkår:",
  "legal.platform": "Plattform",
  "legal.hosted":
    "Driftes på Simitless. Plattformen lagrer dataene på vegne av operatøren og gjør ingen rettigheter gjeldende over dem.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Meny",
  "shell.closeMenu": "Lukk menyen",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (i {field})",
  "presence.reading": "{name} (leser)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Standardvisning",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Dine data",
  "portal.download": "Last ned en kopi",
  "portal.eraseMe": "Fjern tilgangen min",
  "portal.eraseConfirm":
    "Fjerne tilgangen din til denne appen? Poster du har sendt inn blir hos appens eier, men er ikke lenger knyttet til kontoen din.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Personer i {org}",
  "portal.orgAdmin": "administrator",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Skriv inn den sekssifrede koden fra autentiseringsappen din.",
  "auth.twoFactorCode": "Sekssifret kode",
  "auth.twoFactorVerify": "Bekreft",
  "auth.twoFactorHint": "Mistet telefonen? Skriv inn en av gjenopprettingskodene dine i stedet.",
  "auth.twoFactorBad": "Koden ble ikke godtatt.",
  "account.twoFactor": "Tofaktorautentisering",
  "account.twoFactorBody":
    "Be om en kode fra autentiseringsappen i tillegg til passordet når du logger inn.",
  "account.twoFactorEnabled": "Tofaktorautentisering er på.",
  "account.twoFactorTurnOn": "Slå på tofaktor",
  "account.twoFactorTurnOff": "Slå av tofaktor",
  "account.twoFactorScan":
    "Skann dette i autentiseringsappen, eller lim inn adressen der, og bekreft med koden den viser.",
  "account.twoFactorCode": "Sekssifret kode",
  "account.twoFactorConfirm": "Bekreft kode",
  "account.twoFactorCodesTitle": "Gjenopprettingskoder",
  "account.twoFactorCodesBody":
    "Oppbevar disse trygt. Hver av dem logger deg inn én gang hvis du mister telefonen, og de vises bare nå.",
  "account.twoFactorOn": "Tofaktorautentisering er nå på.",
  "account.twoFactorOff": "Tofaktorautentisering er nå av.",
  "account.twoFactorFailed": "Passordet ble ikke godtatt.",
  "account.twoFactorBadCode": "Koden ble ikke godtatt.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Passnøkler",
  "account.passkeysBody":
    "Logg inn med fingeravtrykk, ansikt eller en sikkerhetsnøkkel. En passnøkkel kan ikke phishes: nettleseren sjekker nettstedet før den brukes.",
  "account.passkeyName": "Gi denne passnøkkelen et navn",
  "account.passkeyAdd": "Legg til en passnøkkel",
  "account.passkeyAdded": "Passnøkkel lagt til.",
  "account.passkeyFailed": "Denne passnøkkelen kunne ikke legges til.",
  "account.passkeyRemove": "Fjern",
  "account.passkeyNone": "Ingen passnøkler ennå.",
  "account.passkeySynced": "synkronisert",
  "account.passkeyThisDevice": "bare denne enheten",
  "account.passkeyUnnamed": "Passnøkkel uten navn",
  "account.passkeyOnlyOne":
    "Dette er din eneste passnøkkel. Legg til en til på en annen enhet — en passnøkkel som bare finnes på én enhet, forsvinner med den.",
  "auth.passkeySignIn": "Logg inn med en passnøkkel",
  "auth.passkeyFailed": "Den passnøkkelen logget deg ikke inn.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Bekreft at det er deg",
  "stepUp.body":
    "Dette gir fra seg mye data på én gang, så vi spør igjen. Svaret ditt gjelder i {minutes} minutter.",
  "stepUp.confirm": "Bekreft",
  "stepUp.cancel": "Avbryt",
  "stepUp.failed": "Det ble ikke godtatt.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Enheter",
  "account.devicesBody":
    "Nettlesere denne kontoen har logget inn fra. En ny utløser en e-post, så du får vite det hvis noen andre bruker passordet ditt. Å glemme en betyr at neste innlogging derfra behandles som ny.",
  "account.deviceForget": "Glem",
  "account.deviceNone": "Ingen enheter registrert ennå.",
  "account.deviceUnknownNetwork": "ukjent nettverk",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Bekreft hos identitetsleverandøren din",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Endringen din ble ikke lagret — serveren kunne ikke nås. Sjekk tilkoblingen og prøv igjen.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Ikke sendt ennå — du ser ut til å være frakoblet. Det sendes når tilkoblingen er tilbake; la denne fanen stå åpen.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Merk denne posten",
  "data.selectAllRows": "Merk alle postene på denne siden",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Tabellnavn",
  "schema.fieldKindLabel": "Felttype",
  "schema.connectorKindLabel": "Koblingstype",
  "schema.mapToFieldLabel": "Feltet denne nøkkelen svarer til",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Navn på arbeidsområdet",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Rolle for dette medlemmet",
  "members.roleForInviteLabel": "Rolle for personen du inviterer",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Oppbevart på denne enheten",
  "capture.notRecordsYet":
    "Registrert uten forbindelse. Dette blir ikke poster før serveren tar imot dem.",
  "capture.waiting": "{count} venter på å bli sendt.",
  "capture.refused": "{count} ble ikke tatt imot",
  "capture.retry": "Prøv igjen",
  "capture.discard": "Forkast",
  "capture.taken": "Oppbevart på denne enheten – det sendes når du er tilkoblet igjen.",
  "capture.unavailable":
    "Denne nettleseren kan ikke oppbevare noe frakoblet, så lagring krever forbindelse.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Hvor du er",
  "app.tablesNav": "Datatyper i denne applikasjonen",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Handlinger",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Dette endrer hvor pålogging og tilbakestilling av passord går, så vi spør igjen først. Svaret ditt gjelder i {minutes} minutter.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Vi finner ikke den siden",
  "notFound.body":
    "Adressen kan være feilskrevet, siden kan ha fått nytt navn eller blitt fjernet, eller du har kanskje ikke tilgang til den.",
  "notFound.home": "Gå til arbeidsområdene mine",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Rediger appen",
  "build.done": "Ferdig med redigering",
  "build.banner": "Du redigerer denne appen. De som bruker den, ser ikke disse kontrollene.",
  "app.nothingYet": "Ingenting er satt opp her ennå.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Beskrivelse – vises under feltets navn",
  "schema.fieldUnit": "Enhet (kg, €, t)",
  "schema.fieldHelp": "Hjelp – lengre veiledning, vises under inndatafeltet",
  "schema.fieldDefault": "Standardverdi for nye poster",
  "schema.moveEarlier": "Tidligere",
  "schema.moveLater": "Senere",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Endringer lagres etter hvert som du gjør dem.",
  "autosave.pending": "Lagres straks…",
  "autosave.saving": "Lagrer…",
  "autosave.saved": "Alle endringer er lagret.",
  "autosave.failed": "Ikke lagret ennå.",
  "autosave.done": "Ferdig",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Visning",
  "data.moreActions": "Flere handlinger for denne posten",
  "data.confirmDeleteRecord": "Slette denne posten?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Bredde i skjemaet",
  "schema.widthHalf": "Halve raden",
  "schema.widthFull": "Hele raden",
  "schema.widthThird": "En tredjedel av raden",
  "schema.fieldSection": "Start en ny del her, med tittelen",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Start en ny fane her, med tittelen",
  "schema.hideLabel": "Skjul navnet i skjemaet",
  "form.tabHasError": "Noe på denne fanen trenger oppmerksomhet",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "En fast verdi",
  "schema.defaultNone": "Ingen standardverdi",
  "schema.defaultToday": "Dagen posten opprettes",
  "schema.defaultYesterday": "Dagen før",
  "schema.defaultTomorrow": "Dagen etter",
  "schema.defaultNow": "Øyeblikket posten opprettes",
  "schema.defaultCurrentUser": "Den som oppretter posten",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "En halvtime, fra posten opprettes",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Tidssone",
  "wsSettings.zoneUnset": "Ikke angitt (leses som UTC)",
  "wsSettings.defaultZoneHint":
    "Hvem sin kalender «i dag» betyr når ingen sitter ved en skjerm: en arbeidsflyt, en webhook, en lagret regel. Alle ser fortsatt datoer og klokkeslett i sin egen tidssone.",
  "wsSettings.useMyZone": "Bruk min ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Egne domener",
  "domains.intro":
    "Åpne dette fra en egen adresse. Legg til et domene, bevis at det er ditt (en DNS TXT-oppføring eller en fil på nettstedet), og pek det deretter mot denne plattformen.",
  "domains.failed": "Verifiseringen mislyktes",
  "domains.wholeWorkspace": "Hele arbeidsområdet",
  "domains.appGone": "en app som ikke finnes lenger",
  "domains.opens": "Åpner",
  "domains.verified": "verifisert",
  "domains.failing": "kontrollen feiler",
  "domains.failingUntil": "kontrollen feiler, utløper om {days} dager",
  "domains.expired": "utløpt",
  "domains.pending": "venter",
  "domains.recheck": "Kontroller på nytt",
  "domains.verify": "Verifiser",
  "domains.remove": "Fjern",
  "domains.dnsRecord": "DNS TXT-oppføring",
  "domains.orHttp": "eller server den verdien som ren tekst på",
  "domains.lastCheck": "Siste kontroll: {error}",
  "domains.name": "Domenenavn",
  "domains.add": "Legg til domene",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Kjører etter tiden i {zone}",
  "schedule.zoneUnset": "Kjører etter UTC: dette arbeidsområdet har ingen tidssone angitt",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "La denne oppføringen stå. Domenet kontrolleres på nytt hver dag, og dette er beviset som fortsatt virker når det peker hit.",
  "domains.httpUntil": "Filen virker bare til domenet peker hit.",
  "domains.pointHere": "Pek det hit:",
  "domains.pointApex":
    "For et domene uten underdomene (example.com), der CNAME ikke er tillatt, bruk en ALIAS- eller ANAME-oppføring til {target}, eller en A-oppføring til adressen.",
  "domains.verifiedKeep": "Behold TXT-oppføringen, som kontrolleres hver dag:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "i drift",
  "domains.notReaching": "peker ikke hit ennå",
  "domains.reachHint":
    "Navnet er ditt, men dette nettstedet svarer ikke på det ennå. Legg til oppføringen nedenfor og sjekk på nytt. En ny oppføring kan ta litt tid før den er synlig overalt.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Kontoen din administreres på {platform}",
  "confined.body":
    "{domain} er adressen til ett arbeidsområde. Å logge inn her åpner det arbeidsområdet og ingenting annet. Passord, totrinnsbekreftelse, varsler og andre arbeidsområder finner du på {platform}.",
  "confined.open": "Åpne kontoen min på {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Logg inn via {platform}",
  "handover.doorHint":
    "For en passnøkkel eller organisasjonens pålogging, eller hvis du allerede er logget inn der.",
  "handover.failed": "Den påloggingen kunne ikke fullføres. Prøv igjen.",
  "handover.signInFor": "Logg inn for å fortsette til {domain}",
  "handover.askTitle": "Logge inn på {domain}?",
  "handover.askBody":
    "{domain} drives av en av kundene våre. Hvis du fortsetter, vil det kjenne deg som {email}.",
  "handover.continue": "Fortsett som {email}",
  "handover.cancel": "Ikke logg inn der",
  "handover.working": "Logger deg inn på {domain}…",
  "handover.unknownDomain":
    "{domain} er ikke et nettsted vi betjener, så det er ingenting å logge inn på.",
  "handover.incomplete":
    "Denne lenken er ufullstendig. Gå tilbake til nettstedet du kom fra, og velg å logge inn på nytt.",
  "handover.error": "Vi kunne ikke logge deg inn på {domain}. Gå tilbake dit og prøv igjen.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Du logger inn, eller oppretter en konto, på {platform} og kommer rett tilbake hit.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Et nytt passord settes på {platform}, ikke her.",
  "auth.resetElsewhereLink": "Fortsett på {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Før dette må vi sjekke at det fortsatt er deg. Det gjøres på {platform}, og du kommer rett tilbake hit.",
  "stepUp.elsewhereContinue": "Fortsett på {platform}",
  "handover.proofTitle": "Bekreft at det er deg, for {domain}",
  "handover.proofBody":
    "{domain} ba oss sjekke at det fortsatt er deg før det gir fra seg noe. Når du har bekreftet, går du rett tilbake dit.",
  "handover.proofButton": "Bekreft at det er deg",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Ingen tilgang til {app}",
  "portal.noAccessBody": "Du er logget inn som {email}. Den kontoen har ikke fått tilgang her.",
  "portal.noAccessHint": "Hvis du fikk tilgang med en annen adresse, logg ut og logg inn med den.",
  "portal.useAnotherAccount": "Logg ut og bruk en annen konto",

  // B138 — a portal that could not be read
  "portal.loadFailed": "Denne siden kunne ikke lastes. Sjekk tilkoblingen og prøv igjen.",
  "portal.retry": "Prøv igjen",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "via {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Denne invitasjonen gjelder {email}. Logg inn med den adressen for å komme inn.",
  "portal.noAccessUnconfirmed":
    "Denne adressen er ikke bekreftet ennå. Hvis du er invitert hit, bekreft den først: det holder å logge inn med en lenke som sendes til den på e-post.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Inviter personer",
  "portalInvite.noPortal":
    "For å invitere personer må du først vise en tabell i portalen: kryss av for «synlig i portalen» i tabellens innstillinger.",
  "portalInvite.addressesLabel": "E-postadresser som skal inviteres",
  "portalInvite.addressesPlaceholder":
    "E-postadresser — én per linje eller atskilt med komma, opptil {max} om gangen",
  "portalInvite.orgLabel": "Organisasjon for de inviterte",
  "portalInvite.noOrg": "ingen organisasjon",
  "portalInvite.roleLabel": "Rolle i organisasjonen",
  "portalInvite.roleAdmin": "organisasjonens administrator",
  "portalInvite.resultMailed":
    "Invitert: {count}. Portalens adresse sendes til hver av dem på e-post.",
  "portalInvite.resultNotMailed": "Invitert: {count}. Ingen e-post er sendt.",
  "portalInvite.resultAlready": "Allerede invitert: {list}.",
  "portalInvite.resultHasAccess": "Har allerede tilgang: {list}.",
  "portalInvite.resultInvalid": "Ikke en e-postadresse: {list}.",
  "portalInvite.addressMail": "Inviterte personer logger inn på:",
  "portalInvite.addressNoMail":
    "Denne serveren sender ikke e-post. Be dem du inviterer om å logge inn, med adressen du inviterte, på:",
  "portalInvite.copied": "Kopiert ✓",
  "portalInvite.pendingTitle": "Invitert, ikke logget inn ennå ({count})",
  "portalInvite.emailedOn": "e-post sendt {date}",
  "portalInvite.notEmailed": "ingen e-post sendt",
  "portalInvite.send": "Send e-post",
  "portalInvite.sendAgain": "Send på nytt",
  "portalInvite.revokeConfirm": "Trekke tilbake invitasjonen til {email}?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Sist oppdatert {date}",
  "stamp.title": "Tatt i bruk {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "automatisering «{name}»",
  "history.byDeletedAutomation": "en slettet automatisering",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "datakobling «{name}»",
  "history.byDeletedConnector": "en slettet datakobling",
  "history.byWebhook": "innkommende webhook",
  "history.byForm": "offentlig opprettingslenke",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Du prøver Simitless uten konto. Alt du lager her blir tatt vare på så snart du oppretter en.",
  "guest.keep": "Behold arbeidet mitt",
  "guest.signOutConfirm":
    "Du har ikke opprettet en konto ennå. Hvis du logger ut, kan du ikke komme tilbake til dette arbeidsområdet. Logge ut likevel?",

  // B168: a record's timeline
  "timeline.title": "Tidslinje",
  "timeline.all": "Alt",
  "timeline.changes": "Endringer",
  "timeline.comments": "Kommentarer",
  "timeline.emails": "E-post",
  "timeline.related": "Koblede poster",
  "timeline.created": "Posten ble opprettet",
  "timeline.changed": "Posten ble endret",
  "timeline.restored": "Tidligere versjon gjenopprettet",
  "timeline.emptied": "tømt",
  "timeline.emailTo": "E-post til {address}",
  "timeline.emailHidden":
    "En e-post om posten. Teksten vises ikke fordi den kan sitere et felt som er skjult for deg.",
  "timeline.emailFailed": "Ikke sendt",
  "timeline.emailLogged": "Ikke sendt: ingen e-postserver er satt opp",
  "timeline.earlier": "Vis tidligere",
  "timeline.empty": "Ingenting her ennå.",
  "schema.timelineDate": "Dato på andre posters tidslinje",
  "schema.timelineAdded": "når posten ble lagt til",
  "schema.timelineNever": "ikke vis dem der",
  "schema.timelineHint":
    "En post i denne tabellen vises på tidslinjen til hver post den er koblet til eller ligger under.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Hold begge sider i takt",
  "twoWay.intro":
    "Endringer her skrives til tjenesten, og endringer der hentes hit. En post som slettes på den ene siden, blir på den andre.",
  "twoWay.field": "Felt",
  "twoWay.column": "Kolonne i tjenesten",
  "twoWay.direction": "Hvilken vei",
  "twoWay.off": "Synkes ikke",
  "twoWay.both": "Begge veier",
  "twoWay.in": "Hentes bare hit",
  "twoWay.out": "Sendes bare",
  "twoWay.match": "Poster er de samme når dette er likt",
  "twoWay.prefer": "Når begge sider har endret samme felt",
  "twoWay.preferThere": "Behold tjenestens verdi",
  "twoWay.preferHere": "Behold verdien her",
  "twoWay.save": "Lagre",
  "twoWay.preview": "Vis hva en synkronisering ville gjøre",
  "twoWay.stop": "Bare hent poster",
  "twoWay.wouldDo": "Ingenting er skrevet ennå. En synkronisering ville gjøre dette:",
  "twoWay.nothing": "Begge sider stemmer allerede",
  "twoWay.inserted": "Lagt til her: {count}",
  "twoWay.updated": "Endret her: {count}",
  "twoWay.sentNew": "Lagt til i tjenesten: {count}",
  "twoWay.sentChanged": "Endret i tjenesten: {count}",
  "twoWay.conflicts": "Felt endret på begge sider: {count}",
  "twoWay.gone": "Slettet på den ene siden, beholdt på den andre: {count}",
  "twoWay.unclear": "Utelatt, fordi det de matches på er tomt eller delt: {count}",
  "twoWay.waiting": "Venter til neste synkronisering: {count}",
  "twoWay.failed": "Avvist: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Opplysninger",
  "recordPage.numbers": "Nøkkeltall",
  "recordPage.timeline": "Tidslinje",
  "recordPage.comments": "Kommentarer",
  "recordPage.history": "Historikk",
  "recordPage.links": "Referert fra",
  "recordPage.none": "Ingenting her ennå.",
  "recordPage.add": "Legg til",
  "recordPage.all": "Vis alle {count}",
  "recordPage.fewer": "Vis færre",
  "recordPage.arrange": "Ordne siden",
  "recordPage.columns": "Kolonner",
  "recordPage.column": "Kolonne {number}",
  "recordPage.top": "Øverst, full bredde",
  "recordPage.narrow": "Smal",
  "recordPage.wide": "Bred",
  "recordPage.addBlock": "Legg til en blokk…",
  "recordPage.blockTitle": "Blokkens tittel",
  "recordPage.place": "Hvor {name} skal stå",
  "recordPage.up": "Flytt {name} opp",
  "recordPage.down": "Flytt {name} ned",
  "recordPage.remove": "Fjern {name}",
  "recordPage.folded": "Starter sammenfoldet",
  "recordPage.chooseFields": "Felter",
  "recordPage.restHint": "Kryss av ingen for å vise alle felter som ingen annen blokk viser.",
  "recordPage.firstHint": "Kryss av ingen for å vise de fire første.",
  "recordPage.order": "Rekkefølge for {name}",
  "recordPage.newest": "Vanlig rekkefølge",
  "recordPage.save": "Lagre siden",
  "recordPage.cancel": "Avbryt",
  "recordPage.standard": "Tilbake til standardsiden",
  "data.compact": "Kompakte rader",

  // B179 — issued records
  "issue.button": "Utstede",
  "issue.confirm": "Utsted nå",
  "issue.draft": "Et utkast. Nummeret gis når det utstedes.",
  "issue.warning":
    "Det får neste nummer og kan ikke lenger endres eller slettes. En feil rettes deretter med en annen post, for eksempel en kreditnota.",
  "issue.done": "Utstedt som {number}. Innholdet kan ikke lenger endres.",
  "issue.rule": "Utstedte poster",
  "issue.ruleHelp": "Hjelp om utstedte poster",
  "issue.ruleProse":
    "For fakturaer, kreditnotaer og annet som nummereres og deretter er låst. En utstedt post får neste nummer uten hull. Deretter kan bare feltene som er krysset av her endres, og den kan ikke slettes. Formlene beholder verdien sin.",
  "issue.numberIn": "Nummer i",
  "issue.never": "poster utstedes ikke",
  "issue.dateIn": "dato i",
  "issue.prefix": "begynner med",
  "issue.digits": "sifre",
  "issue.first": "første nummer",
  "issue.open": "Kan fortsatt endres etterpå",
  "recordPage.copies": "Kopieres til en ny",

  "issue.unnumbered": "Utkast",
  // B180 — themes
  "theme.title": "Tema",
  "theme.hint": "Hvordan appen ser ut, overalt der den vises.",
  "theme.choose": "Velg et tema",
  "theme.close": "Lukk",
  "theme.build": "Tilpass det etter din smak",
  "theme.buildClose": "Skjul valgene",
  "theme.remove": "Ingen tema",
  "theme.onlyYou": "Bare du ser dette til du lagrer.",
  "theme.save": "Lagre temaet",
  "theme.cancel": "Avbryt",
  "theme.inLight": "I lys modus",
  "theme.inDark": "I mørk modus",
  "theme.colours": "Farger",
  "theme.main": "Hovedfarge",
  "theme.accent": "Andre farge",
  "theme.page": "Sidens bakgrunn",
  "theme.panel": "Paneler",
  "theme.text": "Tekst",
  "theme.readable":
    "Tekst og lenker gjøres mørkere der de ellers ikke kan leses. Mørk modus regnes ut fra disse fargene.",
  "theme.lightened": "Bakgrunner må være lyse, så denne ble gjort lysere.",
  "theme.borders": "Rammer",
  "theme.border": "Linjer",
  "theme.border.none": "Ingen",
  "theme.border.light": "Svake",
  "theme.border.strong": "Tydelige",
  "theme.borderWidth": "Tykkelse",
  "theme.borderWidth.thin": "Tynn",
  "theme.borderWidth.thick": "Tykk",
  "theme.ownBorderColor": "En egen farge",
  "theme.borderColor": "Rammefarge",
  "theme.shapes": "Former",
  "theme.corners": "Hjørner",
  "theme.corners.square": "Rette",
  "theme.corners.slight": "Litt avrundet",
  "theme.corners.normal": "Normale",
  "theme.corners.round": "Svært avrundet",
  "theme.depth": "Dybde",
  "theme.depth.flat": "Flatt",
  "theme.depth.soft": "Myke skygger",
  "theme.depth.deep": "Dype skygger",
  "theme.spacing": "Avstand",
  "theme.spacing.compact": "Kompakt",
  "theme.spacing.normal": "Normal",
  "theme.spacing.roomy": "Luftig",
  "theme.letters": "Bokstaver",
  "theme.fontText": "Skrift for tekst",
  "theme.fontTitle": "Skrift for titler",
  "theme.font.system": "Leserens egen",
  "theme.font.serif": "Med seriffer",
  "theme.font.mono": "Skrivemaskin",
  "theme.size": "Størrelse",
  "theme.size.small": "Liten",
  "theme.size.normal": "Normal",
  "theme.size.large": "Stor",
  "theme.sampleTitle": "Kunder",
  "theme.sampleText": "Besøk på tirsdag",
  "theme.sampleNote": "Endret i dag",
  "theme.sampleButton": "Legg til",
  "theme.sampleTag": "Ny",
};
