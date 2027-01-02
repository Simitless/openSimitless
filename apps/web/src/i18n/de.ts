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

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Diese Ansicht laden",
  "data.perspectiveSaveInto":
    "Umbenennen und die aktuellen Filter, Sortierung und Darstellung in dieser Ansicht speichern",
  "data.perspectiveDefault": "Standardansicht",
  "data.perspectiveMakeDefault": "Für alle zur Standardansicht machen",
  "data.perspectiveSharedClickPrivate":
    "Mit dem Arbeitsbereich geteilt — klicken, um sie privat zu machen",
  "data.perspectiveShare": "Mit allen im Arbeitsbereich teilen",
  "data.perspectivePublicLink": "Öffentlicher Nur-Lese-Link (jede Person mit dem Link)",
  "data.perspectiveDelete": "Ansicht löschen",
  "data.perspectiveMenu": "Ansichten — gespeicherte Sichten auf diese Daten",
  "data.perspectiveLabel": "Ansicht",
  "data.perspectiveNamePrompt": "Name für diese Ansicht:",
  "data.displayAs": "Darstellen als",
  "data.viewTable": "Tabelle",
  "data.filterMenu": "Filter — verschachtelte UND/ODER-Bedingungen",
  "data.filterClear": "Alle Filter entfernen",
  "data.issuesTitle": "Datensätze mit einem Wert, den ihr Feld nicht mehr akzeptiert",
  "data.issuesOnly": "Nur diese Datensätze anzeigen",
  "data.issuesStopOnly": "Nicht mehr nur die Datensätze mit diesem Problem anzeigen",
  "data.fieldsSettings": "Felder, Einstellungen und Zugriffsrechte",
  "data.statsPanels": "Statistikpanels",
  "data.importExport": "Daten importieren / exportieren",
  "data.recalculate": "Alle berechneten Felder dieses Datentyps neu auswerten",
  "data.sharedView": "Geteilte Ansicht",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Zum Bearbeiten an Ort und Stelle klicken",
  "data.codePlaceholder": "Code…",
  "data.findByCode": "Einen Datensatz über seinen Code finden",
  "data.columnOptions": "Spaltenoptionen",
  "data.systemColumn": "Systemspalte",
  "data.pageFirst": "Erste Seite",
  "data.pagePrevious": "Vorherige Seite",
  "data.pageNext": "Nächste Seite",
  "data.pageLast": "Letzte Seite",
  "data.pageNumber": "Seitenzahl",
  "data.rowsPerPage": "Zeilen pro Seite",
  "data.searchPlaceholder": "Suchen…",
  "data.groupBy": "Zeilen nach einem Feld gruppieren",
  "data.groupNone": "Keine Gruppierung",
  "data.toggleColumns": "Spalten ein-/ausblenden",
  "data.sortBy": "Sortieren nach:",
  "data.sortToggleDirection": "Richtung umkehren",
  "data.sortRemove": "Entfernen",
  "data.sortAdd": "Sortierfeld hinzufügen",
  "data.sortAddOption": "＋ Sortierung hinzufügen…",
  "data.editRowInPlace": "Die Felder dieser Zeile direkt bearbeiten, ohne den Datensatz zu öffnen",
  "data.noFieldsYet": "Diese Tabelle hat noch keine Felder.",
  "data.addFirstField": "Das erste Feld hinzufügen",
  "data.needsSchemaAccess":
    "Jemand mit Schema-Zugriff muss eins anlegen, bevor Daten hinein können.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Ihre Ansichten",
  "data.perspectivesNoneYet": "Noch keine — die aktuelle Ansicht unten speichern.",
  "data.perspectivesShared": "Mit dem Arbeitsbereich geteilt",
  "data.perspectiveSaveCurrent": "Aktuelle Ansicht speichern…",
  "data.perspectiveDeleteConfirm": "Die Ansicht „{name}“ löschen?",
  "data.clearFilters": "Filter entfernen",
  "data.filter": "Filter",
  "data.issuesHeading": "Werte, die ihr Feld nicht mehr akzeptiert",
  "data.issuesRecordCount": "{count} Datensatz/Datensätze",
  "data.issuesPartial": "Gezählt in den ersten {scanned} Datensätzen — es können mehr sein.",
  "data.exportAs": "{label} exportieren",
  "data.importFrom": "{label} importieren",
  "data.recalculating": "Wird neu berechnet…",
  "data.recalculateProgress": "{updated}/{scanned} aktualisiert",
  "data.recalculateAction": "Neu berechnen",
  "data.newEntry": "Neuer Eintrag",
  "data.publicLink": "Öffentlicher Link:",
  "data.copy": "Kopieren",
  "data.revoke": "Widerrufen",
  "data.statsDescribingOne": "Beschreibt den 1 ausgewählten Datensatz.",
  "data.statsDescribingMany": "Beschreibt die {count} ausgewählten Datensätze.",
  "data.statsDescribingPartial":
    "Beschreibt {count} der {total} ausgewählten Datensätze — der Rest liegt auf anderen Seiten.",
  "data.statsDescribeAll": "Alle beschreiben",
  "data.statsNone": "Für diesen Datentyp gibt es keine Felder mit Statistiken.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Jemand anderes",
  "data.noMatch": "Kein Treffer",
  "data.save": "Speichern",
  "data.cancel": "Abbrechen",
  "data.metaCreated": "Erstellt",
  "data.metaModified": "Geändert",
  "data.sortAscending": "Aufsteigend sortieren",
  "data.sortDescending": "Absteigend sortieren",
  "data.sortClear": "Sortierung aufheben",
  "data.ungroup": "Gruppierung aufheben",
  "data.groupByThisField": "Nach diesem Feld gruppieren",
  "data.hideColumn": "Spalte ausblenden",
  "data.editField": "Feld bearbeiten",
  "data.countResult": "Ergebnis",
  "data.countResults": "Ergebnisse",
  "data.countRecord": "Datensatz",
  "data.countRecords": "Datensätze",
  "data.pagePrefix": "Seite",
  "data.pageOfTotal": "von {total}",
  "data.rowOnPageSelected": "Die 1 Zeile auf dieser Seite ist ausgewählt.",
  "data.rowsOnPageSelected": "Die {count} Zeilen auf dieser Seite sind ausgewählt.",
  "data.selectAllMatchingOne": "Den 1 passenden Datensatz auswählen",
  "data.selectAllMatching": "Alle {total} passenden Datensätze auswählen",
  "data.selectAllCapped": "(auf die ersten {cap} begrenzt)",
  "data.search": "Suchen",
  "data.groupByField": "Nach {name} gruppieren",
  "data.columns": "Spalten",
  "data.columnsHidden": "{count} ausgeblendet",
  "data.columnsData": "Daten",
  "data.columnsMetadata": "Metadaten",
  "data.columnsAll": "Alle",
  "data.columnsNone": "Keine",
  "data.showRows": "Zeige",
  "data.perPage": "pro Seite",
  "data.sortClearAll": "zurücksetzen",
  "data.openRecord": "Öffnen",
  "data.viewRecord": "Ansehen",
  "data.editRecord": "Bearbeiten",
  "data.quickEdit": "Schnell bearbeiten",
  "data.formAccordion": "Formular",
  "data.formAccordionTitle":
    "Das vollständige Formular als Akkordeon unter dieser Zeile öffnen — jedes Feld, im Kontext",
  "data.deleteRecord": "Löschen",
  "data.noResultsFor": "Keine Ergebnisse für „{query}“.",
  "data.noEntriesYet": "Noch keine Einträge.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Hilfe zum Synchronisierungsplan",
  "schema.helpConnectorMatch": "Hilfe zum Abgleichfeld des Konnektors",
  "schema.helpDeliveryMatch": "Hilfe zum Abgleichfeld der Zustellung",
  "schema.helpCommaDecimals": "Hilfe zu Komma-Dezimalstellen",
  "schema.helpNumberBase": "Hilfe zur Zahlenbasis",
  "schema.helpListSeparator": "Hilfe zum Listentrennzeichen",
  "schema.helpCreateLink": "Hilfe zum öffentlichen Erfassungslink",
  "schema.helpReadOnly": "Hilfe zu „schreibgeschützt“",
  "schema.helpHelperField": "Hilfe zu Hilfsfeldern",
  "schema.helpIndexing": "Hilfe zur Indizierung",
  "schema.helpInlineEdit": "Hilfe zur Bearbeitung an Ort und Stelle",
  "schema.helpFieldEditor": "Hilfe zum Feld-Editor",
  "schema.helpTranslatable": "Hilfe zu „übersetzbar“",
  "schema.helpValuePattern": "Hilfe zum Wertemuster",
  "schema.helpPortalVisibility": "Hilfe zur Portal-Sichtbarkeit",
  "schema.helpClosedPeriods": "Hilfe zu abgeschlossenen Perioden",
  "schema.helpRecordLabel": "Hilfe zur Datensatzbezeichnung",
  "schema.helpRecordColour": "Hilfe zur Datensatzfarbe",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Auf diesen Plan hin automatisch synchronisieren, als Cron geschrieben — {example} für stündlich. Leer heißt: nur manuell.",
  "schema.proseConnectorMatch":
    "Eine synchronisierte Zeile, deren Wert hier bereits vorhanden ist, aktualisiert diesen Datensatz, statt einen weiteren einzufügen.",
  "schema.proseDeliveryMatch":
    "Eine Zustellung, deren Wert hier bereits vorhanden ist, aktualisiert diesen Datensatz, statt einen weiteren anzulegen. Wählbar sind nur oben zugeordnete Felder.",
  "schema.proseCommaDecimals":
    "Das Komma als Dezimaltrennzeichen behandeln, sodass „1 234,56“ zu 1234.56 wird.",
  "schema.proseNumberBase":
    "Ganze Zahlen in dieser Basis lesen (2–36) — 16 für hexadezimal, 2 für binär. Leer heißt dezimal.",
  "schema.proseListSeparator": "Listenelemente an dieser Zeichenfolge trennen statt an Kommas.",
  "schema.proseCreateLink":
    "Eine geheime URL, über die jede Person genau einen Datensatz in diese Tabelle einreichen kann — ohne Konto und ohne Zugriff auf den Rest der App.",
  "schema.proseReadOnly":
    "Nach dem Anlegen kann niemand die Werte ändern — auch keine Admins. Für maschinell verwaltete oder einmalig geschriebene Daten.",
  "schema.proseHelperFieldA":
    "Behält den Wert, blendet das Feld aus: nicht im Formular, nicht in der Spaltenliste. Für die Arbeitsteile einer Berechnung — eine Zwischensumme, die eine Formel braucht, ein Code, den ein Import mitbringt.",
  "schema.proseHelperFieldStrong": "Keine Datenschutzeinstellung",
  "schema.proseHelperFieldB":
    ": Der Wert steht weiterhin in Exporten und in der API. Um ihn Personen vorzuenthalten, setzen Sie stattdessen das Leserecht des Feldes.",
  "schema.proseIndexing":
    "Einen Index auf diesem Feld halten, damit Filtern und Sortieren schnell bleiben, während die Tabelle wächst. Wird im Hintergrund aufgebaut; Sie können weiterarbeiten.",
  "schema.proseInlineEdit":
    "Den Wert dieses Feldes direkt in der Tabelle bearbeiten, per Klick auf die Zelle (die Inline-Bearbeitung des Altsystems). Bei schreibgeschützten oder berechneten Feldern nicht angeboten.",
  "schema.proseFieldEditor":
    "Welches Bedienelement Personen zum Ausfüllen dieses Feldes benutzen. Der Editor eines Plugins ändert nur das — gespeichert wird weiterhin der Wert dieser Feldart, gleich validiert und lesbar für Exporte, Formeln und die API, ob das Plugin installiert ist oder nicht.",
  "schema.proseTranslatable":
    "Datensätze können Übersetzungen dieses Feldes in den Inhaltssprachen der App tragen (M58); der gespeicherte Wert bleibt in der Standardsprache.",
  "schema.proseValuePattern":
    "Werte müssen diesem regulären Ausdruck entsprechen; geprüft beim Tippen und noch einmal beim Speichern des Datensatzes.",
  "schema.prosePortalVisibility":
    "Externe Portalnutzer — Personen ohne Platz in diesem Arbeitsbereich — können hier Datensätze einreichen und die selbst eingereichten sehen, mehr nicht.",
  "schema.proseClosedPeriods":
    "Datensätze mit einem Datum am oder vor dem Abschlusstag sind festgeschrieben: keine Änderungen, keine Löschungen, und nichts Neues mit einem Datum in der Periode — Untertabellenzeilen werden mit ihrem übergeordneten Datensatz festgeschrieben. Einen Monat abzuschließen heißt, den Tag vorzurücken; ihn wieder zu öffnen heißt, ihn zurückzusetzen, und beides landet in der Konfigurationshistorie der App.",
  "schema.proseRecordLabel":
    "Die Felder, aus denen sich die Anzeigebezeichnung jedes Datensatzes zusammensetzt — überall dort, wo ein Datensatz benannt statt vollständig gezeigt wird. Klicken Sie sie in der Reihenfolge an, in der sie gelesen werden sollen.",
  "schema.proseRecordColour":
    "Das Feld, dessen Wert jeden Datensatz einfärbt, wo eine Ansicht Farbe zeigt — etwa den Rand einer Ordnerkachel. Entweder ein Farbfeld oder ein beliebiges Auswahlfeld, dessen Optionen Farben tragen („blockiert“ ist rot). Wird bei jeder Anzeige neu aus dem Feld gelesen, sodass eine Änderung am Feld die Farbe sofort ändert.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Datentyp",
  "schema.rename": "Umbenennen",
  "schema.fieldName": "Feldname",
  "schema.required": "erforderlich",
  "schema.unique": "eindeutig",
  "schema.readOnly": "schreibgeschützt",
  "schema.helperField": "Hilfsfeld",
  "schema.indexed": "indiziert",
  "schema.inlineEdit": "Inline-Bearbeitung",
  "schema.builtInEditor": "eingebauter Editor",
  "schema.translatable": "übersetzbar",
  "schema.editableBy": "bearbeitbar von",
  "schema.visibleTo": "sichtbar für",
  "schema.viewableBy": "einsehbar von",
  "schema.save": "Speichern",
  "schema.cancel": "Abbrechen",
  "schema.delete": "Löschen",
  "schema.addField": "Feld hinzufügen",
  "schema.editFieldTitle": "Einstellungen und Zugriff dieses Feldes bearbeiten",
  "schema.uniqueValues": "eindeutige Werte",
  "schema.requiredConditionally": "erforderlich, bedingt",
  "schema.roleRestricted": "rollenbeschränktes Feld",
  "schema.valuePatternPlaceholder": "Muster (Regex)",
  "schema.defaultPlaceholder": "Vorgabe",
  "schema.prefillsNewRecords": "Füllt neue Datensätze vor",
  "schema.strandedWarning":
    "⚠ Dieses Speichern würde {count}{more} Datensätze mit einem Wert zurücklassen, den dieses Feld nicht mehr akzeptiert — zum Beispiel „{sample}“. Nichts wird gelöscht: sie bleiben, markiert, und erscheinen in der Problemliste der Tabelle.",
  "schema.subTypes": "Untertypen",
  "schema.noSubTypes":
    "Keine — Datensätze eines Untertyps leben in einem übergeordneten Datensatz.",
  "schema.addSubType": "Untertyp hinzufügen",
  "schema.newSubTypeName": "Name des neuen Untertyps",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "Farbe",
  "schema.reset": "zurücksetzen",
  "schema.pageSize": "Seitengröße",
  "schema.hideDisplayOnly": "Ausblenden (nur Darstellung — keine Zugriffskontrolle)",
  "schema.recordOpening": "Datensatz öffnen (Popup-Editor des Altsystems)",
  "schema.opensAs": "öffnet als",
  "schema.popupMode": "Popup-Modus",
  "schema.popupWidth": "Popup-Breite",
  "schema.hideOnRecordView": "In der Datensatzansicht ausblenden (Popup oder ganze Seite)",
  "schema.showAsTab":
    "als Reiter am übergeordneten Datensatz zeigen (statt als gestapelter Abschnitt)",
  "schema.membersSeeOwn": "Mitglieder sehen nur ihre eigenen Datensätze",
  "schema.membersEditOwn": "Mitglieder bearbeiten nur ihre eigenen Datensätze",
  "schema.portalVisible": "im Portal sichtbar (externe Nutzer)",
  "schema.closedPeriod": "Abgeschlossene Periode",
  "schema.closedThrough": "abgeschlossen bis",
  "schema.recordsPerParent":
    "Datensätze je übergeordnetem Datensatz (Objektbeschränkungen des Altsystems)",
  "schema.childCountHint":
    "„Höchstens“ weist den Datensatz ab, der es überschreiten würde; „mindestens“ weist das Löschen ab, das darunter fallen würde — ein übergeordneter Datensatz hat bei seiner Anlage keine Kinder, eine Untergrenze lässt sich also nur beim Verringern durchsetzen.",
  "schema.recordLabel": "Datensatzbezeichnung",
  "schema.recordLabelHint":
    "Wählen Sie die Felder (in der Reihenfolge), die jeden Datensatz überall benennen — Beziehungen, Suche, Brotkrumen. Nicht gesetzt = automatisch (erstes Textfeld mit einem Wert).",
  "schema.recordColour": "Datensatzfarbe",
  "schema.noColourSources":
    "Fügen Sie dieser Tabelle ein Farbfeld hinzu oder setzen Sie Farben auf die Optionen eines Auswahlfeldes, um dies zu nutzen.",
  "schema.dataLicence": "Datenlizenz",
  "schema.overrideForTable": "Für diese Tabelle überschreiben",
  "schema.dataConnectors": "Datenkonnektoren",
  "schema.connectorsHint":
    "Zeilen aus einer externen Quelle in diese Tabelle holen. Quellspalten werden über den Namen auf Felder abgebildet. Ein Abgleichfeld macht aus einer erneuten Synchronisierung desselben Wertes eine Aktualisierung statt einer neuen Zeile; ein Plan synchronisiert automatisch statt nur auf Abruf.",
  "schema.syncNow": "Jetzt synchronisieren",
  "schema.addConnector": "Konnektor hinzufügen",
  "schema.matchOn": "abgleichen über",
  "schema.syncSchedulePlaceholder": "Cron (aus)",
  "schema.syncSchedule": "Synchronisierungsplan",
  "schema.matchField": "Abgleichfeld",
  "schema.deliveryMatchField": "Abgleichfeld der Zustellung",
  "schema.inboundWebhook": "Eingehender Webhook",
  "schema.webhookHint":
    "Eine URL, an die ein externes System (n8n, Zapier, Stripe…) JSON POSTet und damit hier einen Datensatz anlegt oder aktualisiert — ohne Konto, ohne Formular.",
  "schema.incomingKeyPlaceholder": "eingehender JSON-Schlüssel (customer.email)",
  "schema.revoke": "widerrufen",
  "schema.rotate": "erneuern",
  "schema.mintNewSecret": "Neues Geheimnis erzeugen — der alte Link hört auf zu funktionieren",
  "schema.publicCreateLink": "Öffentlicher Erfassungslink",
  "schema.createLink": "Link erstellen",
  "schema.portalUsersSee": "Portalnutzer sehen",
  "schema.acceptSubmissions": "Einreichungen annehmen",
  "schema.remove": "entfernen",
  "schema.valuePlaceholder": "Wert",
  "schema.valueOrMePlaceholder": "Wert oder {{me.email}}",
  "schema.optionLabelsIn": "Optionsbezeichnungen in",
  "schema.saveLabels": "Bezeichnungen speichern",
  "schema.changeKindTo": "Art ändern in",
  "schema.commaDecimals": "Komma-Dezimalstellen",
  "schema.radixPlaceholder": "Basis",
  "schema.numberBase": "Zahlenbasis",
  "schema.separatorPlaceholder": "Trennzeichen",
  "schema.listSeparator": "Listentrennzeichen",
  "schema.previewConversion": "Umwandlung vorschauen",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Wertemuster",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "abgleichen über {name}",
  "schema.addRule": "＋ Regel hinzufügen",
  "schema.portalRulesA":
    "Regeln werden mit UND verknüpft. Werte dürfen die angemeldete Person referenzieren:",
  "schema.portalRulesB": "Der klassische Aufbau: ein E-Mail-Feld, das",
  "schema.portalRulesEquals": "gleich",
  "schema.portalRulesC":
    "zeigt jedem Kunden die Zeilen, die ein Ersteller unter seiner Adresse abgelegt hat.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "speichern",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Neu: {table}",
  "createLink.intro":
    "Füllen Sie das Formular unten aus — Ihre Eingabe geht direkt in den Arbeitsbereich.",
  "createLink.thanks": "Vielen Dank — Ihre Eingabe wurde gespeichert.",
  "createLink.again": "Weiteren Eintrag senden",
  "createLink.loading": "Wird geladen…",
  "createLink.gone":
    "Dieses Formular ist nicht verfügbar. Der Link wurde möglicherweise widerrufen oder die Adresse ist unvollständig.",
  "share.loading": "Wird geladen…",
  "share.poweredBy": "Bereitgestellt mit Simitless",
  "share.readOnly": "{table} · schreibgeschützt",
  "share.noEntries": "Keine Einträge.",
  "share.viewGone":
    "Diese Ansicht ist nicht verfügbar. Die Veröffentlichung wurde möglicherweise zurückgezogen oder die Adresse ist unvollständig.",
  "share.pageGone":
    "Diese Seite ist nicht verfügbar. Die Veröffentlichung wurde möglicherweise zurückgezogen oder die Adresse ist unvollständig.",
  "invite.loading": "Einladung wird geladen…",
  "invite.join": "{workspace} beitreten",
  "invite.asRole": "Sie wurden als {role} eingeladen.",
  "invite.accept": "Einladung annehmen",
  "invite.needsAccount":
    "Melden Sie sich unten an oder erstellen Sie ein Konto, um sie anzunehmen.",
  "invite.spentAccepted":
    "Diese Einladung wurde bereits verwendet. Melden Sie sich an — der Arbeitsbereich sollte dort auf Sie warten.",
  "invite.spentDeclined":
    "Diese Einladung wurde abgelehnt. Bitten Sie die absendende Person um eine neue.",
  "invite.spentExpired":
    "Diese Einladung ist abgelaufen. Bitten Sie die absendende Person um eine neue.",
  "invite.unknown":
    "Dieser Einladungslink ist ungültig. Bitten Sie die absendende Person um einen neuen.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Wird geladen…",
  "portal.pages": "Seiten",
  "portal.allPages": "← Alle Seiten",
  "portal.checkInbox": "Sehen Sie in Ihrem Posteingang nach",
  "portal.checkInboxBody":
    "Falls {email} hier verwendet werden kann, haben wir einen Link dorthin geschickt. Folgen Sie dem Link, um sich anzumelden.",
  "portal.backToLogin": "Zurück zur Anmeldung",
  "portal.signInOrCreate": "Melden Sie sich an oder erstellen Sie ein Konto, um loszulegen.",
  "portal.signInOnly": "Melden Sie sich an, um fortzufahren.",
  "portal.createAccount": "Konto erstellen",
  "portal.logIn": "Anmelden",
  "portal.logOut": "Abmelden",
  "portal.yourName": "Ihr Name",
  "portal.email": "E-Mail",
  "portal.password": "Passwort (8+ Zeichen)",
  "portal.emailMeALink": "Link per E-Mail senden",
  "portal.noPassword": "Kein Passwort? Senden Sie mir stattdessen einen Anmeldelink per E-Mail",
  "portal.usePassword": "Stattdessen ein Passwort verwenden",
  "portal.submit": "Absenden",
  "portal.save": "Speichern",
  "portal.cancel": "Abbrechen",
  "portal.edit": "Bearbeiten",
  "portal.emptyOwn": "Sie haben noch nichts hinzugefügt.",
  "portal.emptyAll": "Hier ist noch nichts.",
  "portal.verifyTitle": "Bitte bestätigen Sie Ihre E-Mail-Adresse.",
  "portal.verifyBody":
    "Wir haben einen Bestätigungslink an Ihren Posteingang gesendet. Sobald Sie ihn bestätigen, erscheinen Ihre Datensätze hier.",
  "portal.noTables": "Dieses Portal hat noch keine Datentypen.",
  "portal.unavailable":
    "Dieses Portal ist nicht verfügbar. Der Link wurde möglicherweise entfernt oder die Adresse ist unvollständig.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Wird geladen…",
  "openApp.poweredBy": "Bereitgestellt mit Simitless",
  "openApp.openApp": "App öffnen →",
  "openApp.protected": "Diese App ist geschützt",
  "openApp.passphrase": "Passphrase",
  "openApp.open": "Öffnen",
  "openApp.introduceYourself":
    "Die herausgebende Stelle dieser App bittet Besucher, sich vorzustellen.",
  "openApp.captureName": "Name",
  "openApp.captureEmail": "E-Mail",
  "openApp.capturePhone": "Telefon",
  "openApp.continue": "Weiter",
  "openApp.requestJoin": "Beitritt zu diesem Arbeitsbereich anfragen",
  "openApp.joinSent": "Anfrage gesendet — eine Administratorin oder ein Administrator prüft sie.",
  "openApp.signInToRequest": "Anmelden, um Zugriff anzufragen",
  "openApp.contentLanguage": "Inhaltssprache",
  "openApp.langDefault": "Standard",
  "openApp.submitEntry": "+ Eintrag senden",
  "openApp.entryRecorded": "Danke — Ihr Eintrag wurde gespeichert.",
  "openApp.noRecords": "Noch keine Datensätze.",
  "openApp.footer": "Öffentliche, schreibgeschützte Ansicht · bereitgestellt mit Simitless ·",
  "openApp.termsLink": "Nutzungsbedingungen & Datenlizenz",
  "legal.publicOnly": "Diese Seite gibt es nur für öffentliche Apps.",
  "legal.title": "Nutzungsbedingungen & Datenlizenz",
  "legal.composedA": "Automatisch zusammengestellt aus dem, was",
  "legal.composedB": " angibt.",
  "legal.theApp": "Die Anwendung",
  "legal.noDescription": "(noch keine Beschreibung festgelegt)",
  "legal.operator": "Betreiber",
  "legal.aWorkspace": "Ein Simitless-Arbeitsbereich",
  "legal.administeredBy": ", verwaltet von {name}",
  "legal.contactOperator": ". Kontaktieren Sie den Betreiber über die Anwendung selbst.",
  "legal.access": "Zugriff",
  "legal.publiclyReadable": "Diese Anwendung ist öffentlich lesbar.",
  "legal.visitorsMaySubmit":
    "Besucher können auch neue Datensätze einsenden; Einsendungen laufen durch die Datenstruktur des Betreibers und können moderiert oder entfernt werden.",
  "legal.membersOnlyWrite":
    "Nur Mitglieder des Arbeitsbereichs können Datensätze hinzufügen oder ändern.",
  "legal.dataLicence": "Datenlizenz",
  "legal.providedUnder": "Die hier veröffentlichten Daten stehen unter",
  "legal.attribution": "Namensnennung ist erforderlich.",
  "legal.noCommercial": "Kommerzielle Nutzung ist nicht gestattet.",
  "legal.noModified": "Die Weitergabe in veränderter Form ist nicht gestattet.",
  "legal.shareAlike": "Abgeleitete Daten müssen unter derselben Lizenz stehen.",
  "legal.noLicence":
    "Es ist keine ausdrückliche Datenlizenz festgelegt — alle Rechte liegen beim Betreiber, sofern nicht anders angegeben.",
  "legal.operatorTerms": "Bedingungen des Betreibers",
  "legal.additionalTerms": "Der Betreiber veröffentlicht zusätzliche Bedingungen:",
  "legal.platform": "Plattform",
  "legal.hosted":
    "Gehostet auf Simitless. Die Plattform speichert die Daten im Auftrag des Betreibers und erhebt keine Rechte daran.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menü",
  "shell.closeMenu": "Menü schließen",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (in {field})",
  "presence.reading": "{name} (liest)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Standardansicht",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Ihre Daten",
  "portal.download": "Kopie herunterladen",
  "portal.eraseMe": "Meinen Zugang entfernen",
  "portal.eraseConfirm":
    "Ihren Zugang zu dieser App entfernen? Von Ihnen eingereichte Datensätze verbleiben beim Eigentümer der App, aber nicht mehr mit Ihrem Konto verknüpft.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Personen in {org}",
  "portal.orgAdmin": "Admin",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Geben Sie den sechsstelligen Code aus Ihrer Authenticator-App ein.",
  "auth.twoFactorCode": "Sechsstelliger Code",
  "auth.twoFactorVerify": "Bestätigen",
  "auth.twoFactorHint":
    "Telefon verloren? Geben Sie stattdessen einen Ihrer Wiederherstellungscodes ein.",
  "auth.twoFactorBad": "Dieser Code wurde nicht akzeptiert.",
  "account.twoFactor": "Zwei-Faktor-Authentifizierung",
  "account.twoFactorBody":
    "Beim Anmelden zusätzlich zum Passwort einen Code aus Ihrer Authenticator-App verlangen.",
  "account.twoFactorEnabled": "Die Zwei-Faktor-Authentifizierung ist aktiv.",
  "account.twoFactorTurnOn": "Zwei-Faktor aktivieren",
  "account.twoFactorTurnOff": "Zwei-Faktor deaktivieren",
  "account.twoFactorScan":
    "Scannen Sie dies in Ihrer Authenticator-App oder fügen Sie die Adresse dort ein und bestätigen Sie dann mit dem angezeigten Code.",
  "account.twoFactorCode": "Sechsstelliger Code",
  "account.twoFactorConfirm": "Code bestätigen",
  "account.twoFactorCodesTitle": "Wiederherstellungscodes",
  "account.twoFactorCodesBody":
    "Bewahren Sie diese sicher auf. Jeder Code meldet Sie einmal an, wenn Sie Ihr Telefon verlieren, und sie werden nur jetzt angezeigt.",
  "account.twoFactorOn": "Die Zwei-Faktor-Authentifizierung ist jetzt aktiv.",
  "account.twoFactorOff": "Die Zwei-Faktor-Authentifizierung ist jetzt deaktiviert.",
  "account.twoFactorFailed": "Dieses Passwort wurde nicht akzeptiert.",
  "account.twoFactorBadCode": "Dieser Code wurde nicht akzeptiert.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Passkeys",
  "account.passkeysBody":
    "Melden Sie sich mit Fingerabdruck, Gesicht oder einem Sicherheitsschlüssel an. Ein Passkey lässt sich nicht per Phishing stehlen: Der Browser prüft die Website, bevor er ihn verwendet.",
  "account.passkeyName": "Diesem Passkey einen Namen geben",
  "account.passkeyAdd": "Passkey hinzufügen",
  "account.passkeyAdded": "Passkey hinzugefügt.",
  "account.passkeyFailed": "Dieser Passkey konnte nicht hinzugefügt werden.",
  "account.passkeyRemove": "Entfernen",
  "account.passkeyNone": "Noch keine Passkeys.",
  "account.passkeySynced": "synchronisiert",
  "account.passkeyThisDevice": "nur auf diesem Gerät",
  "account.passkeyUnnamed": "Passkey ohne Namen",
  "account.passkeyOnlyOne":
    "Das ist Ihr einziger Passkey. Legen Sie einen zweiten auf einem anderen Gerät an — ein Passkey, der nur auf einem Gerät liegt, geht mit ihm verloren.",
  "auth.passkeySignIn": "Mit einem Passkey anmelden",
  "auth.passkeyFailed": "Mit diesem Passkey konnten Sie nicht angemeldet werden.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Bestätigen Sie, dass Sie es sind",
  "stepUp.body":
    "Hier werden auf einmal viele Daten übergeben, deshalb fragen wir noch einmal nach. Ihre Antwort gilt {minutes} Minuten.",
  "stepUp.confirm": "Bestätigen",
  "stepUp.cancel": "Abbrechen",
  "stepUp.failed": "Das wurde nicht akzeptiert.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Geräte",
  "account.devicesBody":
    "Browser, aus denen sich dieses Konto angemeldet hat. Für einen neuen gibt es eine E-Mail, damit Sie erfahren, wenn jemand anderes Ihr Passwort benutzt. Wird einer vergessen, gilt die nächste Anmeldung von dort als neu.",
  "account.deviceForget": "Vergessen",
  "account.deviceNone": "Noch keine Geräte erfasst.",
  "account.deviceUnknownNetwork": "unbekanntes Netzwerk",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Mit Ihrem Identitätsanbieter bestätigen",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Ihre Änderung wurde nicht gespeichert — der Server war nicht erreichbar. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Noch nicht gesendet — Sie scheinen offline zu sein. Es wird gesendet, sobald die Verbindung zurückkehrt; lassen Sie diesen Tab offen.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Diesen Datensatz auswählen",
  "data.selectAllRows": "Alle Datensätze auf dieser Seite auswählen",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Tabellenname",
  "schema.fieldKindLabel": "Feldart",
  "schema.connectorKindLabel": "Konnektorart",
  "schema.mapToFieldLabel": "Feld, auf das dieser Schlüssel abgebildet wird",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Name des Arbeitsbereichs",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Rolle dieses Mitglieds",
  "members.roleForInviteLabel": "Rolle der Person, die Sie einladen",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Auf diesem Gerät zwischengespeichert",
  "capture.notRecordsYet":
    "Ohne Verbindung erfasst. Das sind erst dann Datensätze, wenn der Server sie annimmt.",
  "capture.waiting": "{count} warten auf das Senden.",
  "capture.refused": "{count} wurden nicht angenommen",
  "capture.retry": "Erneut versuchen",
  "capture.discard": "Verwerfen",
  "capture.taken": "Auf diesem Gerät gespeichert — wird gesendet, sobald Sie wieder online sind.",
  "capture.unavailable":
    "Dieser Browser kann offline nichts aufbewahren — zum Speichern ist eine Verbindung nötig.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Wo Sie sind",
  "app.tablesNav": "Datentypen dieser Anwendung",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Aktionen",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Das ändert, wohin Anmeldung und Passwort-Zurücksetzungen gehen, deshalb fragen wir vorher noch einmal. Ihre Antwort gilt {minutes} Minuten.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Diese Seite wurde nicht gefunden",
  "notFound.body":
    "Vielleicht ist die Adresse falsch geschrieben, die Seite wurde umbenannt oder entfernt, oder Sie haben keinen Zugriff darauf.",
  "notFound.home": "Zu meinen Arbeitsbereichen",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "App bearbeiten",
  "build.done": "Bearbeitung beenden",
  "build.banner": "Sie bearbeiten diese App. Wer sie nur nutzt, sieht diese Bedienelemente nicht.",
  "app.nothingYet": "Hier wurde noch nichts eingerichtet.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Beschreibung — wird unter dem Feldnamen angezeigt",
  "schema.fieldUnit": "Einheit (kg, €, h)",
  "schema.fieldHelp": "Hilfe — ausführlichere Hinweise, unter dem Eingabefeld",
  "schema.fieldDefault": "Standardwert für neue Datensätze",
  "schema.moveEarlier": "Früher",
  "schema.moveLater": "Später",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Änderungen werden laufend gespeichert.",
  "autosave.pending": "Wird gleich gespeichert…",
  "autosave.saving": "Wird gespeichert…",
  "autosave.saved": "Alle Änderungen gespeichert.",
  "autosave.failed": "Noch nicht gespeichert.",
  "autosave.done": "Fertig",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Anzeige",
  "data.moreActions": "Weitere Aktionen für diesen Datensatz",
  "data.confirmDeleteRecord": "Diesen Datensatz löschen?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Breite im Formular",
  "schema.widthHalf": "Halbe Zeile",
  "schema.widthFull": "Ganze Zeile",
  "schema.widthThird": "Ein Drittel der Zeile",
  "schema.fieldSection": "Hier einen neuen Abschnitt beginnen, mit dem Titel",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Hier einen neuen Reiter beginnen, mit dem Titel",
  "schema.hideLabel": "Namen im Formular ausblenden",
  "form.tabHasError": "Auf diesem Reiter ist etwas zu prüfen",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Ein fester Wert",
  "schema.defaultNone": "Kein Standardwert",
  "schema.defaultToday": "Der Tag, an dem der Datensatz angelegt wird",
  "schema.defaultYesterday": "Der Tag davor",
  "schema.defaultTomorrow": "Der Tag danach",
  "schema.defaultNow": "Der Moment, in dem der Datensatz angelegt wird",
  "schema.defaultCurrentUser": "Wer den Datensatz anlegt",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Eine halbe Stunde, beginnend wenn der Datensatz angelegt wird",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Zeitzone",
  "wsSettings.zoneUnset": "Nicht festgelegt (gilt als UTC)",
  "wsSettings.defaultZoneHint":
    "Wessen Kalender „heute“ meint, wenn niemand am Bildschirm sitzt: ein Workflow, ein Webhook, eine gespeicherte Regel. Alle sehen Datum und Uhrzeit weiterhin in ihrer eigenen Zeitzone.",
  "wsSettings.useMyZone": "Meine verwenden ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Eigene Domains",
  "domains.intro":
    "Öffnen Sie dies unter einer eigenen Adresse. Fügen Sie eine Domain hinzu, weisen Sie nach, dass sie Ihnen gehört (ein DNS-TXT-Eintrag oder eine Datei auf der Website), und richten Sie sie dann auf diese Plattform.",
  "domains.failed": "Überprüfung fehlgeschlagen",
  "domains.wholeWorkspace": "Der gesamte Arbeitsbereich",
  "domains.appGone": "eine App, die nicht mehr existiert",
  "domains.opens": "Öffnet",
  "domains.verified": "bestätigt",
  "domains.failing": "Prüfung schlägt fehl",
  "domains.failingUntil": "Prüfung schlägt fehl, läuft in {days} Tagen ab",
  "domains.expired": "abgelaufen",
  "domains.pending": "ausstehend",
  "domains.recheck": "Erneut prüfen",
  "domains.verify": "Bestätigen",
  "domains.remove": "Entfernen",
  "domains.dnsRecord": "DNS-TXT-Eintrag",
  "domains.orHttp": "oder stellen Sie diesen Wert als reinen Text bereit unter",
  "domains.lastCheck": "Letzte Prüfung: {error}",
  "domains.name": "Domainname",
  "domains.add": "Domain hinzufügen",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Läuft in der Zeitzone {zone}",
  "schedule.zoneUnset": "Läuft in UTC: Für diesen Arbeitsbereich ist keine Zeitzone festgelegt",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Lassen Sie diesen Eintrag bestehen. Die Domain wird jeden Tag erneut geprüft, und dies ist der Nachweis, der weiter funktioniert, sobald sie hierher zeigt.",
  "domains.httpUntil": "Die Datei funktioniert nur, bis die Domain hierher zeigt.",
  "domains.pointHere": "Hierhin verweisen:",
  "domains.pointApex":
    "Für eine Domain ohne Subdomain (example.com), bei der kein CNAME erlaubt ist, verwenden Sie einen ALIAS- oder ANAME-Eintrag auf {target} oder einen A-Eintrag auf dessen Adresse.",
  "domains.verifiedKeep": "Behalten Sie den TXT-Eintrag, der täglich geprüft wird:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "erreichbar",
  "domains.notReaching": "zeigt noch nicht hierher",
  "domains.reachHint":
    "Dieser Name gehört Ihnen, aber diese Seite antwortet darunter noch nicht. Fügen Sie den Eintrag unten hinzu und prüfen Sie dann erneut. Ein neuer Eintrag ist nicht sofort überall sichtbar.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Ihr Konto wird auf {platform} verwaltet",
  "confined.body":
    "{domain} ist die Adresse eines einzelnen Arbeitsbereichs. Eine Anmeldung hier öffnet diesen Arbeitsbereich und sonst nichts. Passwort, Bestätigung in zwei Schritten, Benachrichtigungen und andere Arbeitsbereiche finden Sie auf {platform}.",
  "confined.open": "Mein Konto auf {platform} öffnen",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Über {platform} anmelden",
  "handover.doorHint":
    "Für einen Passkey oder die Anmeldung Ihrer Organisation, oder wenn Sie dort bereits angemeldet sind.",
  "handover.failed":
    "Diese Anmeldung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.",
  "handover.signInFor": "Melden Sie sich an, um zu {domain} fortzufahren",
  "handover.askTitle": "Bei {domain} anmelden?",
  "handover.askBody":
    "{domain} wird von einem unserer Kunden betrieben. Wenn Sie fortfahren, kennt die Seite Sie als {email}.",
  "handover.continue": "Als {email} fortfahren",
  "handover.cancel": "Dort nicht anmelden",
  "handover.working": "Sie werden bei {domain} angemeldet…",
  "handover.unknownDomain":
    "{domain} ist keine Seite, die wir betreiben, daher gibt es nichts, wobei Sie sich anmelden könnten.",
  "handover.incomplete":
    "Dieser Link ist unvollständig. Gehen Sie zurück zu der Seite, von der Sie gekommen sind, und wählen Sie erneut die Anmeldung.",
  "handover.error":
    "Wir konnten Sie nicht bei {domain} anmelden. Gehen Sie dorthin zurück und versuchen Sie es erneut.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Sie melden sich auf {platform} an oder erstellen dort ein Konto und kommen direkt hierher zurück.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Ein neues Passwort wird auf {platform} festgelegt, nicht hier.",
  "auth.resetElsewhereLink": "Auf {platform} fortfahren",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Zuvor müssen wir prüfen, dass Sie es noch sind. Das geschieht auf {platform}, und Sie kommen direkt hierher zurück.",
  "stepUp.elsewhereContinue": "Auf {platform} fortfahren",
  "handover.proofTitle": "Bestätigen Sie für {domain}, dass Sie es sind",
  "handover.proofBody":
    "{domain} hat uns gebeten zu prüfen, dass Sie es noch sind, bevor dort etwas herausgegeben wird. Nach der Bestätigung gelangen Sie direkt dorthin zurück.",
  "handover.proofButton": "Bestätigen, dass Sie es sind",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Kein Zugang zu {app}",
  "portal.noAccessBody":
    "Sie sind als {email} angemeldet. Dieses Konto hat hier keinen Zugang erhalten.",
  "portal.noAccessHint":
    "Falls Sie unter einer anderen Adresse Zugang erhalten haben, melden Sie sich ab und mit dieser an.",
  "portal.useAnotherAccount": "Abmelden und ein anderes Konto verwenden",

  // B138 — a portal that could not be read
  "portal.loadFailed":
    "Diese Seite konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
  "portal.retry": "Erneut versuchen",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "über {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Diese Einladung gilt für {email}. Melden Sie sich mit dieser Adresse an, um Zugang zu erhalten.",
  "portal.noAccessUnconfirmed":
    "Diese Adresse wurde noch nicht bestätigt. Falls Sie hierher eingeladen wurden, bestätigen Sie sie zuerst: Die Anmeldung über einen per E-Mail an sie gesendeten Link genügt dafür.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Personen einladen",
  "portalInvite.noPortal":
    "Um Personen einzuladen, zeigen Sie zuerst eine Tabelle im Portal an: Aktivieren Sie in den Einstellungen der Tabelle „im Portal sichtbar“.",
  "portalInvite.addressesLabel": "E-Mail-Adressen, die eingeladen werden sollen",
  "portalInvite.addressesPlaceholder":
    "E-Mail-Adressen — eine pro Zeile oder durch Kommas getrennt, höchstens {max} auf einmal",
  "portalInvite.orgLabel": "Organisation für die eingeladenen Personen",
  "portalInvite.noOrg": "keine Organisation",
  "portalInvite.roleLabel": "Rolle in der Organisation",
  "portalInvite.roleAdmin": "Admin der Organisation",
  "portalInvite.resultMailed":
    "Eingeladen: {count}. Die Adresse des Portals wird jeder Person per E-Mail geschickt.",
  "portalInvite.resultNotMailed": "Eingeladen: {count}. Es wurde keine E-Mail gesendet.",
  "portalInvite.resultAlready": "Bereits eingeladen: {list}.",
  "portalInvite.resultHasAccess": "Hat bereits Zugang: {list}.",
  "portalInvite.resultInvalid": "Keine E-Mail-Adresse: {list}.",
  "portalInvite.addressMail": "Eingeladene Personen melden sich hier an:",
  "portalInvite.addressNoMail":
    "Dieser Server versendet keine E-Mails. Bitten Sie die eingeladenen Personen, sich mit der eingeladenen Adresse hier anzumelden:",
  "portalInvite.copied": "Kopiert ✓",
  "portalInvite.pendingTitle": "Eingeladen, noch nicht angemeldet ({count})",
  "portalInvite.emailedOn": "E-Mail gesendet am {date}",
  "portalInvite.notEmailed": "keine E-Mail gesendet",
  "portalInvite.send": "E-Mail senden",
  "portalInvite.sendAgain": "Erneut senden",
  "portalInvite.revokeConfirm": "Die Einladung für {email} zurücknehmen?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Letzte Aktualisierung am {date}",
  "stamp.title": "Bereitgestellt am {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "Automatisierung „{name}“",
  "history.byDeletedAutomation": "eine gelöschte Automatisierung",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "Datenkonnektor „{name}“",
  "history.byDeletedConnector": "ein gelöschter Datenkonnektor",
  "history.byWebhook": "eingehender Webhook",
  "history.byForm": "öffentlicher Erfassungslink",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Sie testen Simitless ohne Konto. Alles, was Sie hier erstellen, bleibt erhalten, sobald Sie eines anlegen.",
  "guest.keep": "Meine Arbeit behalten",
  "guest.signOutConfirm":
    "Sie haben noch kein Konto erstellt. Wenn Sie sich abmelden, können Sie nicht zu diesem Arbeitsbereich zurückkehren. Trotzdem abmelden?",

  // B168: a record's timeline
  "timeline.title": "Zeitverlauf",
  "timeline.all": "Alles",
  "timeline.changes": "Änderungen",
  "timeline.comments": "Kommentare",
  "timeline.emails": "E-Mails",
  "timeline.related": "Verknüpfte Datensätze",
  "timeline.created": "Datensatz angelegt",
  "timeline.changed": "Datensatz geändert",
  "timeline.restored": "Frühere Fassung wiederhergestellt",
  "timeline.emptied": "geleert",
  "timeline.emailTo": "E-Mail an {address}",
  "timeline.emailHidden":
    "Eine E-Mail zu diesem Datensatz. Der Text wird nicht angezeigt, weil er ein für Sie verborgenes Feld zitieren könnte.",
  "timeline.emailFailed": "Nicht gesendet",
  "timeline.emailLogged": "Nicht gesendet: Es ist kein Mailserver eingerichtet",
  "timeline.earlier": "Frühere anzeigen",
  "timeline.empty": "Noch nichts vorhanden.",
  "schema.timelineDate": "Datum im Zeitverlauf anderer Datensätze",
  "schema.timelineAdded": "wann der Datensatz angelegt wurde",
  "schema.timelineNever": "dort nicht anzeigen",
  "schema.timelineHint":
    "Ein Datensatz dieser Tabelle erscheint im Zeitverlauf jedes Datensatzes, mit dem er verknüpft oder dem er untergeordnet ist.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Beide Seiten abgleichen",
  "twoWay.intro":
    "Änderungen von hier werden in den Dienst geschrieben, Änderungen von dort werden übernommen. Ein auf einer Seite gelöschter Datensatz bleibt auf der anderen.",
  "twoWay.field": "Feld",
  "twoWay.column": "Spalte im Dienst",
  "twoWay.direction": "Richtung",
  "twoWay.off": "Nicht abgeglichen",
  "twoWay.both": "In beide Richtungen",
  "twoWay.in": "Nur übernommen",
  "twoWay.out": "Nur gesendet",
  "twoWay.match": "Datensätze sind dieselben, wenn dies gleich ist",
  "twoWay.prefer": "Wenn beide Seiten dasselbe Feld geändert haben",
  "twoWay.preferThere": "Den Wert des Dienstes behalten",
  "twoWay.preferHere": "Den hiesigen Wert behalten",
  "twoWay.save": "Speichern",
  "twoWay.preview": "Zeigen, was ein Abgleich täte",
  "twoWay.stop": "Nur Datensätze übernehmen",
  "twoWay.wouldDo": "Noch wurde nichts geschrieben. Ein Abgleich täte dies:",
  "twoWay.nothing": "Beide Seiten stimmen schon überein",
  "twoWay.inserted": "Hier hinzugefügt: {count}",
  "twoWay.updated": "Hier geändert: {count}",
  "twoWay.sentNew": "Im Dienst hinzugefügt: {count}",
  "twoWay.sentChanged": "Im Dienst geändert: {count}",
  "twoWay.conflicts": "Auf beiden Seiten geänderte Felder: {count}",
  "twoWay.gone": "Auf einer Seite gelöscht, auf der anderen behalten: {count}",
  "twoWay.unclear": "Ausgelassen, weil das Abgleichsfeld leer oder mehrfach vorhanden ist: {count}",
  "twoWay.waiting": "Für den nächsten Abgleich übrig: {count}",
  "twoWay.failed": "Abgelehnt: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Details",
  "recordPage.numbers": "Kennzahlen",
  "recordPage.timeline": "Zeitachse",
  "recordPage.comments": "Kommentare",
  "recordPage.history": "Verlauf",
  "recordPage.links": "Verwiesen von",
  "recordPage.none": "Noch nichts vorhanden.",
  "recordPage.add": "Hinzufügen",
  "recordPage.all": "Alle {count} anzeigen",
  "recordPage.fewer": "Weniger anzeigen",
  "recordPage.arrange": "Seite anordnen",
  "recordPage.columns": "Spalten",
  "recordPage.column": "Spalte {number}",
  "recordPage.top": "Oben, über die ganze Breite",
  "recordPage.narrow": "Schmal",
  "recordPage.wide": "Breit",
  "recordPage.addBlock": "Block hinzufügen…",
  "recordPage.blockTitle": "Titel des Blocks",
  "recordPage.place": "Platz von {name}",
  "recordPage.up": "{name} nach oben",
  "recordPage.down": "{name} nach unten",
  "recordPage.remove": "{name} entfernen",
  "recordPage.folded": "Anfangs zugeklappt",
  "recordPage.chooseFields": "Felder",
  "recordPage.restHint":
    "Nichts ankreuzen, um alle Felder zu zeigen, die kein anderer Block zeigt.",
  "recordPage.firstHint": "Nichts ankreuzen, um die ersten vier zu zeigen.",
  "recordPage.order": "Reihenfolge von {name}",
  "recordPage.newest": "Übliche Reihenfolge",
  "recordPage.save": "Seite speichern",
  "recordPage.cancel": "Abbrechen",
  "recordPage.standard": "Zurück zur Standardseite",
  "data.compact": "Kompakte Zeilen",

  // B179 — issued records
  "issue.button": "Ausstellen",
  "issue.confirm": "Jetzt ausstellen",
  "issue.draft": "Ein Entwurf. Die Nummer wird beim Ausstellen vergeben.",
  "issue.warning":
    "Es erhält die nächste Nummer und kann nicht mehr geändert oder gelöscht werden. Ein Fehler wird dann mit einem weiteren Beleg berichtigt, etwa einer Gutschrift.",
  "issue.done": "Ausgestellt als {number}. Der Inhalt kann nicht mehr geändert werden.",
  "issue.rule": "Ausgestellte Belege",
  "issue.ruleHelp": "Hilfe zu ausgestellten Belegen",
  "issue.ruleProse":
    "Für Rechnungen, Gutschriften und alles, was nummeriert und danach unveränderlich ist. Ein ausgestellter Beleg erhält lückenlos die nächste Nummer. Danach können sich nur die hier angekreuzten Felder ändern, und er kann nicht gelöscht werden. Seine Formeln behalten ihren Wert.",
  "issue.numberIn": "Nummer in",
  "issue.never": "Belege werden nicht ausgestellt",
  "issue.dateIn": "Datum in",
  "issue.prefix": "beginnt mit",
  "issue.digits": "Stellen",
  "issue.first": "erste Nummer",
  "issue.open": "Darf sich danach noch ändern",
  "recordPage.copies": "In einen neuen übernommen",

  "issue.unnumbered": "Entwurf",
  // B180 — themes
  "theme.title": "Design",
  "theme.hint": "Wie diese App aussieht, überall, wo man sie sieht.",
  "theme.choose": "Design wählen",
  "theme.close": "Schließen",
  "theme.build": "Nach Ihrem Geschmack anpassen",
  "theme.buildClose": "Auswahl ausblenden",
  "theme.remove": "Kein Design",
  "theme.onlyYou": "Nur Sie sehen das, bis Sie es speichern.",
  "theme.save": "Design speichern",
  "theme.cancel": "Abbrechen",
  "theme.inLight": "Im hellen Modus",
  "theme.inDark": "Im dunklen Modus",
  "theme.colours": "Farben",
  "theme.main": "Hauptfarbe",
  "theme.accent": "Zweite Farbe",
  "theme.page": "Seitenhintergrund",
  "theme.panel": "Flächen",
  "theme.text": "Text",
  "theme.readable":
    "Text und Links werden abgedunkelt, wo man sie sonst nicht lesen könnte. Der dunkle Modus wird aus diesen Farben berechnet.",
  "theme.lightened": "Hintergründe müssen hell sein, deshalb wurde dieser aufgehellt.",
  "theme.borders": "Rahmen",
  "theme.border": "Linien",
  "theme.border.none": "Keine",
  "theme.border.light": "Zart",
  "theme.border.strong": "Kräftig",
  "theme.borderWidth": "Stärke",
  "theme.borderWidth.thin": "Dünn",
  "theme.borderWidth.thick": "Dick",
  "theme.ownBorderColor": "Eine eigene Farbe",
  "theme.borderColor": "Rahmenfarbe",
  "theme.shapes": "Formen",
  "theme.corners": "Ecken",
  "theme.corners.square": "Eckig",
  "theme.corners.slight": "Leicht rund",
  "theme.corners.normal": "Normal",
  "theme.corners.round": "Sehr rund",
  "theme.depth": "Tiefe",
  "theme.depth.flat": "Flach",
  "theme.depth.soft": "Weiche Schatten",
  "theme.depth.deep": "Tiefe Schatten",
  "theme.spacing": "Abstände",
  "theme.spacing.compact": "Kompakt",
  "theme.spacing.normal": "Normal",
  "theme.spacing.roomy": "Geräumig",
  "theme.letters": "Schrift",
  "theme.fontText": "Schriftart für Text",
  "theme.fontTitle": "Schriftart für Titel",
  "theme.font.system": "Die des Geräts",
  "theme.font.serif": "Mit Serifen",
  "theme.font.mono": "Schreibmaschine",
  "theme.size": "Größe",
  "theme.size.small": "Klein",
  "theme.size.normal": "Normal",
  "theme.size.large": "Groß",
  "theme.sampleTitle": "Kunden",
  "theme.sampleText": "Besuch am Dienstag",
  "theme.sampleNote": "Heute geändert",
  "theme.sampleButton": "Hinzufügen",
  "theme.sampleTag": "Neu",
};
