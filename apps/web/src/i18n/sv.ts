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
};
