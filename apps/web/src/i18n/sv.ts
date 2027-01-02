import type { TranslationKey } from "./en";

/** Swedish UI strings. */
export const sv: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Logga ut",
  "shell.loading": "Läser in…",
  "shell.notifications": "Aviseringar",
  "shell.markAllRead": "Markera alla som lästa",
  "shell.noNotifications": "Inga aviseringar.",

  "auth.signInTitle": "Logga in på ditt konto",
  "auth.signUpTitle": "Skapa ditt konto",
  "auth.forgotTitle": "Återställ ditt lösenord",
  "auth.name": "Namn",
  "auth.email": "E-post",
  "auth.password": "Lösenord (minst 8 tecken)",
  "auth.signIn": "Logga in",
  "auth.signUp": "Skapa konto",
  "auth.sendResetLink": "Skicka återställningslänk",
  "auth.resetSent": "Om adressen har ett konto är en länk på väg.",
  "auth.toSignUp": "Inget konto ännu? Skapa ett",
  "auth.toSignIn": "Har du redan ett konto? Logga in",
  "auth.forgotLink": "Glömt lösenordet?",
  "auth.newPasswordTitle": "Välj ett nytt lösenord",
  "auth.newPassword": "Nytt lösenord (minst 8 tecken)",
  "auth.setNewPassword": "Spara nytt lösenord",
  "auth.resetDone": "Ditt lösenord har uppdaterats. Du kan logga in nu.",
  "auth.goToSignIn": "Till inloggningen",
  "auth.invalidResetLink": "Länken är ogiltig eller ofullständig.",

  "workspaces.title": "Dina arbetsytor",
  "workspaces.newPlaceholder": "Namn på ny arbetsyta",
  "workspaces.create": "Skapa",
  "workspaces.welcomeTitle": "Välkommen till Simitless!",
  "workspaces.welcomeBody":
    "En arbetsyta samlar dina appar, deras data och personerna du delar dem med. Skapa din första arbetsyta för att komma igång — du kan byta namn när som helst.",

  "workspace.apps": "appar",
  "workspace.settings": "Inställningar",
  "workspace.noApps": "Inga appar ännu — skapa en nedan.",
  "workspace.searchApps": "Sök appar…",
  "workspace.allLabels": "Alla",
  "workspace.noAppsMatch": "Inga appar matchar.",
  "workspace.newAppPlaceholder": "Namn på ny app",
  "workspace.create": "Skapa",

  "members.title": "Medlemmar",
  "members.you": "(du)",
  "members.online": "online",
  "members.offline": "offline",
  "members.leave": "Lämna",
  "members.remove": "Ta bort",
  "members.leaveConfirm": "Lämna den här arbetsytan?",
  "members.removeConfirm": "Ta bort {name} från arbetsytan?",
  "members.pending": "Väntande inbjudningar",
  "members.revoke": "Återkalla",
  "members.invite": "Bjud in",
  "members.role.viewer": "läsare",
  "members.role.member": "medlem",
  "members.role.admin": "admin",
  "members.role.owner": "ägare",

  "wsSettings.title": "Arbetsytans inställningar",
  "wsSettings.general": "Allmänt",
  "wsSettings.rename": "Byt namn",
  "wsSettings.saved": "Sparat.",
  "wsSettings.profile": "Profil",
  "wsSettings.postalAddress": "Huvudsaklig postadress",
  "wsSettings.website": "Webbplatsadress",
  "wsSettings.supportContact": "Supportkontakt",
  "wsSettings.defaultLanguage": "Standardspråk",
  "wsSettings.saveProfile": "Spara profil",
  "wsSettings.yourRole": "Din roll:",
  "wsSettings.danger": "Farozon",
  "wsSettings.dangerBody":
    "Att radera en arbetsyta tar bort alla dess appar, poster och historik permanent.",
  "wsSettings.delete": "Radera den här arbetsytan",
  "wsSettings.deleteConfirm":
    "Vill du verkligen radera ”{name}” och ALL data? Detta kan inte ångras.",
  "wsSettings.notFound": "Arbetsytan hittades inte.",

  "account.title": "Kontoinställningar",
  "account.profile": "Profil",
  "account.saveName": "Spara namn",
  "account.nameSaved": "Namnet uppdaterat.",
  "account.email": "E-post",
  "account.verified": "verifierad",
  "account.notVerified": "inte verifierad",
  "account.resendVerification": "Skicka verifieringsmejl igen",
  "account.verificationSent": "Verifieringsmejl skickat.",
  "account.changePassword": "Byt lösenord",
  "account.currentPassword": "Nuvarande lösenord",
  "account.passwordChanged": "Lösenordet är bytt. Övriga sessioner loggades ut.",

  "breadcrumbs.appMenu": "Applikationsmeny",
  "app.dashboards": "Instrumentpaneler",
  "app.workflows": "Automatiseringar",
  "app.newTablePlaceholder": "Namn på ny datatyp",
  "app.addTable": "Lägg till datatyp",
  "app.noTables": "Inga datatyper ännu — lägg till en för att definiera dina data.",
  "app.schema": "Schema",
  "app.import": "Importera",
  "app.export": "Exportera CSV",

  // M60 P1: notebook pages
  "app.pages": "Sidor",
  "app.newPage": "Ny sida",
  "app.noPages": "Inga sidor än.",
  "page.title": "Titel",
  "page.untitled": "Namnlös",
  "page.body": "Innehåll",
  "page.addSubpage": "+ Lägg till undersida",
  "page.subpages": "Undersidor",
  "page.delete": "Ta bort sida",
  "page.deleteConfirm": "Ta bort den här sidan och dess undersidor?",
  "page.back": "Tillbaka till appen",

  "entry.edit": "Redigera",
  "entry.cancelEdit": "Avbryt redigering",
  "entry.delete": "Radera",
  "entry.save": "Spara",
  "entry.cancel": "Avbryt",
  "entry.history": "Historik",
  "entry.noHistory": "Inga registrerade ändringar.",
  "entry.restore": "Återställ den här versionen",
  "entry.referencedBy": "Refereras av",
  "entry.noFields": "Inga fält.",
  "entry.notFound": "Posten hittades inte.",
  "entry.lockWarning":
    "Någon annan redigerar den här posten just nu — att spara kan skriva över deras ändringar.",
  "entry.duplicate": "Duplicera",
  "entry.close": "Stäng",
  "entry.fullScreen": "Helskärm",

  "tour.title": "Snabbtur",
  "tour.step1": "Tabeller och fält bor i schemapanelen — utforma dina data där.",
  "tour.step2": "Poster visas i mitten: lägg till, sök, filtrera och byt vy.",
  "tour.step3": "Instrumentpaneler visualiserar dina data; automatiseringar sätter dem i arbete.",
  "tour.step4": "Bjud in kollegor från arbetsytans sida — roller styr behörigheterna.",
  "tour.done": "Uppfattat",

  "theme.toggle": "Tema",
  "theme.light": "Ljust",
  "theme.dark": "Mörkt",
  "theme.system": "System",
  "lang.label": "Språk",
  "lang.suggest": "Fortsätta på {language}?",
  "lang.switch": "Byt",
  "lang.keep": "Nej tack",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Prova utan konto",
  "auth.acceptTermsPrefix": "Jag godkänner",
  "auth.termsOfService": "användarvillkoren",
  "auth.andThe": "och",
  "auth.privacyPolicy": "integritetspolicyn",
  "account.claimTitle": "Gör kontot till ditt",
  "account.claimBody":
    "Du använder ett gästkonto. Lägg till e-post och lösenord för att behålla dina data och logga in var som helst.",
  "account.claim": "Skapa mitt konto",

  // AI assistant (M35)
  "ai.buildTitle": "Bygg med AI",
  "ai.promptPlaceholder": "Beskriv appen du behöver — tabeller, fält, relationer…",
  "ai.generate": "Generera",
  "ai.generating": "Tänker…",
  "ai.previewTitle": "Föreslagen app",
  "ai.previewHint": "inget skapas ännu — granska schemat först",
  "ai.create": "Skapa den här appen",
  "ai.discard": "Släng",
  "ai.notConfigured": "AI är inte konfigurerat för den här arbetsytan.",
  "ai.configureLink": "Konfigurera en leverantör i arbetsytans inställningar.",
  "ai.askTitle": "Fråga AI",
  "ai.askPlaceholder": "Ställ en fråga om tabellens poster…",
  "ai.askButton": "Fråga",
  "ai.askRecords": "Baserat på de {count} senaste posterna.",
  "ai.tierFree": "Besvarat av gratismodellen.",
  "ai.tierDegraded": "Dagens AI-kvot är slut — det här svaret kom från gratismodellen.",
  "ai.fields": "fält",
  "ai.settingsTitle": "AI-leverantör",
  "ai.provider": "Leverantör",
  "ai.model": "Modell",
  "ai.baseUrl": "Slutpunkts-URL",
  "ai.apiKey": "API-nyckel (tom behåller den sparade)",
  "ai.save": "Spara",
  "ai.clear": "Ta bort konfigurationen",
  "ai.configured": "Konfigurerad: {provider} — {model}",
  "ai.fromPlatform":
    "AI tillhandahålls av denna plattform ({model}) — inget att ställa in. Lägg till din egen nyckel nedan för att använda din egen leverantör och fakturering.",

  // Builder AI (M36)
  "ai.suggestFields": "Föreslå fält",
  "ai.suggestNone": "Inga nya förslag.",
  "ai.add": "Lägg till",
  "ai.formulaTitle": "Formel från en beskrivning",
  "ai.formulaPlaceholder": "t.ex. pris med 20 % moms, avrundat till 2 decimaler",
  "ai.formulaFieldName": "Nytt fältnamn",
  "ai.addCalculation": "Lägg till beräkningsfält",
  "ai.suggestMapping": "Föreslå mappning",
  "ai.draftTitle": "Utkast till arbetsflöde med AI",
  "ai.draftPlaceholder": "t.ex. när en post skapas, skicka den till min webhook",
  "ai.draftButton": "Utkast",
  "ai.draftCreated": "Utkastet skapades inaktiverat — granska och aktivera det.",

  // Global search (M42)
  "search.title": "Sök",
  "search.placeholder": "Sök appar, tabeller och poster…",
  "search.noResults": "Inga resultat.",
  "search.hint": "Skriv minst 2 tecken.",

  // UX shell (M43)
  "app.tables": "Datatyper",
  "app.appMenu": "App",
  "app.documents": "Dokument",
  "app.email": "E-post",
  "app.exportZip": "Exportera (.zip)",
  "app.terms": "Villkor",
  "app.dataLicence": "Datalicens",

  // App main views (M44)
  "app.home": "Hem",

  // SaaS consent (B33)
  "terms.updated": "Våra villkor har uppdaterats.",
  "terms.review": "Granska villkoren",
  "terms.accept": "Godkänn",

  // Research consent (M37 phase 0)
  "research.title": "Forskning och förbättring",
  "research.consent": "Hjälp till att förbättra appförslagen",
  "research.consentHint":
    "Delar strukturen i det du bygger — namn på typer och fält och hur de hänger ihop — aldrig data i dem.",
  "research.accountHint":
    "Gäller arbetsytor du skapar från och med nu; befintliga behåller sin egen inställning.",
  "research.unanswered": "Du har inte svarat på detta än.",
  "research.workspaceConsent": "Bidra med den här arbetsytans struktur",
  "research.withdrawHint":
    "Att stänga av detta stoppar insamlingen och raderar det arbetsytan redan har bidragit med.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Importera från v1",
  "importV1.working": "Importerar…",
  "importV1.done": "Importerade {tables} tabell(er), {fields} fält och {records} poster.",
  "importV1.notCarried": "Det som inte följde med:",

  // Guest hand-over link (B38)
  "claim.title": "Ta över det här arbetet",
  "claim.explainer":
    "En assistent byggde det här åt dig. Det flyttas till ditt konto när du tar över — inget delas tillbaka.",
  "claim.accept": "Lägg till på mitt konto",
  "claim.signInFirst": "Logga in eller skapa ett konto nedan för att ta över det.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Tillägg",
  "plugins.hint":
    "Tillägg lägger till extra vyer byggda av tredje part. Deras sidor körs i varje medlems webbläsare, i en sandlåda, och ser bara de poster medlemmen redan kan se — installera bara källor du litar på.",
  "plugins.empty": "Inga tillägg installerade.",
  "plugins.install": "Installera",
  "plugins.uninstall": "Avinstallera",
  "plugins.fetchFailed": "Manifestet kunde inte hämtas: {error}",
  "plugins.viewMissing": "Den här vyn kommer från ett tillägg som inte längre är installerat.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Fortsätt med {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Här nu: {names}",
  "presence.someone": "Någon annan",

  // Force-released field claims (B47)
  "locks.revoked": "frigjord av en administratör",
  "locks.revokedDraft":
    "Din osparade ändring i {fields} kastades: en administratör frigjorde fältet så att någon annan kunde redigera det.",
  "locks.title": "Vem arbetar",
  "locks.hint":
    "Fält som redigerare håller just nu. Att frigöra ett kastar innehavarens osparade ändring — använd det när ett formulär som lämnats öppet blockerar andra.",
  "locks.none": "Ingen håller ett fält just nu.",
  "locks.release": "Frigör",
  "locks.expiresIn": "går ut om {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "i {table}",
  "locks.onRecord": "på en post i {table}",
  "locks.releaseConfirm":
    "Frigöra {field}? Alla osparade ändringar som {name} gjort i det fältet kastas.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "redigerar poster",
  "plugins.catalogue": "Tillgängliga att installera",
  "plugins.choose": "Välj",
  "plugins.installed": "Installerad",
  "plugins.about": "Läs mer",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Katalogetablering (SCIM)",
  "scim.hint":
    "Låt din katalog lägga till och ta bort medlemmar i det här arbetsytan automatiskt. Att ta bort någon i katalogen avslutar medlemskapet här — inte kontot, som kan tillhöra andra arbetsytor.",
  "scim.endpoint": "Ge din katalog denna URL:",
  "scim.empty": "Ingen kataloganslutning ännu.",
  "scim.namePlaceholder": "Anslutningens namn (t.ex. Entra, Okta)",
  "scim.create": "Skapa token",
  "scim.tokenOnce":
    "Token för {name}. Detta är enda gången den visas — kopiera in den i din katalog nu.",
  "scim.provisionsAs": "lägger till personer som {role}",
  "scim.lastUsed": "senast använd {when}",
  "scim.neverUsed": "ännu inte använd",
  "scim.revoke": "Återkalla",
  "scim.revokeConfirm":
    "Återkalla {name}? Din katalog kommer inte längre att kunna lägga till eller ta bort medlemmar, och nuvarande medlemmar stannar.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Läs in det här perspektivet",
  "data.perspectiveSaveInto":
    "Byt namn och spara nuvarande filter, sortering och visning i det här perspektivet",
  "data.perspectiveDefault": "Standardperspektiv",
  "data.perspectiveMakeDefault": "Gör till standard för alla",
  "data.perspectiveSharedClickPrivate": "Delad med arbetsytan – klicka för att göra privat",
  "data.perspectiveShare": "Dela med alla i arbetsytan",
  "data.perspectivePublicLink": "Offentlig skrivskyddad länk (alla med länken)",
  "data.perspectiveDelete": "Ta bort perspektiv",
  "data.perspectiveMenu": "Perspektiv – sparade vyer av dessa data",
  "data.perspectiveLabel": "Perspektiv",
  "data.perspectiveNamePrompt": "Namnge det här perspektivet:",
  "data.displayAs": "Visa som",
  "data.viewTable": "Tabell",
  "data.filterMenu": "Filtrera – nästlade OCH/ELLER-villkor",
  "data.filterClear": "Rensa alla filter",
  "data.issuesTitle": "Poster med ett värde som deras fält inte längre godtar",
  "data.issuesOnly": "Visa bara dessa poster",
  "data.issuesStopOnly": "Sluta visa bara posterna med det här problemet",
  "data.fieldsSettings": "Fält, inställningar och åtkomsträttigheter",
  "data.statsPanels": "Statistikpaneler",
  "data.importExport": "Importera / exportera data",
  "data.recalculate": "Räkna om alla beräknade fält för den här datatypen",
  "data.sharedView": "Delad vy",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Klicka för att redigera direkt",
  "data.codePlaceholder": "Kod…",
  "data.findByCode": "Hitta en post med dess kod",
  "data.columnOptions": "Kolumnalternativ",
  "data.systemColumn": "Systemkolumn",
  "data.pageFirst": "Första sidan",
  "data.pagePrevious": "Föregående sida",
  "data.pageNext": "Nästa sida",
  "data.pageLast": "Sista sidan",
  "data.pageNumber": "Sidnummer",
  "data.rowsPerPage": "Rader per sida",
  "data.searchPlaceholder": "Sök…",
  "data.groupBy": "Gruppera rader efter ett fält",
  "data.groupNone": "Ingen gruppering",
  "data.toggleColumns": "Visa / dölj kolumner",
  "data.sortBy": "Sortera efter:",
  "data.sortToggleDirection": "Byt riktning",
  "data.sortRemove": "Ta bort",
  "data.sortAdd": "Lägg till ett sorteringsfält",
  "data.sortAddOption": "＋ lägg till sortering…",
  "data.editRowInPlace": "Redigera radens fält direkt, utan att öppna posten",
  "data.noFieldsYet": "Den här tabellen har inga fält ännu.",
  "data.addFirstField": "Lägg till det första fältet",
  "data.needsSchemaAccess": "Någon med schemaåtkomst måste lägga till ett innan data kan matas in.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Dina perspektiv",
  "data.perspectivesNoneYet": "Inga ännu – spara den nuvarande vyn nedan.",
  "data.perspectivesShared": "Delade med arbetsytan",
  "data.perspectiveSaveCurrent": "Spara nuvarande som perspektiv…",
  "data.perspectiveDeleteConfirm": "Vill du ta bort perspektivet ”{name}”?",
  "data.clearFilters": "Rensa filter",
  "data.filter": "Filtrera",
  "data.issuesHeading": "Värden som deras fält inte längre godtar",
  "data.issuesRecordCount": "{count} post(er)",
  "data.issuesPartial": "Räknade i de första {scanned} posterna – det kan finnas fler.",
  "data.exportAs": "Exportera {label}",
  "data.importFrom": "Importera {label}",
  "data.recalculating": "Räknar om…",
  "data.recalculateProgress": "{updated}/{scanned} uppdaterade",
  "data.recalculateAction": "Räkna om",
  "data.newEntry": "Ny post",
  "data.publicLink": "Offentlig länk:",
  "data.copy": "Kopiera",
  "data.revoke": "Återkalla",
  "data.statsDescribingOne": "Beskriver den 1 valda posten.",
  "data.statsDescribingMany": "Beskriver de {count} valda posterna.",
  "data.statsDescribingPartial":
    "Beskriver {count} av de {total} valda posterna – resten finns på andra sidor.",
  "data.statsDescribeAll": "Beskriv alla",
  "data.statsNone": "Inga fält med statistik på den här datatypen.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Någon annan",
  "data.noMatch": "Ingen träff",
  "data.save": "Spara",
  "data.cancel": "Avbryt",
  "data.metaCreated": "Skapad",
  "data.metaModified": "Ändrad",
  "data.sortAscending": "Sortera stigande",
  "data.sortDescending": "Sortera fallande",
  "data.sortClear": "Rensa sortering",
  "data.ungroup": "Dela upp grupp",
  "data.groupByThisField": "Gruppera efter det här fältet",
  "data.hideColumn": "Dölj kolumn",
  "data.editField": "Redigera fält",
  "data.countResult": "resultat",
  "data.countResults": "resultat",
  "data.countRecord": "post",
  "data.countRecords": "poster",
  "data.pagePrefix": "Sida",
  "data.pageOfTotal": "av {total}",
  "data.rowOnPageSelected": "Den 1 raden på den här sidan är vald.",
  "data.rowsOnPageSelected": "De {count} raderna på den här sidan är valda.",
  "data.selectAllMatchingOne": "Välj den 1 matchande posten",
  "data.selectAllMatching": "Välj alla {total} matchande poster",
  "data.selectAllCapped": "(begränsat till de första {cap})",
  "data.search": "Sök",
  "data.groupByField": "Gruppera efter {name}",
  "data.columns": "Kolumner",
  "data.columnsHidden": "{count} dolda",
  "data.columnsData": "Data",
  "data.columnsMetadata": "Metadata",
  "data.columnsAll": "Alla",
  "data.columnsNone": "Inga",
  "data.showRows": "Visa",
  "data.perPage": "per sida",
  "data.sortClearAll": "rensa",
  "data.openRecord": "Öppna",
  "data.viewRecord": "Visa",
  "data.editRecord": "Redigera",
  "data.quickEdit": "Snabbredigering",
  "data.formAccordion": "Formulär",
  "data.formAccordionTitle":
    "Öppna hela redigeringsformuläret som ett dragspel under den här raden – varje fält, i sitt sammanhang",
  "data.deleteRecord": "Ta bort",
  "data.noResultsFor": "Inga resultat för ”{query}”.",
  "data.noEntriesYet": "Inga poster ännu.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Hjälp om synkroniseringsschemat",
  "schema.helpConnectorMatch": "Hjälp om kopplingens matchningsfält",
  "schema.helpDeliveryMatch": "Hjälp om leveransens matchningsfält",
  "schema.helpCommaDecimals": "Hjälp om kommadecimaler",
  "schema.helpNumberBase": "Hjälp om talbasen",
  "schema.helpListSeparator": "Hjälp om listavgränsaren",
  "schema.helpCreateLink": "Hjälp om den offentliga skapandelänken",
  "schema.helpReadOnly": "Hjälp om skrivskyddat",
  "schema.helpHelperField": "Hjälp om hjälpfält",
  "schema.helpIndexing": "Hjälp om indexering",
  "schema.helpInlineEdit": "Hjälp om direktredigering",
  "schema.helpFieldEditor": "Hjälp om fältredigeraren",
  "schema.helpTranslatable": "Hjälp om översättningsbart",
  "schema.helpValuePattern": "Hjälp om värdemönstret",
  "schema.helpPortalVisibility": "Hjälp om portalsynlighet",
  "schema.helpClosedPeriods": "Hjälp om stängda perioder",
  "schema.helpRecordLabel": "Hjälp om postetiketten",
  "schema.helpRecordColour": "Hjälp om postfärgen",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Synkronisera automatiskt enligt detta schema, skrivet som cron — {example} för varje timme. Tomt betyder endast manuellt.",
  "schema.proseConnectorMatch":
    "En synkroniserad rad vars värde redan finns här uppdaterar den posten i stället för att lägga till en ny.",
  "schema.proseDeliveryMatch":
    "En leverans vars värde redan finns här uppdaterar den posten i stället för att skapa en ny. Endast fält du mappar ovan kan väljas.",
  "schema.proseCommaDecimals":
    "Behandla kommatecknet som decimaltecken, så att ”1 234,56” blir 1234.56.",
  "schema.proseNumberBase":
    "Tolka heltal i denna bas (2–36) — 16 för hexadecimal, 2 för binär. Tomt betyder decimal.",
  "schema.proseListSeparator": "Dela listobjekt på den här strängen i stället för på kommatecken.",
  "schema.proseCreateLink":
    "En hemlig URL som vem som helst kan använda för att skicka in en post till den här tabellen — inget konto behövs, och ingen åtkomst till resten av appen.",
  "schema.proseReadOnly":
    "Ingen kan ändra värden efter skapandet — inte heller administratörer. För maskinhanterade data eller data som skrivs en gång.",
  "schema.proseHelperFieldA":
    "Behåller värdet, döljer fältet: bort från formuläret, ut ur kolumnlistan. För de arbetande delarna i en beräkning — en delsumma en formel behöver, en kod en import bär med sig.",
  "schema.proseHelperFieldStrong": "Inte en integritetsinställning",
  "schema.proseHelperFieldB":
    ": värdet finns fortfarande i exporter och i API:et. För att undanhålla det från personer, ställ in fältets läsbehörighet i stället.",
  "schema.proseIndexing":
    "Behåll ett index på det här fältet så att filtrering och sortering förblir snabba när tabellen växer. Byggs i bakgrunden; du kan fortsätta arbeta.",
  "schema.proseInlineEdit":
    "Redigera fältets värde direkt i tabellen genom att klicka på cellen (äldre direktredigering). Erbjuds inte på skrivskyddade eller beräknade fält.",
  "schema.proseFieldEditor":
    "Vilken kontroll människor använder för att fylla i det här fältet. En tilläggsmodul ändrar bara det — det som lagras är fortfarande den här fälttypens eget värde, validerat på samma sätt och läsbart för exporter, formler och API:et vare sig tillägget är installerat eller inte.",
  "schema.proseTranslatable":
    "Poster kan bära översättningar av det här fältet i appens innehållsspråk (M58); det lagrade värdet stannar på standardspråket.",
  "schema.proseValuePattern":
    "Värden måste matcha detta reguljära uttryck, kontrollerat medan du skriver och igen när posten sparas.",
  "schema.prosePortalVisibility":
    "Externa portalanvändare — personer utan plats i den här arbetsytan — kan skicka in poster här och se dem de själva skickat in, inget mer.",
  "schema.proseClosedPeriods":
    "Poster daterade på eller före stängningsdagen är låsta: inga redigeringar, inga borttagningar och inget nytt daterat in i perioden — undertabellens rader låses tillsammans med sin förälder. Att stänga en månad är att flytta dagen framåt; att öppna igen är att flytta den bakåt, och båda hamnar i appens konfigurationshistorik.",
  "schema.proseRecordLabel":
    "Fälten som utgör varje posts visningsetikett — överallt där en post namnges i stället för att visas i sin helhet. Klicka på dem i den ordning du vill att de ska läsas.",
  "schema.proseRecordColour":
    "Fältet vars värde färgar varje post där en vy visar färg — kanten på en mappruta, till exempel. Antingen ett färgfält, eller ett valfält som har färger satta på sina alternativ (”blockerad” är röd). Läses från fältet varje gång det visas, så att ändra fältet ändrar färgen omedelbart.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Datatyp",
  "schema.rename": "Byt namn",
  "schema.fieldName": "Fältnamn",
  "schema.required": "obligatoriskt",
  "schema.unique": "unikt",
  "schema.readOnly": "skrivskyddat",
  "schema.helperField": "hjälpfält",
  "schema.indexed": "indexerat",
  "schema.inlineEdit": "direktredigering",
  "schema.builtInEditor": "inbyggd redigerare",
  "schema.translatable": "översättningsbart",
  "schema.editableBy": "redigerbart av",
  "schema.visibleTo": "synligt för",
  "schema.viewableBy": "kan visas av",
  "schema.save": "Spara",
  "schema.cancel": "Avbryt",
  "schema.delete": "Ta bort",
  "schema.addField": "Lägg till fält",
  "schema.editFieldTitle": "Redigera fältets inställningar och åtkomst",
  "schema.uniqueValues": "unika värden",
  "schema.requiredConditionally": "obligatoriskt, villkorligt",
  "schema.roleRestricted": "rollbegränsat fält",
  "schema.valuePatternPlaceholder": "mönster (regex)",
  "schema.defaultPlaceholder": "standard",
  "schema.prefillsNewRecords": "Förifyller nya poster",
  "schema.strandedWarning":
    "⚠ Att spara detta skulle lämna {count}{more} post(er) med ett värde som det här fältet inte längre skulle godta — till exempel ”{sample}”. Inget tas bort: de blir kvar, flaggade, och visas i tabellens problemlista.",
  "schema.subTypes": "Undertyper",
  "schema.noSubTypes": "Inga — poster av en undertyp lever inuti en överordnad post.",
  "schema.addSubType": "Lägg till undertyp",
  "schema.newSubTypeName": "Namn på ny undertyp",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "färg",
  "schema.reset": "återställ",
  "schema.pageSize": "sidstorlek",
  "schema.hideDisplayOnly": "Dölj (endast visning — inte åtkomstkontroll)",
  "schema.recordOpening": "Öppning av poster (äldre popup-redigerare)",
  "schema.opensAs": "öppnas som",
  "schema.popupMode": "popup-läge",
  "schema.popupWidth": "popup-bredd",
  "schema.hideOnRecordView": "Dölj i postvyn (popup eller helsida)",
  "schema.showAsTab":
    "visa som en flik på den överordnade posten (i stället för ett staplat avsnitt)",
  "schema.membersSeeOwn": "medlemmar ser bara sina egna poster",
  "schema.membersEditOwn": "medlemmar redigerar bara sina egna poster",
  "schema.portalVisible": "synlig i portalen (externa användare)",
  "schema.closedPeriod": "Stängd period",
  "schema.closedThrough": "stängd till och med",
  "schema.recordsPerParent": "Poster per förälder (äldre objektbegränsningar)",
  "schema.childCountHint":
    "”Högst” avvisar posten som skulle överskrida det; ”minst” avvisar borttagningen som skulle hamna under det — en förälder har inga barn när den skapas, så ett golv kan bara upprätthållas på vägen ned.",
  "schema.recordLabel": "Postetikett",
  "schema.recordLabelHint":
    "Välj fälten (i ordning) som namnger varje post överallt — relationer, sökning, synliga sökvägar. Ej satt = automatiskt (första textfältet med ett värde).",
  "schema.recordColour": "Postfärg",
  "schema.noColourSources":
    "Lägg till ett färgfält i den här tabellen, eller sätt färger på alternativen i ett valfält, för att använda detta.",
  "schema.dataLicence": "Datalicens",
  "schema.overrideForTable": "Åsidosätt för den här tabellen",
  "schema.dataConnectors": "Datakopplingar",
  "schema.connectorsHint":
    "Hämta rader från en extern källa till den här tabellen. Källkolumner mappas till fält efter namn. Ett matchningsfält gör en upprepad synkronisering av samma värde till en uppdatering i stället för en ny rad; ett schema synkroniserar automatiskt i stället för bara på begäran.",
  "schema.syncNow": "Synkronisera nu",
  "schema.addConnector": "Lägg till koppling",
  "schema.matchOn": "matcha på",
  "schema.syncSchedulePlaceholder": "cron (av)",
  "schema.syncSchedule": "Synkroniseringsschema",
  "schema.matchField": "Matchningsfält",
  "schema.deliveryMatchField": "Leveransens matchningsfält",
  "schema.inboundWebhook": "Inkommande webhook",
  "schema.webhookHint":
    "En URL som ett externt system (n8n, Zapier, Stripe…) POSTar JSON till, och som skapar eller uppdaterar en post här — inget konto, inget formulär.",
  "schema.incomingKeyPlaceholder": "inkommande JSON-nyckel (customer.email)",
  "schema.revoke": "återkalla",
  "schema.rotate": "rotera",
  "schema.mintNewSecret": "Skapa en ny hemlighet — den gamla länken slutar fungera",
  "schema.publicCreateLink": "Offentlig skapandelänk",
  "schema.createLink": "Skapa länk",
  "schema.portalUsersSee": "portalanvändare ser",
  "schema.acceptSubmissions": "ta emot inskickningar",
  "schema.remove": "ta bort",
  "schema.valuePlaceholder": "värde",
  "schema.valueOrMePlaceholder": "värde eller {{me.email}}",
  "schema.optionLabelsIn": "alternativetiketter på",
  "schema.saveLabels": "Spara etiketter",
  "schema.changeKindTo": "ändra typ till",
  "schema.commaDecimals": "kommadecimaler",
  "schema.radixPlaceholder": "bas",
  "schema.numberBase": "Talbas",
  "schema.separatorPlaceholder": "avgränsare",
  "schema.listSeparator": "Listavgränsare",
  "schema.previewConversion": "Förhandsgranska konvertering",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Värdemönster",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "matcha på {name}",
  "schema.addRule": "＋ lägg till regel",
  "schema.portalRulesA":
    "Regler kombineras med OCH. Värden får referera till den inloggade användaren:",
  "schema.portalRulesB": "Den klassiska uppsättningen: ett e-postfält som",
  "schema.portalRulesEquals": "är lika med",
  "schema.portalRulesC": "visar varje kund de rader en skapare har lagt in under deras adress.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "spara",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Ny {table}",
  "createLink.intro": "Fyll i formuläret nedan — det du skickar in hamnar direkt i arbetsytan.",
  "createLink.thanks": "Tack — det du skickade in har registrerats.",
  "createLink.again": "Skicka in en till",
  "createLink.loading": "Laddar…",
  "createLink.gone":
    "Det här formuläret är inte tillgängligt. Länken kan ha återkallats, eller så är adressen ofullständig.",
  "share.loading": "Laddar…",
  "share.poweredBy": "Drivs av Simitless",
  "share.readOnly": "{table} · skrivskyddad",
  "share.noEntries": "Inga poster.",
  "share.viewGone":
    "Den här vyn är inte tillgänglig. Publiceringen kan ha dragits tillbaka, eller så är adressen ofullständig.",
  "share.pageGone":
    "Den här sidan är inte tillgänglig. Publiceringen kan ha dragits tillbaka, eller så är adressen ofullständig.",
  "invite.loading": "Laddar inbjudan…",
  "invite.join": "Gå med i {workspace}",
  "invite.asRole": "Du har bjudits in som {role}.",
  "invite.accept": "Acceptera inbjudan",
  "invite.needsAccount": "Logga in eller skapa ett konto nedan för att acceptera den.",
  "invite.spentAccepted":
    "Den här inbjudan har redan använts. Logga in, så bör arbetsytan vänta på dig.",
  "invite.spentDeclined": "Den här inbjudan avböjdes. Be den som skickade den om en ny.",
  "invite.spentExpired": "Den här inbjudan har gått ut. Be den som skickade den om en ny.",
  "invite.unknown": "Den här inbjudningslänken är inte giltig. Be den som skickade den om en ny.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Laddar…",
  "portal.pages": "Sidor",
  "portal.allPages": "← Alla sidor",
  "portal.checkInbox": "Kolla din inkorg",
  "portal.checkInboxBody":
    "Om {email} kan användas här har vi skickat en länk dit. Följ länken för att logga in.",
  "portal.backToLogin": "Tillbaka till inloggning",
  "portal.signInOrCreate": "Logga in, eller skapa ett konto för att komma igång.",
  "portal.signInOnly": "Logga in för att fortsätta.",
  "portal.createAccount": "Skapa konto",
  "portal.logIn": "Logga in",
  "portal.logOut": "Logga ut",
  "portal.yourName": "Ditt namn",
  "portal.email": "E-post",
  "portal.password": "Lösenord (8+ tecken)",
  "portal.emailMeALink": "Mejla mig en länk",
  "portal.noPassword": "Inget lösenord? Mejla mig en inloggningslänk i stället",
  "portal.usePassword": "Använd ett lösenord i stället",
  "portal.submit": "Skicka in",
  "portal.save": "Spara",
  "portal.cancel": "Avbryt",
  "portal.edit": "Redigera",
  "portal.emptyOwn": "Du har inte lagt till något än.",
  "portal.emptyAll": "Inget här än.",
  "portal.verifyTitle": "Verifiera din e-postadress.",
  "portal.verifyBody":
    "Vi har skickat en verifieringslänk till din inkorg. När du bekräftar den dyker dina poster upp här.",
  "portal.noTables": "Den här portalen har inga datatyper än.",
  "portal.unavailable":
    "Den här portalen är inte tillgänglig. Länken kan ha tagits bort, eller så är adressen ofullständig.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Laddar…",
  "openApp.poweredBy": "Drivs av Simitless",
  "openApp.openApp": "Öppna appen →",
  "openApp.protected": "Den här appen är skyddad",
  "openApp.passphrase": "Lösenfras",
  "openApp.open": "Öppna",
  "openApp.introduceYourself": "Den som publicerar den här appen ber besökare att presentera sig.",
  "openApp.captureName": "Namn",
  "openApp.captureEmail": "E-post",
  "openApp.capturePhone": "Telefon",
  "openApp.continue": "Fortsätt",
  "openApp.requestJoin": "Begär att få gå med i den här arbetsytan",
  "openApp.joinSent": "Begäran skickad — en administratör granskar den.",
  "openApp.signInToRequest": "Logga in för att begära åtkomst",
  "openApp.contentLanguage": "Innehållsspråk",
  "openApp.langDefault": "standard",
  "openApp.submitEntry": "+ Skicka in en post",
  "openApp.entryRecorded": "Tack — din post har registrerats.",
  "openApp.noRecords": "Inga poster än.",
  "openApp.footer": "Offentlig skrivskyddad vy · drivs av Simitless ·",
  "openApp.termsLink": "Villkor och datalicens",
  "legal.publicOnly": "Den här sidan finns bara för offentliga appar.",
  "legal.title": "Användarvillkor och datalicens",
  "legal.composedA": "Automatiskt sammanställt utifrån det",
  "legal.composedB": " uppger.",
  "legal.theApp": "Applikationen",
  "legal.noDescription": "(ingen beskrivning angiven än)",
  "legal.operator": "Operatör",
  "legal.aWorkspace": "En Simitless-arbetsyta",
  "legal.administeredBy": ", administrerad av {name}",
  "legal.contactOperator": ". Kontakta operatören via själva applikationen.",
  "legal.access": "Åtkomst",
  "legal.publiclyReadable": "Den här applikationen är offentligt läsbar.",
  "legal.visitorsMaySubmit":
    "Besökare kan också skicka in nya poster; det som skickas in går genom operatörens datastruktur och kan modereras eller tas bort.",
  "legal.membersOnlyWrite": "Bara medlemmar i arbetsytan kan lägga till eller ändra poster.",
  "legal.dataLicence": "Datalicens",
  "legal.providedUnder": "Data som publiceras här tillhandahålls under",
  "legal.attribution": "Erkännande krävs.",
  "legal.noCommercial": "Kommersiell användning är inte tillåten.",
  "legal.noModified": "Vidaredistribution i ändrad form är inte tillåten.",
  "legal.shareAlike": "Härledda data måste behålla samma licens.",
  "legal.noLicence":
    "Ingen uttrycklig datalicens är angiven — alla rättigheter förbehålls operatören om inget annat anges.",
  "legal.operatorTerms": "Operatörens villkor",
  "legal.additionalTerms": "Operatören publicerar ytterligare villkor:",
  "legal.platform": "Plattform",
  "legal.hosted":
    "Drivs på Simitless. Plattformen lagrar data för operatörens räkning och gör inga anspråk på rättigheter till dem.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Meny",
  "shell.closeMenu": "Stäng menyn",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (i {field})",
  "presence.reading": "{name} (läser)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Standardvy",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Dina uppgifter",
  "portal.download": "Ladda ner en kopia",
  "portal.eraseMe": "Ta bort min åtkomst",
  "portal.eraseConfirm":
    "Ta bort din åtkomst till den här appen? Poster du skickat in stannar hos appens ägare, men är inte längre kopplade till ditt konto.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Personer i {org}",
  "portal.orgAdmin": "administratör",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Ange den sexsiffriga koden från din autentiseringsapp.",
  "auth.twoFactorCode": "Sexsiffrig kod",
  "auth.twoFactorVerify": "Verifiera",
  "auth.twoFactorHint": "Tappat telefonen? Ange en av dina återställningskoder i stället.",
  "auth.twoFactorBad": "Koden godtogs inte.",
  "account.twoFactor": "Tvåfaktorsautentisering",
  "account.twoFactorBody":
    "Be om en kod från din autentiseringsapp utöver lösenordet när du loggar in.",
  "account.twoFactorEnabled": "Tvåfaktorsautentisering är på.",
  "account.twoFactorTurnOn": "Slå på tvåfaktor",
  "account.twoFactorTurnOff": "Slå av tvåfaktor",
  "account.twoFactorScan":
    "Skanna detta i din autentiseringsapp, eller klistra in adressen där, och bekräfta med koden den visar.",
  "account.twoFactorCode": "Sexsiffrig kod",
  "account.twoFactorConfirm": "Bekräfta kod",
  "account.twoFactorCodesTitle": "Återställningskoder",
  "account.twoFactorCodesBody":
    "Förvara dem säkert. Var och en loggar in dig en gång om du tappar telefonen, och de visas bara nu.",
  "account.twoFactorOn": "Tvåfaktorsautentisering är nu på.",
  "account.twoFactorOff": "Tvåfaktorsautentisering är nu av.",
  "account.twoFactorFailed": "Lösenordet godtogs inte.",
  "account.twoFactorBadCode": "Koden godtogs inte.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Passnycklar",
  "account.passkeysBody":
    "Logga in med fingeravtryck, ansikte eller en säkerhetsnyckel. En passnyckel går inte att nätfiska: webbläsaren kontrollerar webbplatsen innan den används.",
  "account.passkeyName": "Ge den här passnyckeln ett namn",
  "account.passkeyAdd": "Lägg till en passnyckel",
  "account.passkeyAdded": "Passnyckel tillagd.",
  "account.passkeyFailed": "Den passnyckeln kunde inte läggas till.",
  "account.passkeyRemove": "Ta bort",
  "account.passkeyNone": "Inga passnycklar än.",
  "account.passkeySynced": "synkroniserad",
  "account.passkeyThisDevice": "bara den här enheten",
  "account.passkeyUnnamed": "Passnyckel utan namn",
  "account.passkeyOnlyOne":
    "Det här är din enda passnyckel. Lägg till en till på en annan enhet — en passnyckel som bara finns på en enhet försvinner med den.",
  "auth.passkeySignIn": "Logga in med en passnyckel",
  "auth.passkeyFailed": "Den passnyckeln loggade inte in dig.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Bekräfta att det är du",
  "stepUp.body":
    "Det här lämnar ifrån sig mycket data på en gång, så vi frågar igen. Ditt svar gäller i {minutes} minuter.",
  "stepUp.confirm": "Bekräfta",
  "stepUp.cancel": "Avbryt",
  "stepUp.failed": "Det godtogs inte.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Enheter",
  "account.devicesBody":
    "Webbläsare som det här kontot har loggat in från. En ny ger ett mejl, så att du får veta om någon annan använder ditt lösenord. Att glömma en betyder att nästa inloggning därifrån behandlas som ny.",
  "account.deviceForget": "Glöm",
  "account.deviceNone": "Inga enheter registrerade än.",
  "account.deviceUnknownNetwork": "okänt nätverk",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Bekräfta hos din identitetsleverantör",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Din ändring sparades inte — servern gick inte att nå. Kontrollera anslutningen och försök igen.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Inte skickat än — du verkar vara offline. Det skickas när anslutningen är tillbaka; låt den här fliken vara öppen.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Markera den här posten",
  "data.selectAllRows": "Markera alla poster på den här sidan",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Tabellnamn",
  "schema.fieldKindLabel": "Fälttyp",
  "schema.connectorKindLabel": "Kopplingstyp",
  "schema.mapToFieldLabel": "Fältet som den här nyckeln motsvarar",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Arbetsytans namn",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Roll för den här medlemmen",
  "members.roleForInviteLabel": "Roll för personen du bjuder in",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Sparat på den här enheten",
  "capture.notRecordsYet":
    "Registrerat utan anslutning. Det här blir poster först när servern tar emot dem.",
  "capture.waiting": "{count} väntar på att skickas.",
  "capture.refused": "{count} togs inte emot",
  "capture.retry": "Försök igen",
  "capture.discard": "Kasta",
  "capture.taken": "Sparat på den här enheten – det skickas när du är uppkopplad igen.",
  "capture.unavailable":
    "Den här webbläsaren kan inte spara något offline, så det krävs en anslutning.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Var du är",
  "app.tablesNav": "Datatyper i den här applikationen",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Åtgärder",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Det här ändrar vart inloggning och lösenordsåterställningar går, så vi frågar igen först. Ditt svar gäller i {minutes} minuter.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Vi hittar inte den sidan",
  "notFound.body":
    "Adressen kan vara felskriven, sidan kan ha bytt namn eller tagits bort, eller så har du inte åtkomst till den.",
  "notFound.home": "Gå till mina arbetsytor",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Redigera appen",
  "build.done": "Klar med redigeringen",
  "build.banner": "Du redigerar den här appen. De som använder den ser inte de här kontrollerna.",
  "app.nothingYet": "Inget har ställts in här ännu.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Beskrivning – visas under fältets namn",
  "schema.fieldUnit": "Enhet (kg, €, h)",
  "schema.fieldHelp": "Hjälp – längre vägledning, visas under inmatningsfältet",
  "schema.fieldDefault": "Standardvärde för nya poster",
  "schema.moveEarlier": "Tidigare",
  "schema.moveLater": "Senare",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Ändringar sparas allt eftersom du gör dem.",
  "autosave.pending": "Sparas strax…",
  "autosave.saving": "Sparar…",
  "autosave.saved": "Alla ändringar sparade.",
  "autosave.failed": "Inte sparat ännu.",
  "autosave.done": "Klar",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Visning",
  "data.moreActions": "Fler åtgärder för den här posten",
  "data.confirmDeleteRecord": "Ta bort den här posten?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Bredd i formuläret",
  "schema.widthHalf": "Halva raden",
  "schema.widthFull": "Hela raden",
  "schema.widthThird": "En tredjedel av raden",
  "schema.fieldSection": "Börja ett nytt avsnitt här, med rubriken",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Börja en ny flik här, med rubriken",
  "schema.hideLabel": "Dölj namnet i formuläret",
  "form.tabHasError": "Något på den här fliken behöver ses över",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Ett fast värde",
  "schema.defaultNone": "Inget standardvärde",
  "schema.defaultToday": "Dagen då posten skapas",
  "schema.defaultYesterday": "Dagen innan",
  "schema.defaultTomorrow": "Dagen efter",
  "schema.defaultNow": "Ögonblicket då posten skapas",
  "schema.defaultCurrentUser": "Den som skapar posten",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "En halvtimme, från det att posten skapas",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Tidszon",
  "wsSettings.zoneUnset": "Inte angiven (läses som UTC)",
  "wsSettings.defaultZoneHint":
    "Vems kalender ”i dag” avser när ingen sitter vid en skärm: ett arbetsflöde, en webhook, en sparad regel. Alla ser fortfarande datum och tider i sin egen tidszon.",
  "wsSettings.useMyZone": "Använd min ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Egna domäner",
  "domains.intro":
    "Öppna detta från en egen adress. Lägg till en domän, visa att den är din (en DNS TXT-post eller en fil på webbplatsen) och peka den sedan mot den här plattformen.",
  "domains.failed": "Verifieringen misslyckades",
  "domains.wholeWorkspace": "Hela arbetsytan",
  "domains.appGone": "en app som inte längre finns",
  "domains.opens": "Öppnar",
  "domains.verified": "verifierad",
  "domains.failing": "kontrollen misslyckas",
  "domains.failingUntil": "kontrollen misslyckas, upphör om {days} dagar",
  "domains.expired": "upphörd",
  "domains.pending": "väntar",
  "domains.recheck": "Kontrollera igen",
  "domains.verify": "Verifiera",
  "domains.remove": "Ta bort",
  "domains.dnsRecord": "DNS TXT-post",
  "domains.orHttp": "eller servera det värdet som ren text på",
  "domains.lastCheck": "Senaste kontroll: {error}",
  "domains.name": "Domännamn",
  "domains.add": "Lägg till domän",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Körs enligt tiden i {zone}",
  "schedule.zoneUnset": "Körs enligt UTC: arbetsytan har ingen tidszon angiven",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Låt den här posten vara kvar. Domänen kontrolleras på nytt varje dag, och detta är beviset som fortsätter att fungera när den pekar hit.",
  "domains.httpUntil": "Filen fungerar bara tills domänen pekar hit.",
  "domains.pointHere": "Peka den hit:",
  "domains.pointApex":
    "För en domän utan underdomän (example.com), där CNAME inte är tillåtet, använd en ALIAS- eller ANAME-post till {target}, eller en A-post till dess adress.",
  "domains.verifiedKeep": "Behåll TXT-posten, som kontrolleras varje dag:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "igång",
  "domains.notReaching": "pekar inte hit ännu",
  "domains.reachHint":
    "Namnet är ditt, men den här webbplatsen svarar inte på det ännu. Lägg till posten nedan och kontrollera igen. En ny post kan ta en stund innan den syns överallt.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Ditt konto hanteras på {platform}",
  "confined.body":
    "{domain} är adressen till en enda arbetsyta. Att logga in här öppnar den arbetsytan och inget annat. Lösenord, tvåstegsverifiering, aviseringar och andra arbetsytor finns på {platform}.",
  "confined.open": "Öppna mitt konto på {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Logga in via {platform}",
  "handover.doorHint":
    "För en nyckel eller din organisations inloggning, eller om du redan är inloggad där.",
  "handover.failed": "Den inloggningen kunde inte slutföras. Försök igen.",
  "handover.signInFor": "Logga in för att fortsätta till {domain}",
  "handover.askTitle": "Logga in på {domain}?",
  "handover.askBody":
    "{domain} drivs av en av våra kunder. Om du fortsätter kommer den att känna dig som {email}.",
  "handover.continue": "Fortsätt som {email}",
  "handover.cancel": "Logga inte in där",
  "handover.working": "Loggar in dig på {domain}…",
  "handover.unknownDomain":
    "{domain} är inte en webbplats vi betjänar, så det finns inget att logga in på.",
  "handover.incomplete":
    "Den här länken är ofullständig. Gå tillbaka till webbplatsen du kom från och välj att logga in igen.",
  "handover.error": "Vi kunde inte logga in dig på {domain}. Gå tillbaka dit och försök igen.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Du loggar in, eller skapar ett konto, på {platform} och kommer direkt tillbaka hit.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Ett nytt lösenord anges på {platform}, inte här.",
  "auth.resetElsewhereLink": "Fortsätt på {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Innan dess behöver vi kontrollera att det fortfarande är du. Det görs på {platform}, och du kommer direkt tillbaka hit.",
  "stepUp.elsewhereContinue": "Fortsätt på {platform}",
  "handover.proofTitle": "Bekräfta att det är du, för {domain}",
  "handover.proofBody":
    "{domain} bad oss kontrollera att det fortfarande är du innan den lämnar ut något. När du har bekräftat går du direkt tillbaka dit.",
  "handover.proofButton": "Bekräfta att det är du",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Ingen åtkomst till {app}",
  "portal.noAccessBody": "Du är inloggad som {email}. Det kontot har inte fått åtkomst här.",
  "portal.noAccessHint": "Om du fick åtkomst med en annan adress, logga ut och logga in med den.",
  "portal.useAnotherAccount": "Logga ut och använd ett annat konto",

  // B138 — a portal that could not be read
  "portal.loadFailed":
    "Den här sidan kunde inte läsas in. Kontrollera anslutningen och försök igen.",
  "portal.retry": "Försök igen",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "via {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Den här inbjudan gäller {email}. Logga in med den adressen för att komma in.",
  "portal.noAccessUnconfirmed":
    "Den här adressen har inte bekräftats än. Om du har bjudits in hit, bekräfta den först: det räcker att logga in med en länk som skickas till den via e-post.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Bjud in personer",
  "portalInvite.noPortal":
    "För att bjuda in personer, visa först en tabell i portalen: kryssa i ”synlig i portalen” i tabellens inställningar.",
  "portalInvite.addressesLabel": "E-postadresser att bjuda in",
  "portalInvite.addressesPlaceholder":
    "E-postadresser — en per rad eller åtskilda med kommatecken, högst {max} åt gången",
  "portalInvite.orgLabel": "Organisation för de inbjudna",
  "portalInvite.noOrg": "ingen organisation",
  "portalInvite.roleLabel": "Roll i organisationen",
  "portalInvite.roleAdmin": "organisationens administratör",
  "portalInvite.resultMailed":
    "Inbjudna: {count}. Portalens adress skickas till var och en via e-post.",
  "portalInvite.resultNotMailed": "Inbjudna: {count}. Ingen e-post har skickats.",
  "portalInvite.resultAlready": "Redan inbjudna: {list}.",
  "portalInvite.resultHasAccess": "Har redan åtkomst: {list}.",
  "portalInvite.resultInvalid": "Inte en e-postadress: {list}.",
  "portalInvite.addressMail": "Inbjudna personer loggar in på:",
  "portalInvite.addressNoMail":
    "Den här servern skickar ingen e-post. Be dem du bjuder in att logga in, med adressen du bjöd in, på:",
  "portalInvite.copied": "Kopierat ✓",
  "portalInvite.pendingTitle": "Inbjudna, inte inloggade än ({count})",
  "portalInvite.emailedOn": "e-post skickad {date}",
  "portalInvite.notEmailed": "ingen e-post skickad",
  "portalInvite.send": "Skicka e-post",
  "portalInvite.sendAgain": "Skicka igen",
  "portalInvite.revokeConfirm": "Ta tillbaka inbjudan för {email}?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Senast uppdaterad {date}",
  "stamp.title": "Driftsatt {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "automatisering ”{name}”",
  "history.byDeletedAutomation": "en borttagen automatisering",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "datakoppling ”{name}”",
  "history.byDeletedConnector": "en borttagen datakoppling",
  "history.byWebhook": "inkommande webhook",
  "history.byForm": "offentlig skapandelänk",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Du provar Simitless utan konto. Allt du skapar här sparas så snart du skapar ett.",
  "guest.keep": "Behåll mitt arbete",
  "guest.signOutConfirm":
    "Du har inte skapat något konto än. Om du loggar ut kan du inte komma tillbaka till den här arbetsytan. Logga ut ändå?",

  // B168: a record's timeline
  "timeline.title": "Tidslinje",
  "timeline.all": "Allt",
  "timeline.changes": "Ändringar",
  "timeline.comments": "Kommentarer",
  "timeline.emails": "E-post",
  "timeline.related": "Länkade poster",
  "timeline.created": "Posten skapades",
  "timeline.changed": "Posten ändrades",
  "timeline.restored": "Tidigare version återställd",
  "timeline.emptied": "tömt",
  "timeline.emailTo": "E-post till {address}",
  "timeline.emailHidden":
    "Ett e-postmeddelande om posten. Texten visas inte eftersom den kan citera ett fält som är dolt för dig.",
  "timeline.emailFailed": "Inte skickat",
  "timeline.emailLogged": "Inte skickat: ingen e-postserver är konfigurerad",
  "timeline.earlier": "Visa tidigare",
  "timeline.empty": "Inget här ännu.",
  "schema.timelineDate": "Datum på andra posters tidslinje",
  "schema.timelineAdded": "när posten lades till",
  "schema.timelineNever": "visa dem inte där",
  "schema.timelineHint":
    "En post i den här tabellen visas på tidslinjen för varje post den länkar till eller ligger under.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Håll båda sidor i takt",
  "twoWay.intro":
    "Ändringar här skrivs till tjänsten och ändringar där hämtas hit. En post som tas bort på ena sidan finns kvar på den andra.",
  "twoWay.field": "Fält",
  "twoWay.column": "Kolumn i tjänsten",
  "twoWay.direction": "Åt vilket håll",
  "twoWay.off": "Synkas inte",
  "twoWay.both": "Åt båda hållen",
  "twoWay.in": "Hämtas bara hit",
  "twoWay.out": "Skickas bara",
  "twoWay.match": "Poster är samma när detta är lika",
  "twoWay.prefer": "När båda sidor har ändrat samma fält",
  "twoWay.preferThere": "Behåll tjänstens värde",
  "twoWay.preferHere": "Behåll värdet här",
  "twoWay.save": "Spara",
  "twoWay.preview": "Visa vad en synkning skulle göra",
  "twoWay.stop": "Hämta bara poster",
  "twoWay.wouldDo": "Inget har skrivits än. En synkning skulle göra detta:",
  "twoWay.nothing": "Båda sidor stämmer redan",
  "twoWay.inserted": "Tillagda här: {count}",
  "twoWay.updated": "Ändrade här: {count}",
  "twoWay.sentNew": "Tillagda i tjänsten: {count}",
  "twoWay.sentChanged": "Ändrade i tjänsten: {count}",
  "twoWay.conflicts": "Fält ändrade på båda sidor: {count}",
  "twoWay.gone": "Borttagna på ena sidan, kvar på den andra: {count}",
  "twoWay.unclear": "Utelämnade, eftersom det de matchas på är tomt eller delat: {count}",
  "twoWay.waiting": "Väntar till nästa synkning: {count}",
  "twoWay.failed": "Nekade: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Uppgifter",
  "recordPage.numbers": "Nyckeltal",
  "recordPage.timeline": "Tidslinje",
  "recordPage.comments": "Kommentarer",
  "recordPage.history": "Historik",
  "recordPage.links": "Refereras från",
  "recordPage.none": "Inget här än.",
  "recordPage.add": "Lägg till",
  "recordPage.all": "Visa alla {count}",
  "recordPage.fewer": "Visa färre",
  "recordPage.arrange": "Ordna sidan",
  "recordPage.columns": "Kolumner",
  "recordPage.column": "Kolumn {number}",
  "recordPage.top": "Överst, hela bredden",
  "recordPage.narrow": "Smal",
  "recordPage.wide": "Bred",
  "recordPage.addBlock": "Lägg till ett block…",
  "recordPage.blockTitle": "Blockets rubrik",
  "recordPage.place": "Var {name} ska stå",
  "recordPage.up": "Flytta upp {name}",
  "recordPage.down": "Flytta ner {name}",
  "recordPage.remove": "Ta bort {name}",
  "recordPage.folded": "Börjar hopfälld",
  "recordPage.chooseFields": "Fält",
  "recordPage.restHint": "Kryssa inte i något för att visa alla fält som inget annat block visar.",
  "recordPage.firstHint": "Kryssa inte i något för att visa de fyra första.",
  "recordPage.order": "Ordning för {name}",
  "recordPage.newest": "Vanlig ordning",
  "recordPage.save": "Spara sidan",
  "recordPage.cancel": "Avbryt",
  "recordPage.standard": "Tillbaka till standardsidan",
  "data.compact": "Kompakta rader",

  // B179 — issued records
  "issue.button": "Utfärda",
  "issue.confirm": "Utfärda nu",
  "issue.draft": "Ett utkast. Numret ges när det utfärdas.",
  "issue.warning":
    "Det får nästa nummer och kan inte längre ändras eller tas bort. Ett fel rättas sedan med en annan post, till exempel en kreditfaktura.",
  "issue.done": "Utfärdad som {number}. Innehållet kan inte längre ändras.",
  "issue.rule": "Utfärdade poster",
  "issue.ruleHelp": "Hjälp om utfärdade poster",
  "issue.ruleProse":
    "För fakturor, kreditfakturor och annat som numreras och sedan är låst. En utfärdad post får nästa nummer utan luckor. Därefter kan bara fälten som är ikryssade här ändras, och den kan inte tas bort. Dess formler behåller sitt värde.",
  "issue.numberIn": "Nummer i",
  "issue.never": "poster utfärdas inte",
  "issue.dateIn": "datum i",
  "issue.prefix": "börjar med",
  "issue.digits": "siffror",
  "issue.first": "första nummer",
  "issue.open": "Får fortfarande ändras efteråt",
  "recordPage.copies": "Kopieras till en ny",

  "issue.unnumbered": "Utkast",
  // B180 — themes
  "theme.title": "Tema",
  "theme.hint": "Hur appen ser ut, överallt där den visas.",
  "theme.choose": "Välj ett tema",
  "theme.close": "Stäng",
  "theme.build": "Anpassa det efter din smak",
  "theme.buildClose": "Dölj valen",
  "theme.remove": "Inget tema",
  "theme.onlyYou": "Bara du ser detta tills du sparar.",
  "theme.save": "Spara temat",
  "theme.cancel": "Avbryt",
  "theme.inLight": "I ljust läge",
  "theme.inDark": "I mörkt läge",
  "theme.colours": "Färger",
  "theme.main": "Huvudfärg",
  "theme.accent": "Andra färg",
  "theme.page": "Sidans bakgrund",
  "theme.panel": "Paneler",
  "theme.text": "Text",
  "theme.readable":
    "Text och länkar görs mörkare där de annars inte går att läsa. Det mörka läget räknas fram ur färgerna.",
  "theme.lightened": "Bakgrunder måste vara ljusa, så den här gjordes ljusare.",
  "theme.borders": "Ramar",
  "theme.border": "Linjer",
  "theme.border.none": "Inga",
  "theme.border.light": "Svaga",
  "theme.border.strong": "Tydliga",
  "theme.borderWidth": "Tjocklek",
  "theme.borderWidth.thin": "Tunn",
  "theme.borderWidth.thick": "Tjock",
  "theme.ownBorderColor": "En egen färg",
  "theme.borderColor": "Ramfärg",
  "theme.shapes": "Former",
  "theme.corners": "Hörn",
  "theme.corners.square": "Raka",
  "theme.corners.slight": "Lätt rundade",
  "theme.corners.normal": "Normala",
  "theme.corners.round": "Mycket rundade",
  "theme.depth": "Djup",
  "theme.depth.flat": "Platt",
  "theme.depth.soft": "Mjuka skuggor",
  "theme.depth.deep": "Djupa skuggor",
  "theme.spacing": "Avstånd",
  "theme.spacing.compact": "Kompakt",
  "theme.spacing.normal": "Normalt",
  "theme.spacing.roomy": "Luftigt",
  "theme.letters": "Bokstäver",
  "theme.fontText": "Typsnitt för text",
  "theme.fontTitle": "Typsnitt för rubriker",
  "theme.font.system": "Läsarens eget",
  "theme.font.serif": "Med seriffer",
  "theme.font.mono": "Skrivmaskin",
  "theme.size": "Storlek",
  "theme.size.small": "Liten",
  "theme.size.normal": "Normal",
  "theme.size.large": "Stor",
  "theme.sampleTitle": "Kunder",
  "theme.sampleText": "Besök på tisdag",
  "theme.sampleNote": "Ändrad i dag",
  "theme.sampleButton": "Lägg till",
  "theme.sampleTag": "Ny",
};
