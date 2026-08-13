import type { TranslationKey } from "./en";

/** German UI strings. */
export const de: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Abmelden",
  "shell.loading": "Wird geladen…",
  "shell.notifications": "Benachrichtigungen",
  "shell.markAllRead": "Alle als gelesen markieren",
  "shell.noNotifications": "Keine Benachrichtigungen.",

  "auth.signInTitle": "Melden Sie sich an",
  "auth.signUpTitle": "Konto erstellen",
  "auth.forgotTitle": "Passwort zurücksetzen",
  "auth.name": "Name",
  "auth.email": "E-Mail",
  "auth.password": "Passwort (mind. 8 Zeichen)",
  "auth.signIn": "Anmelden",
  "auth.signUp": "Konto erstellen",
  "auth.sendResetLink": "Link zum Zurücksetzen senden",
  "auth.resetSent": "Falls ein Konto mit dieser Adresse existiert, ist ein Link unterwegs.",
  "auth.toSignUp": "Noch kein Konto? Jetzt erstellen",
  "auth.toSignIn": "Schon ein Konto? Anmelden",
  "auth.forgotLink": "Passwort vergessen?",
  "auth.newPasswordTitle": "Neues Passwort wählen",
  "auth.newPassword": "Neues Passwort (mind. 8 Zeichen)",
  "auth.setNewPassword": "Neues Passwort speichern",
  "auth.resetDone": "Ihr Passwort wurde aktualisiert. Sie können sich jetzt anmelden.",
  "auth.goToSignIn": "Zur Anmeldung",
  "auth.invalidResetLink": "Dieser Link ist ungültig oder unvollständig.",

  "workspaces.title": "Ihre Arbeitsbereiche",
  "workspaces.newPlaceholder": "Name des neuen Arbeitsbereichs",
  "workspaces.create": "Erstellen",
  "workspaces.welcomeTitle": "Willkommen bei Simitless!",
  "workspaces.welcomeBody":
    "Ein Arbeitsbereich enthält Ihre Apps, deren Daten und die Personen, mit denen Sie sie teilen. Erstellen Sie Ihren ersten Arbeitsbereich — umbenennen können Sie ihn jederzeit.",

  "workspace.apps": "Apps",
  "workspace.settings": "Einstellungen",
  "workspace.noApps": "Noch keine Apps — erstellen Sie unten eine.",
  "workspace.searchApps": "Apps suchen…",
  "workspace.allLabels": "Alle",
  "workspace.noAppsMatch": "Keine passenden Apps.",
  "workspace.newAppPlaceholder": "Name der neuen App",
  "workspace.create": "Erstellen",

  "members.title": "Mitglieder",
  "members.you": "(Sie)",
  "members.online": "online",
  "members.offline": "offline",
  "members.leave": "Verlassen",
  "members.remove": "Entfernen",
  "members.leaveConfirm": "Diesen Arbeitsbereich verlassen?",
  "members.removeConfirm": "{name} aus dem Arbeitsbereich entfernen?",
  "members.pending": "Ausstehende Einladungen",
  "members.revoke": "Zurückziehen",
  "members.invite": "Einladen",
  "members.role.viewer": "Betrachter",
  "members.role.member": "Mitglied",
  "members.role.admin": "Admin",
  "members.role.owner": "Eigentümer",

  "wsSettings.title": "Arbeitsbereich-Einstellungen",
  "wsSettings.general": "Allgemein",
  "wsSettings.rename": "Umbenennen",
  "wsSettings.saved": "Gespeichert.",
  "wsSettings.profile": "Profil",
  "wsSettings.postalAddress": "Hauptpostanschrift",
  "wsSettings.website": "Website-Adresse",
  "wsSettings.supportContact": "Support-Kontakt",
  "wsSettings.defaultLanguage": "Standardsprache",
  "wsSettings.saveProfile": "Profil speichern",
  "wsSettings.yourRole": "Ihre Rolle:",
  "wsSettings.danger": "Gefahrenzone",
  "wsSettings.dangerBody":
    "Das Löschen eines Arbeitsbereichs entfernt alle Apps, Datensätze und Verläufe unwiderruflich.",
  "wsSettings.delete": "Diesen Arbeitsbereich löschen",
  "wsSettings.deleteConfirm":
    "„{name}“ und ALLE Daten wirklich löschen? Das lässt sich nicht rückgängig machen.",
  "wsSettings.notFound": "Arbeitsbereich nicht gefunden.",

  "account.title": "Kontoeinstellungen",
  "account.profile": "Profil",
  "account.saveName": "Namen speichern",
  "account.nameSaved": "Name aktualisiert.",
  "account.email": "E-Mail",
  "account.verified": "bestätigt",
  "account.notVerified": "nicht bestätigt",
  "account.resendVerification": "Bestätigungs-E-Mail erneut senden",
  "account.verificationSent": "Bestätigungs-E-Mail gesendet.",
  "account.changePassword": "Passwort ändern",
  "account.currentPassword": "Aktuelles Passwort",
  "account.passwordChanged": "Passwort geändert. Andere Sitzungen wurden abgemeldet.",

  "breadcrumbs.appMenu": "Anwendungsmenü",
  "app.dashboards": "Dashboards",
  "app.workflows": "Automatisierungen",
  "app.newTablePlaceholder": "Name des neuen Datentyps",
  "app.addTable": "Datentyp hinzufügen",
  "app.noTables": "Noch keine Datentypen — legen Sie einen an, um Ihre Daten zu definieren.",
  "app.schema": "Schema",
  "app.import": "Importieren",
  "app.export": "CSV exportieren",

  // M60 P1: notebook pages
  "app.pages": "Seiten",
  "app.newPage": "Neue Seite",
  "app.noPages": "Noch keine Seiten.",
  "page.title": "Titel",
  "page.untitled": "Unbenannt",
  "page.body": "Inhalt",
  "page.addSubpage": "+ Unterseite hinzufügen",
  "page.subpages": "Unterseiten",
  "page.delete": "Seite löschen",
  "page.deleteConfirm": "Diese Seite und ihre Unterseiten löschen?",
  "page.back": "Zurück zur App",

  "entry.edit": "Bearbeiten",
  "entry.cancelEdit": "Bearbeitung abbrechen",
  "entry.delete": "Löschen",
  "entry.save": "Speichern",
  "entry.cancel": "Abbrechen",
  "entry.history": "Verlauf",
  "entry.noHistory": "Keine aufgezeichneten Änderungen.",
  "entry.restore": "Diese Version wiederherstellen",
  "entry.referencedBy": "Referenziert von",
  "entry.noFields": "Keine Felder.",
  "entry.notFound": "Eintrag nicht gefunden.",
  "entry.lockWarning":
    "Jemand anderes bearbeitet diesen Datensatz gerade — Speichern könnte dessen Änderungen überschreiben.",
  "entry.duplicate": "Duplizieren",
  "entry.close": "Schließen",
  "entry.fullScreen": "Vollbild",

  "tour.title": "Kurze Tour",
  "tour.step1": "Tabellen und Felder finden Sie im Schema-Bereich — gestalten Sie dort Ihre Daten.",
  "tour.step2":
    "Datensätze erscheinen in der Mitte: hinzufügen, suchen, filtern, Ansicht wechseln.",
  "tour.step3": "Dashboards visualisieren Ihre Daten; Automatisierungen erledigen die Arbeit.",
  "tour.step4":
    "Laden Sie Kolleginnen und Kollegen über die Arbeitsbereich-Seite ein — Rollen steuern die Rechte.",
  "tour.done": "Verstanden",

  "theme.toggle": "Design",
  "theme.light": "Hell",
  "theme.dark": "Dunkel",
  "theme.system": "System",
  "lang.label": "Sprache",
  "lang.suggest": "Auf {language} fortfahren?",
  "lang.switch": "Wechseln",
  "lang.keep": "Nein danke",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Einfach ausprobieren — ohne Konto",
  "auth.acceptTermsPrefix": "Ich akzeptiere die",
  "auth.termsOfService": "Nutzungsbedingungen",
  "auth.andThe": "und die",
  "auth.privacyPolicy": "Datenschutzerklärung",
  "account.claimTitle": "Konto übernehmen",
  "account.claimBody":
    "Sie nutzen ein Gastkonto. Hinterlegen Sie E-Mail und Passwort, um Ihre Daten zu behalten und sich überall anzumelden.",
  "account.claim": "Mein Konto erstellen",

  // AI assistant (M35)
  "ai.buildTitle": "Mit KI bauen",
  "ai.promptPlaceholder":
    "Beschreiben Sie die App, die Sie brauchen — Tabellen, Felder, Beziehungen…",
  "ai.generate": "Generieren",
  "ai.generating": "Denke nach…",
  "ai.previewTitle": "Vorgeschlagene App",
  "ai.previewHint": "noch wird nichts angelegt — prüfen Sie zuerst das Schema",
  "ai.create": "Diese App erstellen",
  "ai.discard": "Verwerfen",
  "ai.notConfigured": "KI ist für diesen Arbeitsbereich nicht konfiguriert.",
  "ai.configureLink": "Richten Sie einen Anbieter in den Arbeitsbereich-Einstellungen ein.",
  "ai.askTitle": "KI fragen",
  "ai.askPlaceholder": "Stellen Sie eine Frage zu den Einträgen dieser Tabelle…",
  "ai.askButton": "Fragen",
  "ai.askRecords": "Basierend auf den {count} neuesten Einträgen.",
  "ai.tierFree": "Beantwortet vom kostenlosen Modell.",
  "ai.tierDegraded":
    "Das heutige KI-Kontingent ist aufgebraucht — diese Antwort stammt vom kostenlosen Modell.",
  "ai.fields": "Felder",
  "ai.settingsTitle": "KI-Anbieter",
  "ai.provider": "Anbieter",
  "ai.model": "Modell",
  "ai.baseUrl": "Endpunkt-URL",
  "ai.apiKey": "API-Schlüssel (leer: gespeicherter Schlüssel bleibt)",
  "ai.save": "Speichern",
  "ai.clear": "Konfiguration entfernen",
  "ai.configured": "Konfiguriert: {provider} — {model}",
  "ai.fromPlatform":
    "KI wird von dieser Plattform bereitgestellt ({model}) — nichts einzurichten. Fügen Sie unten Ihren eigenen Schlüssel hinzu, um Ihren eigenen Anbieter und Ihre Abrechnung zu nutzen.",

  // Builder AI (M36)
  "ai.suggestFields": "Felder vorschlagen",
  "ai.suggestNone": "Keine neuen Vorschläge.",
  "ai.add": "Hinzufügen",
  "ai.formulaTitle": "Formel aus einer Beschreibung",
  "ai.formulaPlaceholder": "z. B. Preis mit 20 % MwSt., auf 2 Stellen gerundet",
  "ai.formulaFieldName": "Name des neuen Feldes",
  "ai.addCalculation": "Berechnungsfeld hinzufügen",
  "ai.suggestMapping": "Zuordnung vorschlagen",
  "ai.draftTitle": "Workflow mit KI entwerfen",
  "ai.draftPlaceholder": "z. B. wenn ein Eintrag erstellt wird, an meinen Webhook senden",
  "ai.draftButton": "Entwerfen",
  "ai.draftCreated": "Entwurf deaktiviert angelegt — prüfen, dann aktivieren.",

  // Global search (M42)
  "search.title": "Suchen",
  "search.placeholder": "Apps, Tabellen und Einträge durchsuchen…",
  "search.noResults": "Keine Treffer.",
  "search.hint": "Mindestens 2 Zeichen eingeben.",

  // UX shell (M43)
  "app.tables": "Datentypen",
  "app.appMenu": "App",
  "app.documents": "Dokumente",
  "app.email": "E-Mail",
  "app.exportZip": "Export (.zip)",
  "app.terms": "AGB",
  "app.dataLicence": "Datenlizenz",

  // App main views (M44)
  "app.home": "Start",

  // SaaS consent (B33)
  "terms.updated": "Unsere Nutzungsbedingungen wurden aktualisiert.",
  "terms.review": "Bedingungen ansehen",
  "terms.accept": "Akzeptieren",

  // Research consent (M37 phase 0)
  "research.title": "Forschung und Verbesserung",
  "research.consent": "App-Vorschläge verbessern helfen",
  "research.consentHint":
    "Teilt die Struktur dessen, was Sie bauen — Namen von Typen und Feldern und ihre Verbindungen — niemals die darin enthaltenen Daten.",
  "research.accountHint":
    "Gilt für Arbeitsbereiche, die Sie ab jetzt anlegen; bestehende behalten ihre eigene Einstellung.",
  "research.unanswered": "Sie haben darauf noch nicht geantwortet.",
  "research.workspaceConsent": "Struktur dieses Arbeitsbereichs beitragen",
  "research.withdrawHint":
    "Ausschalten beendet die Erfassung und löscht, was dieser Arbeitsbereich bereits beigetragen hat.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Aus v1 importieren",
  "importV1.working": "Import läuft…",
  "importV1.done": "{tables} Tabelle(n), {fields} Feld(er) und {records} Datensätze importiert.",
  "importV1.notCarried": "Was nicht mitgekommen ist:",

  // Guest hand-over link (B38)
  "claim.title": "Diese Arbeit übernehmen",
  "claim.explainer":
    "Ein Assistent hat das für Sie gebaut. Es geht in Ihr Konto über, wenn Sie es übernehmen — nichts wird zurückgeteilt.",
  "claim.accept": "Zu meinem Konto hinzufügen",
  "claim.signInFirst":
    "Melden Sie sich unten an oder erstellen Sie ein Konto, um es zu übernehmen.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Plugins",
  "plugins.hint":
    "Plugins ergänzen zusätzliche Ansichten von Drittanbietern. Ihre Seiten laufen im Browser jedes Mitglieds in einer Sandbox und sehen nur die Einträge, die das Mitglied ohnehin sehen kann — installieren Sie nur Quellen, denen Sie vertrauen.",
  "plugins.empty": "Keine Plugins installiert.",
  "plugins.install": "Installieren",
  "plugins.uninstall": "Deinstallieren",
  "plugins.fetchFailed": "Das Manifest konnte nicht geladen werden: {error}",
  "plugins.viewMissing": "Diese Ansicht stammt aus einem Plugin, das nicht mehr installiert ist.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Weiter mit {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Gerade hier: {names}",
  "presence.someone": "Jemand anderes",

  // Force-released field claims (B47)
  "locks.revoked": "von einer Administratorin freigegeben",
  "locks.revokedDraft":
    "Ihre ungespeicherte Änderung an {fields} wurde verworfen: Eine Administratorin hat das Feld freigegeben, damit jemand anderes es bearbeiten kann.",
  "locks.title": "Wer gerade arbeitet",
  "locks.hint":
    "Felder, die Bearbeitende gerade halten. Ein Feld freizugeben verwirft die ungespeicherte Änderung der haltenden Person — nutzen Sie das, wenn ein offenes Formular andere blockiert.",
  "locks.none": "Gerade hält niemand ein Feld.",
  "locks.release": "Freigeben",
  "locks.expiresIn": "läuft in {seconds}s ab",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "in der Tabelle {table}",
  "locks.onRecord": "auf einem Datensatz in {table}",
  "locks.releaseConfirm":
    "{field} freigeben? Eine ungespeicherte Änderung von {name} an diesem Feld geht dabei verloren.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "bearbeitet Datensätze",
  "plugins.catalogue": "Verfügbar zur Installation",
  "plugins.choose": "Auswählen",
  "plugins.installed": "Installiert",
  "plugins.about": "Mehr erfahren",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Verzeichnis-Bereitstellung (SCIM)",
  "scim.hint":
    "Lassen Sie Ihr Verzeichnis Mitglieder dieses Arbeitsbereichs automatisch hinzufügen und entfernen. Wer im Verzeichnis entfernt wird, verliert hier die Mitgliedschaft — nicht das Konto, das zu weiteren Arbeitsbereichen gehören kann.",
  "scim.endpoint": "Geben Sie Ihrem Verzeichnis diese URL:",
  "scim.empty": "Noch keine Verzeichnisverbindung.",
  "scim.namePlaceholder": "Name der Verbindung (z. B. Entra, Okta)",
  "scim.create": "Token erstellen",
  "scim.tokenOnce":
    "Token für {name}. Dies ist das einzige Mal, dass es angezeigt wird — kopieren Sie es jetzt in Ihr Verzeichnis.",
  "scim.provisionsAs": "fügt Personen als {role} hinzu",
  "scim.lastUsed": "zuletzt verwendet {when}",
  "scim.neverUsed": "noch nie verwendet",
  "scim.revoke": "Widerrufen",
  "scim.revokeConfirm":
    "{name} widerrufen? Ihr Verzeichnis kann dann keine Mitglieder mehr hinzufügen oder entfernen; die vorhandenen Mitglieder bleiben.",
};
