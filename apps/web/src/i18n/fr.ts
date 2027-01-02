import type { TranslationKey } from "./en";

/** French UI strings (vocabulary aligned with the legacy Simitless FR files). */
export const fr: Record<TranslationKey, string> = {
  // Shell / chrome
  "shell.signOut": "Se déconnecter",
  "shell.loading": "Chargement…",
  "shell.notifications": "Notifications",
  "shell.markAllRead": "Tout marquer comme lu",
  "shell.noNotifications": "Aucune notification.",

  // Auth
  "auth.signInTitle": "Connectez-vous à votre compte",
  "auth.signUpTitle": "Créez votre compte",
  "auth.forgotTitle": "Réinitialiser votre mot de passe",
  "auth.name": "Nom",
  "auth.email": "E-mail",
  "auth.password": "Mot de passe (8 caractères min.)",
  "auth.signIn": "Se connecter",
  "auth.signUp": "Créer le compte",
  "auth.sendResetLink": "Envoyer le lien de réinitialisation",
  "auth.resetSent": "Si cette adresse possède un compte, un lien de réinitialisation est en route.",
  "auth.toSignUp": "Pas encore de compte ? Créez-en un",
  "auth.toSignIn": "Déjà un compte ? Connectez-vous",
  "auth.forgotLink": "Mot de passe oublié ?",
  "auth.newPasswordTitle": "Choisissez un nouveau mot de passe",
  "auth.newPassword": "Nouveau mot de passe (8 caractères min.)",
  "auth.setNewPassword": "Définir le nouveau mot de passe",
  "auth.resetDone": "Votre mot de passe a été mis à jour. Vous pouvez maintenant vous connecter.",
  "auth.goToSignIn": "Aller à la connexion",
  "auth.invalidResetLink": "Ce lien de réinitialisation est invalide ou incomplet.",

  // Workspaces list
  "workspaces.title": "Vos espaces de travail",
  "workspaces.newPlaceholder": "Nom du nouvel espace",
  "workspaces.create": "Créer",
  "workspaces.welcomeTitle": "Bienvenue sur Simitless !",
  "workspaces.welcomeBody":
    "Un espace de travail regroupe vos applications, leurs données et les personnes avec qui vous les partagez. Créez votre premier espace pour commencer — vous pourrez le renommer à tout moment.",

  // Workspace page
  "workspace.apps": "applications",
  "workspace.settings": "Paramètres",
  "workspace.noApps": "Aucune application — créez-en une ci-dessous.",
  "workspace.searchApps": "Rechercher des applications…",
  "workspace.allLabels": "Toutes",
  "workspace.noAppsMatch": "Aucune application ne correspond.",
  "workspace.newAppPlaceholder": "Nom de la nouvelle application",
  "workspace.create": "Créer",

  // Members
  "members.title": "Membres",
  "members.you": "(vous)",
  "members.online": "en ligne",
  "members.offline": "hors ligne",
  "members.leave": "Quitter",
  "members.remove": "Retirer",
  "members.leaveConfirm": "Quitter cet espace de travail ?",
  "members.removeConfirm": "Retirer {name} de l'espace de travail ?",
  "members.pending": "Invitations en attente",
  "members.revoke": "Révoquer",
  "members.invite": "Inviter",
  "members.role.viewer": "lecteur",
  "members.role.member": "membre",
  "members.role.admin": "admin",
  "members.role.owner": "propriétaire",

  // Workspace settings
  "wsSettings.title": "Paramètres de l'espace de travail",
  "wsSettings.general": "Général",
  "wsSettings.rename": "Renommer",
  "wsSettings.saved": "Enregistré.",
  "wsSettings.profile": "Profil",
  "wsSettings.postalAddress": "Adresse postale principale",
  "wsSettings.website": "Adresse du site web",
  "wsSettings.supportContact": "Contact support",
  "wsSettings.defaultLanguage": "Langue par défaut",
  "wsSettings.saveProfile": "Enregistrer le profil",
  "wsSettings.yourRole": "Votre rôle :",
  "wsSettings.danger": "Zone de danger",
  "wsSettings.dangerBody":
    "Supprimer un espace de travail efface définitivement toutes ses applications, données et historiques.",
  "wsSettings.delete": "Supprimer cet espace de travail",
  "wsSettings.deleteConfirm":
    "Vraiment supprimer « {name} » et TOUTES ses données ? Cette action est irréversible.",
  "wsSettings.notFound": "Espace de travail introuvable.",

  // Account settings
  "account.title": "Paramètres du compte",
  "account.profile": "Profil",
  "account.saveName": "Enregistrer le nom",
  "account.nameSaved": "Nom mis à jour.",
  "account.email": "E-mail",
  "account.verified": "vérifié",
  "account.notVerified": "non vérifié",
  "account.resendVerification": "Renvoyer l'e-mail de vérification",
  "account.verificationSent": "E-mail de vérification envoyé.",
  "account.changePassword": "Changer de mot de passe",
  "account.currentPassword": "Mot de passe actuel",
  "account.passwordChanged": "Mot de passe modifié. Les autres sessions ont été déconnectées.",

  // App page chrome
  "breadcrumbs.appMenu": "Menu de l'application",
  "app.dashboards": "Tableaux de bord",
  "app.workflows": "Automatisations",
  "app.newTablePlaceholder": "Nom du nouveau type de données",
  "app.addTable": "Ajouter un type de données",
  "app.noTables": "Aucun type de données — ajoutez-en un pour définir vos données.",
  "app.schema": "Schéma",
  "app.import": "Importer",
  "app.export": "Exporter en CSV",

  // M60 P1: notebook pages
  "app.pages": "Pages",
  "app.newPage": "Nouvelle page",
  "app.noPages": "Aucune page pour l'instant.",
  "page.title": "Titre",
  "page.untitled": "Sans titre",
  "page.body": "Contenu",
  "page.addSubpage": "+ Ajouter une sous-page",
  "page.subpages": "Sous-pages",
  "page.delete": "Supprimer la page",
  "page.deleteConfirm": "Supprimer cette page et ses sous-pages ?",
  "page.back": "Retour à l'application",

  // Entry page
  "entry.edit": "Modifier",
  "entry.cancelEdit": "Annuler la modification",
  "entry.delete": "Supprimer",
  "entry.save": "Enregistrer",
  "entry.cancel": "Annuler",
  "entry.history": "Historique",
  "entry.noHistory": "Aucune modification enregistrée.",
  "entry.restore": "Restaurer cette version",
  "entry.referencedBy": "Référencé par",
  "entry.noFields": "Aucun champ.",
  "entry.notFound": "Fiche introuvable.",
  "entry.lockWarning":
    "Quelqu'un d'autre modifie cette fiche en ce moment — enregistrer pourrait écraser ses changements.",
  "entry.duplicate": "Dupliquer",
  "entry.close": "Fermer",
  "entry.fullScreen": "Plein écran",

  // Onboarding tour
  "tour.title": "Visite rapide",
  "tour.step1":
    "Les types de données et les champs vivent dans le panneau Schéma — concevez-y vos données.",
  "tour.step2": "Les fiches s'affichent au centre : ajoutez, cherchez, filtrez et changez de vue.",
  "tour.step3":
    "Les tableaux de bord visualisent vos données ; les automatisations les font vivre.",
  "tour.step4":
    "Invitez des collègues depuis la page de l'espace — les rôles contrôlent leurs droits.",
  "tour.done": "Compris",

  // Theme & language
  "theme.toggle": "Thème",
  "theme.light": "Clair",
  "theme.dark": "Sombre",
  "theme.system": "Système",
  "lang.label": "Langue",
  "lang.suggest": "Continuer en {language} ?",
  "lang.switch": "Changer",
  "lang.keep": "Non merci",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Essayer sans compte",
  "auth.acceptTermsPrefix": "J'accepte les",
  "auth.termsOfService": "Conditions générales d'utilisation",
  "auth.andThe": "et la",
  "auth.privacyPolicy": "Politique de confidentialité",
  "account.claimTitle": "Enregistrer votre compte",
  "account.claimBody":
    "Vous utilisez un compte invité. Ajoutez un e-mail et un mot de passe pour conserver vos données et vous connecter de partout.",
  "account.claim": "Créer mon compte",

  // AI assistant (M35)
  "ai.buildTitle": "Construire avec l'IA",
  "ai.promptPlaceholder":
    "Décrivez l'application qu'il vous faut — types de données, champs, relations…",
  "ai.generate": "Générer",
  "ai.generating": "Réflexion…",
  "ai.previewTitle": "Application proposée",
  "ai.previewHint": "rien n'est encore créé — vérifiez d'abord le schéma",
  "ai.create": "Créer cette application",
  "ai.discard": "Abandonner",
  "ai.notConfigured": "L'IA n'est pas configurée pour cet espace de travail.",
  "ai.configureLink": "Configurez un fournisseur dans les réglages de l'espace.",
  "ai.askTitle": "Demander à l'IA",
  "ai.askPlaceholder": "Posez une question sur les fiches de ce type de données…",
  "ai.askButton": "Demander",
  "ai.askRecords": "D'après les {count} fiches les plus récentes.",
  "ai.tierFree": "Réponse fournie par le modèle gratuit.",
  "ai.tierDegraded": "Le quota d'IA du jour est épuisé — cette réponse vient du modèle gratuit.",
  "ai.fields": "champs",
  "ai.settingsTitle": "Fournisseur d'IA",
  "ai.provider": "Fournisseur",
  "ai.model": "Modèle",
  "ai.baseUrl": "URL du point d'accès",
  "ai.apiKey": "Clé API (vide : la clé enregistrée est conservée)",
  "ai.save": "Enregistrer",
  "ai.clear": "Supprimer la configuration",
  "ai.configured": "Configuré : {provider} — {model}",
  "ai.fromPlatform":
    "L'IA est fournie par cette plateforme ({model}) — rien à configurer. Ajoutez votre propre clé ci-dessous pour utiliser votre fournisseur et votre facturation.",

  // Builder AI (M36)
  "ai.suggestFields": "Suggérer des champs",
  "ai.suggestNone": "Aucune nouvelle suggestion.",
  "ai.add": "Ajouter",
  "ai.formulaTitle": "Formule à partir d'une description",
  "ai.formulaPlaceholder": "p. ex. prix avec TVA à 20 %, arrondi à 2 décimales",
  "ai.formulaFieldName": "Nom du nouveau champ",
  "ai.addCalculation": "Ajouter le champ calculé",
  "ai.suggestMapping": "Suggérer la correspondance",
  "ai.draftTitle": "Rédiger un workflow avec l'IA",
  "ai.draftPlaceholder": "p. ex. quand une fiche est créée, l'envoyer à mon webhook",
  "ai.draftButton": "Rédiger",
  "ai.draftCreated": "Brouillon créé désactivé — relisez-le, puis activez-le.",

  // Global search (M42)
  "search.title": "Rechercher",
  "search.placeholder": "Rechercher applications, types de données et fiches…",
  "search.noResults": "Aucun résultat.",
  "search.hint": "Saisissez au moins 2 caractères.",

  // UX shell (M43)
  "app.tables": "Types de données",
  "app.appMenu": "Application",
  "app.documents": "Documents",
  "app.email": "E-mail",
  "app.exportZip": "Exporter (.zip)",
  "app.terms": "Conditions générales",
  "app.dataLicence": "Licence des données",

  // App main views (M44)
  "app.home": "Accueil",

  // SaaS consent (B33)
  "terms.updated": "Nos conditions générales ont été mises à jour.",
  "terms.review": "Consulter les conditions",
  "terms.accept": "Accepter",

  // Research consent (M37 phase 0)
  "research.title": "Recherche et amélioration",
  "research.consent": "Aider à améliorer les suggestions d'applications",
  "research.consentHint":
    "Partage la structure de ce que vous construisez — noms des types et des champs, et leurs liens — jamais les données qu'ils contiennent.",
  "research.accountHint":
    "S'applique aux espaces de travail que vous créerez désormais ; les espaces existants conservent leur propre réglage.",
  "research.unanswered": "Vous n'avez pas encore répondu.",
  "research.workspaceConsent": "Contribuer avec la structure de cet espace de travail",
  "research.withdrawHint":
    "Désactiver arrête la collecte et supprime ce que cet espace de travail a déjà transmis.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Importer depuis v1",
  "importV1.working": "Import en cours…",
  "importV1.done":
    "{tables} type(s) de données, {fields} champ(s) et {records} enregistrement(s) importés.",
  "importV1.notCarried": "Ce qui n'a pas suivi :",

  // Guest hand-over link (B38)
  "claim.title": "Récupérer ce travail",
  "claim.explainer":
    "Un assistant l'a construit pour vous. Cela rejoint votre compte quand vous le récupérez ; rien n'est repartagé.",
  "claim.accept": "Ajouter à mon compte",
  "claim.signInFirst": "Connectez-vous ou créez un compte ci-dessous pour le récupérer.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Extensions",
  "plugins.hint":
    "Les extensions ajoutent des vues supplémentaires créées par des tiers. Leurs pages s'exécutent dans le navigateur de chaque membre, dans un bac à sable, et ne voient que les fiches que ce membre peut déjà consulter — n'installez que des sources de confiance.",
  "plugins.empty": "Aucune extension installée.",
  "plugins.install": "Installer",
  "plugins.uninstall": "Désinstaller",
  "plugins.fetchFailed": "Le manifeste n'a pas pu être récupéré : {error}",
  "plugins.viewMissing": "Cette vue provient d'une extension qui n'est plus installée.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Continuer avec {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Ici en ce moment : {names}",
  "presence.someone": "Quelqu'un d'autre",

  // Force-released field claims (B47)
  "locks.revoked": "libéré par un administrateur",
  "locks.revokedDraft":
    "Votre modification non enregistrée sur {fields} a été abandonnée : un administrateur a libéré le champ pour qu'une autre personne puisse le modifier.",
  "locks.title": "Qui travaille",
  "locks.hint":
    "Champs actuellement retenus par des éditeurs. En libérer un abandonne la modification non enregistrée de la personne qui le retient — à utiliser quand un formulaire resté ouvert bloque les autres.",
  "locks.none": "Personne ne retient de champ pour le moment.",
  "locks.release": "Libérer",
  "locks.expiresIn": "expire dans {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "dans {table}",
  "locks.onRecord": "sur un enregistrement de {table}",
  "locks.releaseConfirm":
    "Libérer {field} ? Toute modification non enregistrée de {name} sur ce champ sera abandonnée.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "modifie des enregistrements",
  "plugins.catalogue": "Disponibles à l'installation",
  "plugins.choose": "Choisir",
  "plugins.installed": "Installé",
  "plugins.about": "En savoir plus",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Provisionnement par annuaire (SCIM)",
  "scim.hint":
    "Laissez votre annuaire ajouter et retirer les membres de cet espace automatiquement. Retirer quelqu'un dans l'annuaire met fin à son adhésion ici — pas à son compte, qui peut appartenir à d'autres espaces.",
  "scim.endpoint": "Donnez cette URL à votre annuaire :",
  "scim.empty": "Aucune connexion d'annuaire pour l'instant.",
  "scim.namePlaceholder": "Nom de la connexion (p. ex. Entra, Okta)",
  "scim.create": "Créer un jeton",
  "scim.tokenOnce":
    "Jeton pour {name}. C'est la seule fois où il s'affiche — copiez-le dans votre annuaire maintenant.",
  "scim.provisionsAs": "ajoute les personnes comme {role}",
  "scim.lastUsed": "dernière utilisation {when}",
  "scim.neverUsed": "jamais utilisé",
  "scim.revoke": "Révoquer",
  "scim.revokeConfirm":
    "Révoquer {name} ? Votre annuaire ne pourra plus ajouter ni retirer de membres, et les membres actuels restent.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Charger cette perspective",
  "data.perspectiveSaveInto":
    "Renommer et enregistrer les filtres, le tri et l'affichage actuels dans cette perspective",
  "data.perspectiveDefault": "Perspective par défaut",
  "data.perspectiveMakeDefault": "Définir par défaut pour tout le monde",
  "data.perspectiveSharedClickPrivate": "Partagée avec l'espace — cliquez pour la rendre privée",
  "data.perspectiveShare": "Partager avec tout l'espace",
  "data.perspectivePublicLink": "Lien public en lecture seule (toute personne ayant le lien)",
  "data.perspectiveDelete": "Supprimer la perspective",
  "data.perspectiveMenu": "Perspectives — vues enregistrées de ces données",
  "data.perspectiveLabel": "Perspective",
  "data.perspectiveNamePrompt": "Nommez cette perspective :",
  "data.displayAs": "Afficher en",
  "data.viewTable": "Tableau",
  "data.filterMenu": "Filtrer — conditions ET/OU imbriquées",
  "data.filterClear": "Effacer tous les filtres",
  "data.issuesTitle": "Enregistrements dont la valeur n'est plus acceptée par leur champ",
  "data.issuesOnly": "N'afficher que ces enregistrements",
  "data.issuesStopOnly": "Ne plus afficher uniquement les enregistrements concernés",
  "data.fieldsSettings": "Champs, réglages et droits d'accès",
  "data.statsPanels": "Panneaux de statistiques",
  "data.importExport": "Importer / exporter des données",
  "data.recalculate": "Recalculer tous les champs calculés de ce type de données",
  "data.sharedView": "Vue partagée",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Cliquez pour modifier sur place",
  "data.codePlaceholder": "Code…",
  "data.findByCode": "Trouver un enregistrement par son code",
  "data.columnOptions": "Options de la colonne",
  "data.systemColumn": "Colonne système",
  "data.pageFirst": "Première page",
  "data.pagePrevious": "Page précédente",
  "data.pageNext": "Page suivante",
  "data.pageLast": "Dernière page",
  "data.pageNumber": "Numéro de page",
  "data.rowsPerPage": "Lignes par page",
  "data.searchPlaceholder": "Rechercher…",
  "data.groupBy": "Grouper les lignes par un champ",
  "data.groupNone": "Aucun groupement",
  "data.toggleColumns": "Afficher / masquer les colonnes",
  "data.sortBy": "Trier par :",
  "data.sortToggleDirection": "Inverser le sens",
  "data.sortRemove": "Retirer",
  "data.sortAdd": "Ajouter un champ de tri",
  "data.sortAddOption": "＋ ajouter un tri…",
  "data.editRowInPlace":
    "Modifier les champs de cette ligne sur place, sans ouvrir l'enregistrement",
  "data.noFieldsYet": "Ce tableau n'a pas encore de champs.",
  "data.addFirstField": "Ajouter le premier champ",
  "data.needsSchemaAccess":
    "Une personne ayant accès au schéma doit en ajouter un avant que des données puissent y entrer.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Vos perspectives",
  "data.perspectivesNoneYet": "Aucune pour l'instant — enregistrez la vue actuelle ci-dessous.",
  "data.perspectivesShared": "Partagées avec l'espace",
  "data.perspectiveSaveCurrent": "Enregistrer la vue actuelle comme perspective…",
  "data.perspectiveDeleteConfirm": "Supprimer la perspective « {name} » ?",
  "data.clearFilters": "Effacer les filtres",
  "data.filter": "Filtrer",
  "data.issuesHeading": "Valeurs que leur champ n'accepte plus",
  "data.issuesRecordCount": "{count} enregistrement(s)",
  "data.issuesPartial":
    "Comptés dans les {scanned} premiers enregistrements — il peut y en avoir d'autres.",
  "data.exportAs": "Exporter {label}",
  "data.importFrom": "Importer {label}",
  "data.recalculating": "Recalcul…",
  "data.recalculateProgress": "{updated}/{scanned} mis à jour",
  "data.recalculateAction": "Recalculer",
  "data.newEntry": "Nouvel enregistrement",
  "data.publicLink": "Lien public :",
  "data.copy": "Copier",
  "data.revoke": "Révoquer",
  "data.statsDescribingOne": "Décrit le 1 enregistrement sélectionné.",
  "data.statsDescribingMany": "Décrit les {count} enregistrements sélectionnés.",
  "data.statsDescribingPartial":
    "Décrit {count} des {total} enregistrements sélectionnés — les autres sont sur d'autres pages.",
  "data.statsDescribeAll": "Tout décrire",
  "data.statsNone": "Aucun champ avec statistiques sur ce type de données.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Quelqu'un d'autre",
  "data.noMatch": "Aucune correspondance",
  "data.save": "Enregistrer",
  "data.cancel": "Annuler",
  "data.metaCreated": "Créé",
  "data.metaModified": "Modifié",
  "data.sortAscending": "Trier par ordre croissant",
  "data.sortDescending": "Trier par ordre décroissant",
  "data.sortClear": "Supprimer le tri",
  "data.ungroup": "Dégrouper",
  "data.groupByThisField": "Grouper par ce champ",
  "data.hideColumn": "Masquer la colonne",
  "data.editField": "Modifier le champ",
  "data.countResult": "résultat",
  "data.countResults": "résultats",
  "data.countRecord": "enregistrement",
  "data.countRecords": "enregistrements",
  "data.pagePrefix": "Page",
  "data.pageOfTotal": "sur {total}",
  "data.rowOnPageSelected": "La 1 ligne de cette page est sélectionnée.",
  "data.rowsOnPageSelected": "Les {count} lignes de cette page sont sélectionnées.",
  "data.selectAllMatchingOne": "Sélectionner le 1 enregistrement correspondant",
  "data.selectAllMatching": "Sélectionner les {total} enregistrements correspondants",
  "data.selectAllCapped": "(limité aux {cap} premiers)",
  "data.search": "Rechercher",
  "data.groupByField": "Grouper par {name}",
  "data.columns": "Colonnes",
  "data.columnsHidden": "{count} masquées",
  "data.columnsData": "Données",
  "data.columnsMetadata": "Métadonnées",
  "data.columnsAll": "Toutes",
  "data.columnsNone": "Aucune",
  "data.showRows": "Afficher",
  "data.perPage": "par page",
  "data.sortClearAll": "effacer",
  "data.openRecord": "Ouvrir",
  "data.viewRecord": "Voir",
  "data.editRecord": "Modifier",
  "data.quickEdit": "Édition rapide",
  "data.formAccordion": "Formulaire",
  "data.formAccordionTitle":
    "Ouvrir le formulaire complet en accordéon sous cette ligne — chaque champ, en contexte",
  "data.deleteRecord": "Supprimer",
  "data.noResultsFor": "Aucun résultat pour « {query} ».",
  "data.noEntriesYet": "Aucun enregistrement pour l'instant.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Aide sur la planification de synchronisation",
  "schema.helpConnectorMatch": "Aide sur le champ de correspondance du connecteur",
  "schema.helpDeliveryMatch": "Aide sur le champ de correspondance de la livraison",
  "schema.helpCommaDecimals": "Aide sur les décimales à virgule",
  "schema.helpNumberBase": "Aide sur la base numérique",
  "schema.helpListSeparator": "Aide sur le séparateur de liste",
  "schema.helpCreateLink": "Aide sur le lien public de création",
  "schema.helpReadOnly": "Aide sur la lecture seule",
  "schema.helpHelperField": "Aide sur les champs auxiliaires",
  "schema.helpIndexing": "Aide sur l'indexation",
  "schema.helpInlineEdit": "Aide sur l'édition sur place",
  "schema.helpFieldEditor": "Aide sur l'éditeur du champ",
  "schema.helpTranslatable": "Aide sur les champs traduisibles",
  "schema.helpValuePattern": "Aide sur le motif de la valeur",
  "schema.helpPortalVisibility": "Aide sur la visibilité dans le portail",
  "schema.helpClosedPeriods": "Aide sur les périodes clôturées",
  "schema.helpRecordLabel": "Aide sur l'intitulé de l'enregistrement",
  "schema.helpRecordColour": "Aide sur la couleur de l'enregistrement",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Synchroniser automatiquement selon cette planification, écrite en cron — {example} pour toutes les heures. Vide signifie manuel seulement.",
  "schema.proseConnectorMatch":
    "Une ligne synchronisée dont la valeur existe déjà ici met à jour cet enregistrement au lieu d'en insérer un autre.",
  "schema.proseDeliveryMatch":
    "Une livraison dont la valeur existe déjà ici met à jour cet enregistrement au lieu d'en créer un autre. Seuls les champs mis en correspondance ci-dessus peuvent être choisis.",
  "schema.proseCommaDecimals":
    "Traiter la virgule comme séparateur décimal, de sorte que « 1 234,56 » devienne 1234.56.",
  "schema.proseNumberBase":
    "Interpréter les nombres entiers dans cette base (2–36) — 16 pour hexadécimal, 2 pour binaire. Vide signifie décimal.",
  "schema.proseListSeparator":
    "Découper les éléments de la liste sur cette chaîne plutôt que sur les virgules.",
  "schema.proseCreateLink":
    "Une URL secrète permettant à quiconque de soumettre un enregistrement dans ce tableau — sans compte, et sans accès au reste de l'application.",
  "schema.proseReadOnly":
    "Personne ne peut modifier les valeurs après leur création — les administrateurs non plus. Pour des données gérées par une machine ou écrites une seule fois.",
  "schema.proseHelperFieldA":
    "Conserve la valeur, masque le champ : hors du formulaire, hors de la liste des colonnes. Pour les rouages d'un calcul — un sous-total dont une formule a besoin, un code qu'un import transporte.",
  "schema.proseHelperFieldStrong": "Ce n'est pas un réglage de confidentialité",
  "schema.proseHelperFieldB":
    " : la valeur reste présente dans les exports et dans l'API. Pour la soustraire aux personnes, réglez plutôt le droit de lecture du champ.",
  "schema.proseIndexing":
    "Conserver un index sur ce champ pour que le filtrage et le tri restent rapides à mesure que le tableau grandit. Construit en arrière-plan ; vous pouvez continuer à travailler.",
  "schema.proseInlineEdit":
    "Modifier la valeur de ce champ directement dans le tableau en cliquant sur sa cellule (édition sur place de l'ancien système). Non proposé sur les champs en lecture seule ou calculés.",
  "schema.proseFieldEditor":
    "Quel contrôle les personnes utilisent pour remplir ce champ. L'éditeur d'un plugin ne change que cela — ce qui est stocké reste la valeur propre à ce type de champ, validée de la même façon et lisible par les exports, les formules et l'API, que le plugin soit installé ou non.",
  "schema.proseTranslatable":
    "Les enregistrements peuvent porter des traductions de ce champ dans les langues de contenu de l'application (M58) ; la valeur stockée reste dans la langue par défaut.",
  "schema.proseValuePattern":
    "Les valeurs doivent correspondre à cette expression régulière, vérifiée à la saisie puis de nouveau à l'enregistrement.",
  "schema.prosePortalVisibility":
    "Les utilisateurs externes du portail — les personnes sans siège dans cet espace — peuvent soumettre des enregistrements ici et voir ceux qu'ils ont soumis, rien de plus.",
  "schema.proseClosedPeriods":
    "Les enregistrements datés du jour de clôture ou avant sont arrêtés : pas de modification, pas de suppression, et rien de nouveau daté dans la période — les lignes des sous-tableaux sont arrêtées avec leur parent. Clôturer un mois, c'est avancer le jour ; rouvrir, c'est le reculer, et les deux atterrissent dans l'historique de configuration de l'application.",
  "schema.proseRecordLabel":
    "Les champs qui composent l'intitulé d'affichage de chaque enregistrement — partout où un enregistrement est nommé plutôt que montré en entier. Cliquez-les dans l'ordre où vous voulez qu'ils se lisent.",
  "schema.proseRecordColour":
    "Le champ dont la valeur teinte chaque enregistrement là où une vue en montre une — la bordure d'une tuile de dossier, par exemple. Soit un champ couleur, soit tout champ à options dont les options portent des couleurs (« bloqué » est rouge). Relu depuis le champ à chaque affichage, si bien que modifier le champ change la couleur immédiatement.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Type de données",
  "schema.rename": "Renommer",
  "schema.fieldName": "Nom du champ",
  "schema.required": "obligatoire",
  "schema.unique": "unique",
  "schema.readOnly": "lecture seule",
  "schema.helperField": "champ auxiliaire",
  "schema.indexed": "indexé",
  "schema.inlineEdit": "édition sur place",
  "schema.builtInEditor": "éditeur intégré",
  "schema.translatable": "traduisible",
  "schema.editableBy": "modifiable par",
  "schema.visibleTo": "visible par",
  "schema.viewableBy": "consultable par",
  "schema.save": "Enregistrer",
  "schema.cancel": "Annuler",
  "schema.delete": "Supprimer",
  "schema.addField": "Ajouter un champ",
  "schema.editFieldTitle": "Modifier les réglages et l'accès de ce champ",
  "schema.uniqueValues": "valeurs uniques",
  "schema.requiredConditionally": "obligatoire, sous condition",
  "schema.roleRestricted": "champ restreint par rôle",
  "schema.valuePatternPlaceholder": "motif (regex)",
  "schema.defaultPlaceholder": "valeur par défaut",
  "schema.prefillsNewRecords": "Pré-remplit les nouveaux enregistrements",
  "schema.strandedWarning":
    "⚠ Enregistrer ceci laisserait {count}{more} enregistrement(s) portant une valeur que ce champ n'accepterait plus — par exemple « {sample} ». Rien n'est supprimé : ils restent, signalés, et apparaissent dans la liste des problèmes du tableau.",
  "schema.subTypes": "Sous-types",
  "schema.noSubTypes":
    "Aucun — les enregistrements d'un sous-type vivent à l'intérieur d'un enregistrement parent.",
  "schema.addSubType": "Ajouter un sous-type",
  "schema.newSubTypeName": "Nom du nouveau sous-type",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "couleur",
  "schema.reset": "réinitialiser",
  "schema.pageSize": "taille de page",
  "schema.hideDisplayOnly": "Masquer (affichage seulement — pas un contrôle d'accès)",
  "schema.recordOpening": "Ouverture des enregistrements (éditeur en popup de l'ancien système)",
  "schema.opensAs": "s'ouvre en",
  "schema.popupMode": "mode popup",
  "schema.popupWidth": "largeur du popup",
  "schema.hideOnRecordView": "Masquer sur la vue de l'enregistrement (popup ou pleine page)",
  "schema.showAsTab":
    "afficher comme onglet sur l'enregistrement parent (au lieu d'une section empilée)",
  "schema.membersSeeOwn": "les membres ne voient que leurs propres enregistrements",
  "schema.membersEditOwn": "les membres ne modifient que leurs propres enregistrements",
  "schema.portalVisible": "visible dans le portail (utilisateurs externes)",
  "schema.closedPeriod": "Période clôturée",
  "schema.closedThrough": "clôturé jusqu'au",
  "schema.recordsPerParent": "Enregistrements par parent (contraintes d'objet de l'ancien système)",
  "schema.childCountHint":
    "« Au plus » refuse l'enregistrement qui le dépasserait ; « au moins » refuse la suppression qui passerait en dessous — un parent n'a pas d'enfants à sa création, un plancher ne peut donc être imposé qu'à la baisse.",
  "schema.recordLabel": "Intitulé de l'enregistrement",
  "schema.recordLabelHint":
    "Choisissez les champs (dans l'ordre) qui nomment chaque enregistrement partout — relations, recherche, fil d'Ariane. Non défini = automatique (premier champ texte ayant une valeur).",
  "schema.recordColour": "Couleur de l'enregistrement",
  "schema.noColourSources":
    "Ajoutez un champ couleur à ce tableau, ou définissez des couleurs sur les options d'un champ à options, pour utiliser ceci.",
  "schema.dataLicence": "Licence des données",
  "schema.overrideForTable": "Remplacer pour ce tableau",
  "schema.dataConnectors": "Connecteurs de données",
  "schema.connectorsHint":
    "Récupérer des lignes depuis une source externe vers ce tableau. Les colonnes source sont associées aux champs par leur nom. Un champ de correspondance transforme une nouvelle synchronisation de la même valeur en mise à jour plutôt qu'en nouvelle ligne ; une planification synchronise automatiquement au lieu d'à la demande seulement.",
  "schema.syncNow": "Synchroniser maintenant",
  "schema.addConnector": "Ajouter un connecteur",
  "schema.matchOn": "correspondance sur",
  "schema.syncSchedulePlaceholder": "cron (désactivé)",
  "schema.syncSchedule": "Planification de synchronisation",
  "schema.matchField": "Champ de correspondance",
  "schema.deliveryMatchField": "Champ de correspondance de la livraison",
  "schema.inboundWebhook": "Webhook entrant",
  "schema.webhookHint":
    "Une URL vers laquelle un système externe (n8n, Zapier, Stripe…) envoie du JSON en POST, créant ou mettant à jour un enregistrement ici — sans compte, sans formulaire.",
  "schema.incomingKeyPlaceholder": "clé JSON entrante (customer.email)",
  "schema.revoke": "révoquer",
  "schema.rotate": "renouveler",
  "schema.mintNewSecret": "Générer un nouveau secret — l'ancien lien cesse de fonctionner",
  "schema.publicCreateLink": "Lien public de création",
  "schema.createLink": "Créer un lien",
  "schema.portalUsersSee": "les utilisateurs du portail voient",
  "schema.acceptSubmissions": "accepter les soumissions",
  "schema.remove": "retirer",
  "schema.valuePlaceholder": "valeur",
  "schema.valueOrMePlaceholder": "valeur ou {{me.email}}",
  "schema.optionLabelsIn": "libellés des options en",
  "schema.saveLabels": "Enregistrer les libellés",
  "schema.changeKindTo": "changer le type en",
  "schema.commaDecimals": "décimales à virgule",
  "schema.radixPlaceholder": "base",
  "schema.numberBase": "Base numérique",
  "schema.separatorPlaceholder": "séparateur",
  "schema.listSeparator": "Séparateur de liste",
  "schema.previewConversion": "Prévisualiser la conversion",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Motif de la valeur",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "correspondance sur {name}",
  "schema.addRule": "＋ ajouter une règle",
  "schema.portalRulesA":
    "Les règles se combinent avec ET. Les valeurs peuvent référencer la personne connectée :",
  "schema.portalRulesB": "Le montage classique : un champ e-mail qui",
  "schema.portalRulesEquals": "égale",
  "schema.portalRulesC":
    "montre à chaque client les lignes qu'un créateur a classées sous son adresse.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "enregistrer",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Nouveau : {table}",
  "createLink.intro":
    "Remplissez le formulaire ci-dessous : votre envoi arrive directement dans l'espace de travail.",
  "createLink.thanks": "Merci : votre envoi a bien été enregistré.",
  "createLink.again": "Envoyer un autre",
  "createLink.loading": "Chargement…",
  "createLink.gone":
    "Ce formulaire n'est pas disponible. Le lien a peut-être été révoqué, ou l'adresse est incomplète.",
  "share.loading": "Chargement…",
  "share.poweredBy": "Propulsé par Simitless",
  "share.readOnly": "{table} · lecture seule",
  "share.noEntries": "Aucune entrée.",
  "share.viewGone":
    "Cette vue n'est pas disponible. La publication a peut-être été retirée, ou l'adresse est incomplète.",
  "share.pageGone":
    "Cette page n'est pas disponible. La publication a peut-être été retirée, ou l'adresse est incomplète.",
  "invite.loading": "Chargement de l'invitation…",
  "invite.join": "Rejoindre {workspace}",
  "invite.asRole": "Vous avez été invité en tant que {role}.",
  "invite.accept": "Accepter l'invitation",
  "invite.needsAccount": "Connectez-vous ou créez un compte ci-dessous pour l'accepter.",
  "invite.spentAccepted":
    "Cette invitation a déjà été utilisée. Connectez-vous : l'espace de travail devrait vous y attendre.",
  "invite.spentDeclined":
    "Cette invitation a été refusée. Demandez-en une nouvelle à la personne qui vous l'a envoyée.",
  "invite.spentExpired":
    "Cette invitation a expiré. Demandez-en une nouvelle à la personne qui vous l'a envoyée.",
  "invite.unknown":
    "Ce lien d'invitation n'est pas valide. Demandez-en un nouveau à la personne qui vous l'a envoyé.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Chargement…",
  "portal.pages": "Pages",
  "portal.allPages": "← Toutes les pages",
  "portal.checkInbox": "Consultez votre boîte de réception",
  "portal.checkInboxBody":
    "Si {email} peut être utilisée ici, nous y avons envoyé un lien. Suivez-le pour vous connecter.",
  "portal.backToLogin": "Retour à la connexion",
  "portal.signInOrCreate": "Connectez-vous, ou créez un compte pour commencer.",
  "portal.signInOnly": "Connectez-vous pour continuer.",
  "portal.createAccount": "Créer un compte",
  "portal.logIn": "Se connecter",
  "portal.logOut": "Se déconnecter",
  "portal.yourName": "Votre nom",
  "portal.email": "E-mail",
  "portal.password": "Mot de passe (8+ caractères)",
  "portal.emailMeALink": "M'envoyer un lien par e-mail",
  "portal.noPassword": "Pas de mot de passe ? Envoyez-moi plutôt un lien de connexion",
  "portal.usePassword": "Utiliser plutôt un mot de passe",
  "portal.submit": "Envoyer",
  "portal.save": "Enregistrer",
  "portal.cancel": "Annuler",
  "portal.edit": "Modifier",
  "portal.emptyOwn": "Vous n'avez encore rien ajouté.",
  "portal.emptyAll": "Rien ici pour l'instant.",
  "portal.verifyTitle": "Veuillez vérifier votre adresse e-mail.",
  "portal.verifyBody":
    "Nous avons envoyé un lien de vérification dans votre boîte de réception. Dès que vous l'aurez confirmé, vos enregistrements apparaîtront ici.",
  "portal.noTables": "Ce portail n'a pas encore de types de données.",
  "portal.unavailable":
    "Ce portail n'est pas disponible. Le lien a peut-être été retiré, ou l'adresse est incomplète.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Chargement…",
  "openApp.poweredBy": "Propulsé par Simitless",
  "openApp.openApp": "Ouvrir l'application →",
  "openApp.protected": "Cette application est protégée",
  "openApp.passphrase": "Phrase secrète",
  "openApp.open": "Ouvrir",
  "openApp.introduceYourself":
    "L'éditeur de cette application demande aux visiteurs de se présenter.",
  "openApp.captureName": "Nom",
  "openApp.captureEmail": "E-mail",
  "openApp.capturePhone": "Téléphone",
  "openApp.continue": "Continuer",
  "openApp.requestJoin": "Demander à rejoindre cet espace de travail",
  "openApp.joinSent": "Demande envoyée : une personne administratrice l'examinera.",
  "openApp.signInToRequest": "Connectez-vous pour demander l'accès",
  "openApp.contentLanguage": "Langue du contenu",
  "openApp.langDefault": "par défaut",
  "openApp.submitEntry": "+ Envoyer une entrée",
  "openApp.entryRecorded": "Merci : votre entrée a bien été enregistrée.",
  "openApp.noRecords": "Pas encore d'enregistrements.",
  "openApp.footer": "Vue publique en lecture seule · propulsé par Simitless ·",
  "openApp.termsLink": "Conditions et licence des données",
  "legal.publicOnly": "Cette page n'existe que pour les applications publiques.",
  "legal.title": "Conditions d'utilisation et licence des données",
  "legal.composedA": "Composé automatiquement à partir de ce que déclare",
  "legal.composedB": ".",
  "legal.theApp": "L'application",
  "legal.noDescription": "(aucune description définie pour l'instant)",
  "legal.operator": "Exploitant",
  "legal.aWorkspace": "Un espace de travail Simitless",
  "legal.administeredBy": ", administré par {name}",
  "legal.contactOperator": ". Contactez l'exploitant via l'application elle-même.",
  "legal.access": "Accès",
  "legal.publiclyReadable": "Cette application est publiquement consultable.",
  "legal.visitorsMaySubmit":
    "Les visiteurs peuvent aussi soumettre de nouveaux enregistrements ; les envois passent par la structure de données de l'exploitant et peuvent être modérés ou supprimés.",
  "legal.membersOnlyWrite":
    "Seuls les membres de l'espace de travail peuvent ajouter ou modifier des enregistrements.",
  "legal.dataLicence": "Licence des données",
  "legal.providedUnder": "Les données publiées ici sont fournies sous",
  "legal.attribution": "L'attribution est obligatoire.",
  "legal.noCommercial": "L'usage commercial n'est pas autorisé.",
  "legal.noModified": "La redistribution modifiée n'est pas autorisée.",
  "legal.shareAlike": "Les données dérivées doivent conserver la même licence.",
  "legal.noLicence":
    "Aucune licence de données explicite n'est définie : tous droits réservés à l'exploitant, sauf mention contraire.",
  "legal.operatorTerms": "Conditions de l'exploitant",
  "legal.additionalTerms": "L'exploitant publie des conditions supplémentaires :",
  "legal.platform": "Plateforme",
  "legal.hosted":
    "Hébergé sur Simitless. La plateforme stocke les données pour le compte de l'exploitant et ne revendique aucun droit dessus.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menu",
  "shell.closeMenu": "Fermer le menu",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (dans {field})",
  "presence.reading": "{name} (lecture)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Vue par défaut",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Vos données",
  "portal.download": "Télécharger une copie",
  "portal.eraseMe": "Supprimer mon accès",
  "portal.eraseConfirm":
    "Supprimer votre accès à cette application ? Les enregistrements que vous avez soumis restent chez le propriétaire de l'application, sans lien avec votre compte.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Personnes dans {org}",
  "portal.orgAdmin": "administrateur",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle":
    "Saisissez le code à six chiffres de votre application d'authentification.",
  "auth.twoFactorCode": "Code à six chiffres",
  "auth.twoFactorVerify": "Vérifier",
  "auth.twoFactorHint": "Téléphone perdu ? Saisissez plutôt l'un de vos codes de secours.",
  "auth.twoFactorBad": "Ce code n'a pas été accepté.",
  "account.twoFactor": "Authentification à deux facteurs",
  "account.twoFactorBody":
    "Demander un code de votre application d'authentification en plus du mot de passe à la connexion.",
  "account.twoFactorEnabled": "L'authentification à deux facteurs est activée.",
  "account.twoFactorTurnOn": "Activer les deux facteurs",
  "account.twoFactorTurnOff": "Désactiver les deux facteurs",
  "account.twoFactorScan":
    "Scannez ceci dans votre application d'authentification, ou collez-y l'adresse, puis confirmez avec le code affiché.",
  "account.twoFactorCode": "Code à six chiffres",
  "account.twoFactorConfirm": "Confirmer le code",
  "account.twoFactorCodesTitle": "Codes de secours",
  "account.twoFactorCodesBody":
    "Conservez-les en lieu sûr. Chacun vous connecte une fois si vous perdez votre téléphone, et ils ne sont affichés que maintenant.",
  "account.twoFactorOn": "L'authentification à deux facteurs est maintenant activée.",
  "account.twoFactorOff": "L'authentification à deux facteurs est maintenant désactivée.",
  "account.twoFactorFailed": "Ce mot de passe n'a pas été accepté.",
  "account.twoFactorBadCode": "Ce code n'a pas été accepté.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Clés d'accès",
  "account.passkeysBody":
    "Connectez-vous avec votre empreinte, votre visage ou une clé de sécurité. Une clé d'accès ne peut pas être hameçonnée : le navigateur vérifie le site avant de l'utiliser.",
  "account.passkeyName": "Nommer cette clé d'accès",
  "account.passkeyAdd": "Ajouter une clé d'accès",
  "account.passkeyAdded": "Clé d'accès ajoutée.",
  "account.passkeyFailed": "Cette clé d'accès n'a pas pu être ajoutée.",
  "account.passkeyRemove": "Retirer",
  "account.passkeyNone": "Aucune clé d'accès pour le moment.",
  "account.passkeySynced": "synchronisée",
  "account.passkeyThisDevice": "cet appareil uniquement",
  "account.passkeyUnnamed": "Clé d'accès sans nom",
  "account.passkeyOnlyOne":
    "C'est votre seule clé d'accès. Ajoutez-en une seconde sur un autre appareil : une clé qui ne vit que sur un appareil disparaît avec lui.",
  "auth.passkeySignIn": "Se connecter avec une clé d'accès",
  "auth.passkeyFailed": "Cette clé d'accès ne vous a pas connecté.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Confirmez que c'est bien vous",
  "stepUp.body":
    "Cette action livre beaucoup de données d'un coup, nous vous le redemandons donc. Votre réponse vaut {minutes} minutes.",
  "stepUp.confirm": "Confirmer",
  "stepUp.cancel": "Annuler",
  "stepUp.failed": "Cela n'a pas été accepté.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Appareils",
  "account.devicesBody":
    "Navigateurs depuis lesquels ce compte s'est connecté. Un nouveau déclenche un e-mail, pour que vous sachiez si quelqu'un d'autre utilise votre mot de passe. En oublier un signifie que la prochaine connexion depuis celui-ci sera traitée comme nouvelle.",
  "account.deviceForget": "Oublier",
  "account.deviceNone": "Aucun appareil enregistré pour le moment.",
  "account.deviceUnknownNetwork": "réseau inconnu",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Vérifier avec votre fournisseur d'identité",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Votre modification n'a pas été enregistrée : le serveur est injoignable. Vérifiez votre connexion et réessayez.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Pas encore envoyé : vous semblez hors ligne. L'envoi se fera au retour de la connexion ; gardez cet onglet ouvert.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Sélectionner cet enregistrement",
  "data.selectAllRows": "Sélectionner tous les enregistrements de cette page",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Nom de la table",
  "schema.fieldKindLabel": "Type de champ",
  "schema.connectorKindLabel": "Type de connecteur",
  "schema.mapToFieldLabel": "Champ auquel cette clé correspond",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Nom de l'espace de travail",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Rôle de ce membre",
  "members.roleForInviteLabel": "Rôle de la personne que vous invitez",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Conservé sur cet appareil",
  "capture.notRecordsYet":
    "Saisi sans connexion. Ce ne sont pas des enregistrements tant que le serveur ne les a pas acceptés.",
  "capture.waiting": "{count} en attente d'envoi.",
  "capture.refused": "{count} n'ont pas été acceptés",
  "capture.retry": "Réessayer",
  "capture.discard": "Supprimer",
  "capture.taken": "Conservé sur cet appareil — l'envoi se fera au retour de la connexion.",
  "capture.unavailable":
    "Ce navigateur ne peut rien conserver hors ligne : l'enregistrement nécessite une connexion.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Où vous êtes",
  "app.tablesNav": "Types de données de cette application",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Actions",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Ceci change l'adresse où arrivent vos connexions et vos réinitialisations de mot de passe, alors nous vous le redemandons d'abord. Votre réponse reste valable {minutes} minutes.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Cette page est introuvable",
  "notFound.body":
    "L'adresse est peut-être mal saisie, la page a peut-être été renommée ou supprimée, ou vous n'y avez peut-être pas accès.",
  "notFound.home": "Aller à mes espaces de travail",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Modifier l'application",
  "build.done": "Terminer la modification",
  "build.banner":
    "Vous modifiez cette application. Les personnes qui l'utilisent ne voient pas ces commandes.",
  "app.nothingYet": "Rien n'a encore été configuré ici.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Description — affichée sous le nom du champ",
  "schema.fieldUnit": "Unité (kg, €, h)",
  "schema.fieldHelp": "Aide — indications plus détaillées, affichées sous la saisie",
  "schema.fieldDefault": "Valeur par défaut des nouveaux enregistrements",
  "schema.moveEarlier": "Plus tôt",
  "schema.moveLater": "Plus tard",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Les modifications sont enregistrées au fur et à mesure.",
  "autosave.pending": "Enregistrement dans un instant…",
  "autosave.saving": "Enregistrement…",
  "autosave.saved": "Toutes les modifications sont enregistrées.",
  "autosave.failed": "Pas encore enregistré.",
  "autosave.done": "Terminé",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Affichage",
  "data.moreActions": "Autres actions pour cet enregistrement",
  "data.confirmDeleteRecord": "Supprimer cet enregistrement ?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Largeur dans le formulaire",
  "schema.widthHalf": "La moitié de la ligne",
  "schema.widthFull": "Toute la ligne",
  "schema.widthThird": "Un tiers de la ligne",
  "schema.fieldSection": "Commencer ici une nouvelle section, intitulée",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Commencer ici un nouvel onglet, intitulé",
  "schema.hideLabel": "Masquer le nom dans le formulaire",
  "form.tabHasError": "Un élément de cet onglet demande votre attention",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Une valeur fixe",
  "schema.defaultNone": "Aucune valeur par défaut",
  "schema.defaultToday": "Le jour où l'enregistrement est créé",
  "schema.defaultYesterday": "La veille",
  "schema.defaultTomorrow": "Le lendemain",
  "schema.defaultNow": "Le moment où l'enregistrement est créé",
  "schema.defaultCurrentUser": "La personne qui crée l'enregistrement",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Une demi-heure, à partir de la création de l'enregistrement",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Fuseau horaire",
  "wsSettings.zoneUnset": "Non défini (lu comme UTC)",
  "wsSettings.defaultZoneHint":
    "Le calendrier que désigne « aujourd'hui » quand personne n'est devant un écran : un flux de travail, un webhook, une règle enregistrée. Chacun continue de voir les dates et les heures dans son propre fuseau.",
  "wsSettings.useMyZone": "Utiliser le mien ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Domaines personnalisés",
  "domains.intro":
    "Ouvrez ceci depuis une adresse à vous. Ajoutez un domaine, prouvez qu'il vous appartient (un enregistrement DNS TXT ou un fichier sur le site), puis faites-le pointer vers cette plateforme.",
  "domains.failed": "La vérification a échoué",
  "domains.wholeWorkspace": "Tout l'espace de travail",
  "domains.appGone": "une application qui n'existe plus",
  "domains.opens": "Ouvre",
  "domains.verified": "vérifié",
  "domains.failing": "le contrôle échoue",
  "domains.failingUntil": "le contrôle échoue, expire dans {days} jours",
  "domains.expired": "expiré",
  "domains.pending": "en attente",
  "domains.recheck": "Revérifier",
  "domains.verify": "Vérifier",
  "domains.remove": "Retirer",
  "domains.dnsRecord": "Enregistrement DNS TXT",
  "domains.orHttp": "ou servez cette valeur en texte brut à l'adresse",
  "domains.lastCheck": "Dernier contrôle : {error}",
  "domains.name": "Nom de domaine",
  "domains.add": "Ajouter un domaine",

  // The zone a schedule is read in (#390)
  "schedule.zone": "S'exécute à l'heure de {zone}",
  "schedule.zoneUnset":
    "S'exécute à l'heure UTC : aucun fuseau horaire n'est défini pour cet espace de travail",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Laissez cet enregistrement en place. Le domaine est revérifié chaque jour, et c'est la preuve qui continue de fonctionner une fois qu'il pointe ici.",
  "domains.httpUntil": "Le fichier ne fonctionne que jusqu'à ce que le domaine pointe ici.",
  "domains.pointHere": "Faites-le pointer ici :",
  "domains.pointApex":
    "Pour un domaine sans sous-domaine (example.com), où un CNAME n'est pas permis, utilisez un enregistrement ALIAS ou ANAME vers {target}, ou un enregistrement A vers son adresse.",
  "domains.verifiedKeep": "Conservez l'enregistrement TXT, vérifié chaque jour :",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "en ligne",
  "domains.notReaching": "ne pointe pas encore ici",
  "domains.reachHint":
    "Ce nom est bien le vôtre, mais ce site n’y répond pas encore. Ajoutez l’enregistrement ci-dessous, puis vérifiez à nouveau. Un nouvel enregistrement peut mettre un moment à être visible partout.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Votre compte se gère sur {platform}",
  "confined.body":
    "{domain} est l’adresse d’un seul espace de travail. Se connecter ici ouvre cet espace et rien d’autre. Votre mot de passe, la vérification en deux étapes, les notifications et vos autres espaces se trouvent sur {platform}.",
  "confined.open": "Ouvrir mon compte sur {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Se connecter via {platform}",
  "handover.doorHint":
    "Pour une clé d’accès ou la connexion de votre organisation, ou si vous y êtes déjà connecté.",
  "handover.failed": "Cette connexion n’a pas pu aboutir. Veuillez réessayer.",
  "handover.signInFor": "Connectez-vous pour continuer vers {domain}",
  "handover.askTitle": "Se connecter à {domain} ?",
  "handover.askBody":
    "{domain} est géré par l’un de nos clients. Si vous continuez, il vous connaîtra sous {email}.",
  "handover.continue": "Continuer en tant que {email}",
  "handover.cancel": "Ne pas s’y connecter",
  "handover.working": "Connexion à {domain} en cours…",
  "handover.unknownDomain":
    "{domain} n’est pas un site que nous hébergeons : il n’y a rien à quoi se connecter.",
  "handover.incomplete":
    "Ce lien est incomplet. Retournez sur le site d’où vous venez et choisissez à nouveau de vous connecter.",
  "handover.error": "Nous n’avons pas pu vous connecter à {domain}. Retournez-y et réessayez.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Vous vous connectez, ou créez un compte, sur {platform} et revenez directement ici.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "Le nouveau mot de passe se définit sur {platform}, pas ici.",
  "auth.resetElsewhereLink": "Continuer sur {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Avant cela, nous devons vérifier que c’est toujours vous. Cela se fait sur {platform}, et vous revenez directement ici.",
  "stepUp.elsewhereContinue": "Continuer sur {platform}",
  "handover.proofTitle": "Confirmez que c’est bien vous, pour {domain}",
  "handover.proofBody":
    "{domain} nous a demandé de vérifier que c’est toujours vous avant de remettre quelque chose. Une fois confirmé, vous y retournez directement.",
  "handover.proofButton": "Confirmer que c’est vous",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Pas d’accès à {app}",
  "portal.noAccessBody":
    "Vous êtes connecté en tant que {email}. Ce compte n’a pas reçu d’accès ici.",
  "portal.noAccessHint":
    "Si l’accès vous a été donné sous une autre adresse, déconnectez-vous et connectez-vous avec celle-ci.",
  "portal.useAnotherAccount": "Se déconnecter et utiliser un autre compte",

  // B138 — a portal that could not be read
  "portal.loadFailed": "Cette page n’a pas pu être chargée. Vérifiez votre connexion et réessayez.",
  "portal.retry": "Réessayer",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "via {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Cette invitation est pour {email}. Connectez-vous avec cette adresse pour entrer.",
  "portal.noAccessUnconfirmed":
    "Cette adresse n’a pas encore été confirmée. Si vous avez été invité ici, confirmez-la d’abord : se connecter avec un lien reçu par e-mail à cette adresse suffit.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Inviter des personnes",
  "portalInvite.noPortal":
    "Pour inviter des personnes, affichez d’abord une table dans le portail : dans les réglages de la table, cochez « visible dans le portail ».",
  "portalInvite.addressesLabel": "Adresses e-mail à inviter",
  "portalInvite.addressesPlaceholder":
    "Adresses e-mail — une par ligne ou séparées par des virgules, {max} au plus à la fois",
  "portalInvite.orgLabel": "Organisation des personnes invitées",
  "portalInvite.noOrg": "aucune organisation",
  "portalInvite.roleLabel": "Rôle dans l’organisation",
  "portalInvite.roleAdmin": "administrateur de l’organisation",
  "portalInvite.resultMailed":
    "Invités : {count}. L’adresse du portail est envoyée par e-mail à chacun.",
  "portalInvite.resultNotMailed": "Invités : {count}. Aucun e-mail n’a été envoyé.",
  "portalInvite.resultAlready": "Déjà invités : {list}.",
  "portalInvite.resultHasAccess": "Ont déjà accès : {list}.",
  "portalInvite.resultInvalid": "Pas une adresse e-mail : {list}.",
  "portalInvite.addressMail": "Les personnes invitées se connectent à l’adresse :",
  "portalInvite.addressNoMail":
    "Ce serveur n’envoie pas d’e-mails. Dites aux personnes invitées de se connecter, avec l’adresse que vous avez invitée, à l’adresse :",
  "portalInvite.copied": "Copié ✓",
  "portalInvite.pendingTitle": "Invités, pas encore connectés ({count})",
  "portalInvite.emailedOn": "e-mail envoyé le {date}",
  "portalInvite.notEmailed": "aucun e-mail envoyé",
  "portalInvite.send": "Envoyer l’e-mail",
  "portalInvite.sendAgain": "Renvoyer",
  "portalInvite.revokeConfirm": "Retirer l’invitation de {email} ?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Dernière mise à jour le {date}",
  "stamp.title": "Déployée le {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "automatisation « {name} »",
  "history.byDeletedAutomation": "une automatisation supprimée",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "connecteur « {name} »",
  "history.byDeletedConnector": "un connecteur supprimé",
  "history.byWebhook": "webhook entrant",
  "history.byForm": "lien public de création",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Vous essayez Simitless sans compte. Tout ce que vous créez ici est conservé dès que vous en créez un.",
  "guest.keep": "Conserver mon travail",
  "guest.signOutConfirm":
    "Vous n'avez pas encore créé de compte. Si vous vous déconnectez, vous ne pourrez plus revenir à cet espace de travail. Se déconnecter quand même ?",

  // B168: a record's timeline
  "timeline.title": "Chronologie",
  "timeline.all": "Tout",
  "timeline.changes": "Modifications",
  "timeline.comments": "Commentaires",
  "timeline.emails": "E-mails",
  "timeline.related": "Fiches liées",
  "timeline.created": "Fiche créée",
  "timeline.changed": "Fiche modifiée",
  "timeline.restored": "Version antérieure restaurée",
  "timeline.emptied": "vidé",
  "timeline.emailTo": "E-mail à {address}",
  "timeline.emailHidden":
    "Un e-mail au sujet de cette fiche. Son texte n'est pas affiché, car il peut citer un champ qui vous est masqué.",
  "timeline.emailFailed": "Non envoyé",
  "timeline.emailLogged": "Non envoyé : aucun serveur de messagerie n'est configuré",
  "timeline.earlier": "Afficher plus ancien",
  "timeline.empty": "Rien pour le moment.",
  "schema.timelineDate": "Date dans la chronologie des autres fiches",
  "schema.timelineAdded": "date d'ajout de la fiche",
  "schema.timelineNever": "ne pas les y afficher",
  "schema.timelineHint":
    "Une fiche de cette table apparaît dans la chronologie de chaque fiche à laquelle elle est liée ou rattachée.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Garder les deux côtés à jour",
  "twoWay.intro":
    "Les changements faits ici sont écrits dans le service, et ceux faits là-bas sont repris ici. Une fiche supprimée d'un côté reste de l'autre.",
  "twoWay.field": "Champ",
  "twoWay.column": "Colonne dans le service",
  "twoWay.direction": "Dans quel sens",
  "twoWay.off": "Non synchronisé",
  "twoWay.both": "Dans les deux sens",
  "twoWay.in": "Seulement repris ici",
  "twoWay.out": "Seulement envoyé",
  "twoWay.match": "Deux fiches sont la même quand ceci est identique",
  "twoWay.prefer": "Quand les deux côtés ont changé le même champ",
  "twoWay.preferThere": "Garder la valeur du service",
  "twoWay.preferHere": "Garder la valeur d'ici",
  "twoWay.save": "Enregistrer",
  "twoWay.preview": "Voir ce que ferait une synchronisation",
  "twoWay.stop": "Seulement reprendre les fiches",
  "twoWay.wouldDo": "Rien n'a encore été écrit. Une synchronisation ferait ceci :",
  "twoWay.nothing": "Les deux côtés sont déjà d'accord",
  "twoWay.inserted": "Ajoutées ici : {count}",
  "twoWay.updated": "Modifiées ici : {count}",
  "twoWay.sentNew": "Ajoutées au service : {count}",
  "twoWay.sentChanged": "Modifiées dans le service : {count}",
  "twoWay.conflicts": "Champs changés des deux côtés : {count}",
  "twoWay.gone": "Supprimées d'un côté, gardées de l'autre : {count}",
  "twoWay.unclear": "Laissées de côté, car ce qui les identifie est vide ou partagé : {count}",
  "twoWay.waiting": "Laissées pour la prochaine synchronisation : {count}",
  "twoWay.failed": "Refusées : {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Détails",
  "recordPage.numbers": "Chiffres clés",
  "recordPage.timeline": "Chronologie",
  "recordPage.comments": "Commentaires",
  "recordPage.history": "Historique",
  "recordPage.links": "Référencé par",
  "recordPage.none": "Rien pour l’instant.",
  "recordPage.add": "En ajouter un",
  "recordPage.all": "Tout afficher ({count})",
  "recordPage.fewer": "En afficher moins",
  "recordPage.arrange": "Disposer cette page",
  "recordPage.columns": "Colonnes",
  "recordPage.column": "Colonne {number}",
  "recordPage.top": "En haut, sur toute la largeur",
  "recordPage.narrow": "Étroite",
  "recordPage.wide": "Large",
  "recordPage.addBlock": "Ajouter un bloc…",
  "recordPage.blockTitle": "Titre du bloc",
  "recordPage.place": "Emplacement de {name}",
  "recordPage.up": "Monter {name}",
  "recordPage.down": "Descendre {name}",
  "recordPage.remove": "Retirer {name}",
  "recordPage.folded": "Replié au départ",
  "recordPage.chooseFields": "Champs",
  "recordPage.restHint":
    "Ne cochez rien pour afficher tous les champs qu’aucun autre bloc n’affiche.",
  "recordPage.firstHint": "Ne cochez rien pour afficher les quatre premiers.",
  "recordPage.order": "Ordre de {name}",
  "recordPage.newest": "Ordre habituel",
  "recordPage.save": "Enregistrer la page",
  "recordPage.cancel": "Annuler",
  "recordPage.standard": "Revenir à la page standard",
  "data.compact": "Lignes compactes",

  // B179 — issued records
  "issue.button": "Émettre",
  "issue.confirm": "L’émettre",
  "issue.draft": "Brouillon. Il reçoit son numéro à l’émission.",
  "issue.warning":
    "Il reçoit le numéro suivant et ne peut plus être modifié ni supprimé. Une erreur se corrige ensuite par un autre document, comme un avoir.",
  "issue.done": "Émis sous le numéro {number}. Son contenu ne peut plus changer.",
  "issue.rule": "Documents émis",
  "issue.ruleHelp": "Aide sur les documents émis",
  "issue.ruleProse":
    "Pour les factures, les avoirs et tout ce qui est numéroté puis figé. Un document émis reçoit le numéro suivant, sans trou. Ensuite, seuls les champs cochés ici peuvent changer, et il ne peut pas être supprimé. Ses formules gardent leur valeur.",
  "issue.numberIn": "Numéro dans",
  "issue.never": "pas d’émission",
  "issue.dateIn": "date dans",
  "issue.prefix": "commence par",
  "issue.digits": "chiffres",
  "issue.first": "premier numéro",
  "issue.open": "Peuvent encore changer ensuite",
  "recordPage.copies": "Repris dans un nouveau",

  "issue.unnumbered": "Brouillon",
  // B180 — themes
  "theme.title": "Thème",
  "theme.hint": "L'apparence de cette application, partout où on la voit.",
  "theme.choose": "Choisir un thème",
  "theme.close": "Fermer",
  "theme.build": "L'adapter à vos goûts",
  "theme.buildClose": "Masquer les réglages",
  "theme.remove": "Sans thème",
  "theme.onlyYou": "Vous seul voyez ceci tant que ce n'est pas enregistré.",
  "theme.save": "Enregistrer le thème",
  "theme.cancel": "Annuler",
  "theme.inLight": "En mode clair",
  "theme.inDark": "En mode sombre",
  "theme.colours": "Couleurs",
  "theme.main": "Couleur principale",
  "theme.accent": "Deuxième couleur",
  "theme.page": "Fond de la page",
  "theme.panel": "Panneaux",
  "theme.text": "Texte",
  "theme.readable":
    "Les textes et les liens sont assombris là où ils seraient illisibles. Le mode sombre est calculé à partir de ces couleurs.",
  "theme.lightened": "Un fond doit être clair : celui-ci a été éclairci.",
  "theme.borders": "Bordures",
  "theme.border": "Traits",
  "theme.border.none": "Aucun",
  "theme.border.light": "Légers",
  "theme.border.strong": "Marqués",
  "theme.borderWidth": "Épaisseur",
  "theme.borderWidth.thin": "Fine",
  "theme.borderWidth.thick": "Épaisse",
  "theme.ownBorderColor": "Une couleur à elles",
  "theme.borderColor": "Couleur des bordures",
  "theme.shapes": "Formes",
  "theme.corners": "Coins",
  "theme.corners.square": "Droits",
  "theme.corners.slight": "Peu arrondis",
  "theme.corners.normal": "Normaux",
  "theme.corners.round": "Très arrondis",
  "theme.depth": "Relief",
  "theme.depth.flat": "Aucun",
  "theme.depth.soft": "Ombres légères",
  "theme.depth.deep": "Ombres marquées",
  "theme.spacing": "Espacement",
  "theme.spacing.compact": "Serré",
  "theme.spacing.normal": "Normal",
  "theme.spacing.roomy": "Aéré",
  "theme.letters": "Lettres",
  "theme.fontText": "Police du texte",
  "theme.fontTitle": "Police des titres",
  "theme.font.system": "Celle du lecteur",
  "theme.font.serif": "Avec empattements",
  "theme.font.mono": "Machine à écrire",
  "theme.size": "Taille",
  "theme.size.small": "Petite",
  "theme.size.normal": "Normale",
  "theme.size.large": "Grande",
  "theme.sampleTitle": "Clients",
  "theme.sampleText": "Visite mardi",
  "theme.sampleNote": "Modifié aujourd'hui",
  "theme.sampleButton": "Ajouter",
  "theme.sampleTag": "Nouveau",
};
