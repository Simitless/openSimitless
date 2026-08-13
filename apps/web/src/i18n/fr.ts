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
};
