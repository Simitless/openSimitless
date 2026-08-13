import type { TranslationKey } from "./en";

/** Spanish UI strings. */
export const es: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Cerrar sesión",
  "shell.loading": "Cargando…",
  "shell.notifications": "Notificaciones",
  "shell.markAllRead": "Marcar todo como leído",
  "shell.noNotifications": "Sin notificaciones.",

  "auth.signInTitle": "Inicia sesión en tu cuenta",
  "auth.signUpTitle": "Crea tu cuenta",
  "auth.forgotTitle": "Restablecer tu contraseña",
  "auth.name": "Nombre",
  "auth.email": "Correo electrónico",
  "auth.password": "Contraseña (mín. 8 caracteres)",
  "auth.signIn": "Iniciar sesión",
  "auth.signUp": "Crear cuenta",
  "auth.sendResetLink": "Enviar enlace de restablecimiento",
  "auth.resetSent": "Si esa dirección tiene una cuenta, el enlace está en camino.",
  "auth.toSignUp": "¿Aún no tienes cuenta? Crea una",
  "auth.toSignIn": "¿Ya tienes cuenta? Inicia sesión",
  "auth.forgotLink": "¿Olvidaste tu contraseña?",
  "auth.newPasswordTitle": "Elige una nueva contraseña",
  "auth.newPassword": "Nueva contraseña (mín. 8 caracteres)",
  "auth.setNewPassword": "Guardar nueva contraseña",
  "auth.resetDone": "Tu contraseña se ha actualizado. Ya puedes iniciar sesión.",
  "auth.goToSignIn": "Ir a iniciar sesión",
  "auth.invalidResetLink": "Este enlace no es válido o está incompleto.",

  "workspaces.title": "Tus espacios de trabajo",
  "workspaces.newPlaceholder": "Nombre del nuevo espacio",
  "workspaces.create": "Crear",
  "workspaces.welcomeTitle": "¡Bienvenido a Simitless!",
  "workspaces.welcomeBody":
    "Un espacio de trabajo reúne tus aplicaciones, sus datos y las personas con quienes los compartes. Crea tu primer espacio para empezar — podrás renombrarlo cuando quieras.",

  "workspace.apps": "aplicaciones",
  "workspace.settings": "Ajustes",
  "workspace.noApps": "Aún no hay aplicaciones — crea una abajo.",
  "workspace.searchApps": "Buscar aplicaciones…",
  "workspace.allLabels": "Todas",
  "workspace.noAppsMatch": "Ninguna aplicación coincide.",
  "workspace.newAppPlaceholder": "Nombre de la nueva aplicación",
  "workspace.create": "Crear",

  "members.title": "Miembros",
  "members.you": "(tú)",
  "members.online": "en línea",
  "members.offline": "desconectado",
  "members.leave": "Salir",
  "members.remove": "Quitar",
  "members.leaveConfirm": "¿Salir de este espacio de trabajo?",
  "members.removeConfirm": "¿Quitar a {name} del espacio de trabajo?",
  "members.pending": "Invitaciones pendientes",
  "members.revoke": "Revocar",
  "members.invite": "Invitar",
  "members.role.viewer": "lector",
  "members.role.member": "miembro",
  "members.role.admin": "admin",
  "members.role.owner": "propietario",

  "wsSettings.title": "Ajustes del espacio de trabajo",
  "wsSettings.general": "General",
  "wsSettings.rename": "Renombrar",
  "wsSettings.saved": "Guardado.",
  "wsSettings.profile": "Perfil",
  "wsSettings.postalAddress": "Dirección postal principal",
  "wsSettings.website": "Dirección del sitio web",
  "wsSettings.supportContact": "Contacto de soporte",
  "wsSettings.defaultLanguage": "Idioma predeterminado",
  "wsSettings.saveProfile": "Guardar perfil",
  "wsSettings.yourRole": "Tu rol:",
  "wsSettings.danger": "Zona de peligro",
  "wsSettings.dangerBody":
    "Eliminar un espacio de trabajo borra definitivamente todas sus aplicaciones, registros e historiales.",
  "wsSettings.delete": "Eliminar este espacio de trabajo",
  "wsSettings.deleteConfirm": "¿Eliminar «{name}» y TODOS sus datos? Esta acción es irreversible.",
  "wsSettings.notFound": "Espacio de trabajo no encontrado.",

  "account.title": "Ajustes de la cuenta",
  "account.profile": "Perfil",
  "account.saveName": "Guardar nombre",
  "account.nameSaved": "Nombre actualizado.",
  "account.email": "Correo electrónico",
  "account.verified": "verificado",
  "account.notVerified": "sin verificar",
  "account.resendVerification": "Reenviar correo de verificación",
  "account.verificationSent": "Correo de verificación enviado.",
  "account.changePassword": "Cambiar contraseña",
  "account.currentPassword": "Contraseña actual",
  "account.passwordChanged": "Contraseña cambiada. Las demás sesiones se han cerrado.",

  "breadcrumbs.appMenu": "Menú de la aplicación",
  "app.dashboards": "Paneles",
  "app.workflows": "Automatizaciones",
  "app.newTablePlaceholder": "Nombre del nuevo tipo de datos",
  "app.addTable": "Añadir tipo de datos",
  "app.noTables": "Aún no hay tipos de datos — añade uno para definir tus datos.",
  "app.schema": "Esquema",
  "app.import": "Importar",
  "app.export": "Exportar CSV",

  // M60 P1: notebook pages
  "app.pages": "Páginas",
  "app.newPage": "Nueva página",
  "app.noPages": "Aún no hay páginas.",
  "page.title": "Título",
  "page.untitled": "Sin título",
  "page.body": "Contenido",
  "page.addSubpage": "+ Añadir subpágina",
  "page.subpages": "Subpáginas",
  "page.delete": "Eliminar página",
  "page.deleteConfirm": "¿Eliminar esta página y sus subpáginas?",
  "page.back": "Volver a la app",

  "entry.edit": "Editar",
  "entry.cancelEdit": "Cancelar edición",
  "entry.delete": "Eliminar",
  "entry.save": "Guardar",
  "entry.cancel": "Cancelar",
  "entry.history": "Historial",
  "entry.noHistory": "Sin cambios registrados.",
  "entry.restore": "Restaurar esta versión",
  "entry.referencedBy": "Referenciado por",
  "entry.noFields": "Sin campos.",
  "entry.notFound": "Registro no encontrado.",
  "entry.lockWarning":
    "Otra persona está editando este registro ahora mismo — guardar podría sobrescribir sus cambios.",
  "entry.duplicate": "Duplicar",
  "entry.close": "Cerrar",
  "entry.fullScreen": "Pantalla completa",

  "tour.title": "Visita rápida",
  "tour.step1": "Las tablas y los campos viven en el panel Esquema — diseña ahí tus datos.",
  "tour.step2": "Los registros aparecen en el centro: añade, busca, filtra y cambia de vista.",
  "tour.step3": "Los paneles grafican tus datos; las automatizaciones los ponen a trabajar.",
  "tour.step4":
    "Invita a tu equipo desde la página del espacio — los roles controlan sus permisos.",
  "tour.done": "Entendido",

  "theme.toggle": "Tema",
  "theme.light": "Claro",
  "theme.dark": "Oscuro",
  "theme.system": "Sistema",
  "lang.label": "Idioma",
  "lang.suggest": "¿Continuar en {language}?",
  "lang.switch": "Cambiar",
  "lang.keep": "No, gracias",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Pruébalo sin cuenta",
  "auth.acceptTermsPrefix": "Acepto los",
  "auth.termsOfService": "Términos del servicio",
  "auth.andThe": "y la",
  "auth.privacyPolicy": "Política de privacidad",
  "account.claimTitle": "Reclama tu cuenta",
  "account.claimBody":
    "Estás usando una cuenta de invitado. Añade un correo y una contraseña para conservar tus datos e iniciar sesión desde cualquier lugar.",
  "account.claim": "Crear mi cuenta",

  // AI assistant (M35)
  "ai.buildTitle": "Construir con IA",
  "ai.promptPlaceholder": "Describe la aplicación que necesitas — tablas, campos, relaciones…",
  "ai.generate": "Generar",
  "ai.generating": "Pensando…",
  "ai.previewTitle": "Aplicación propuesta",
  "ai.previewHint": "aún no se crea nada — revisa primero el esquema",
  "ai.create": "Crear esta aplicación",
  "ai.discard": "Descartar",
  "ai.notConfigured": "La IA no está configurada para este espacio de trabajo.",
  "ai.configureLink": "Configura un proveedor en los ajustes del espacio.",
  "ai.askTitle": "Preguntar a la IA",
  "ai.askPlaceholder": "Haz una pregunta sobre los registros de esta tabla…",
  "ai.askButton": "Preguntar",
  "ai.askRecords": "Basado en los {count} registros más recientes.",
  "ai.tierFree": "Respondido por el modelo gratuito.",
  "ai.tierDegraded":
    "La cuota de IA de hoy se ha agotado: esta respuesta viene del modelo gratuito.",
  "ai.fields": "campos",
  "ai.settingsTitle": "Proveedor de IA",
  "ai.provider": "Proveedor",
  "ai.model": "Modelo",
  "ai.baseUrl": "URL del punto de acceso",
  "ai.apiKey": "Clave API (en blanco: se conserva la guardada)",
  "ai.save": "Guardar",
  "ai.clear": "Eliminar configuración",
  "ai.configured": "Configurado: {provider} — {model}",
  "ai.fromPlatform":
    "La IA la proporciona esta plataforma ({model}): no hay nada que configurar. Añade tu propia clave abajo para usar tu proveedor y facturación.",

  // Builder AI (M36)
  "ai.suggestFields": "Sugerir campos",
  "ai.suggestNone": "No hay sugerencias nuevas.",
  "ai.add": "Añadir",
  "ai.formulaTitle": "Fórmula a partir de una descripción",
  "ai.formulaPlaceholder": "p. ej. precio con 20 % de IVA, redondeado a 2 decimales",
  "ai.formulaFieldName": "Nombre del campo nuevo",
  "ai.addCalculation": "Añadir campo calculado",
  "ai.suggestMapping": "Sugerir correspondencia",
  "ai.draftTitle": "Redactar un flujo con IA",
  "ai.draftPlaceholder": "p. ej. cuando se cree un registro, enviarlo a mi webhook",
  "ai.draftButton": "Redactar",
  "ai.draftCreated": "Borrador creado desactivado — revísalo y actívalo.",

  // Global search (M42)
  "search.title": "Buscar",
  "search.placeholder": "Buscar aplicaciones, tablas y registros…",
  "search.noResults": "Sin resultados.",
  "search.hint": "Escribe al menos 2 caracteres.",

  // UX shell (M43)
  "app.tables": "Tipos de datos",
  "app.appMenu": "Aplicación",
  "app.documents": "Documentos",
  "app.email": "Correo",
  "app.exportZip": "Exportar (.zip)",
  "app.terms": "Términos y condiciones",
  "app.dataLicence": "Licencia de datos",

  // App main views (M44)
  "app.home": "Inicio",

  // SaaS consent (B33)
  "terms.updated": "Nuestros términos se han actualizado.",
  "terms.review": "Revisar los términos",
  "terms.accept": "Aceptar",

  // Research consent (M37 phase 0)
  "research.title": "Investigación y mejora",
  "research.consent": "Ayudar a mejorar las sugerencias de aplicaciones",
  "research.consentHint":
    "Comparte la estructura de lo que construyes — nombres de tipos y campos, y cómo se conectan — nunca los datos que contienen.",
  "research.accountHint":
    "Se aplica a los espacios de trabajo que crees a partir de ahora; los existentes conservan su propio ajuste.",
  "research.unanswered": "Todavía no has respondido a esto.",
  "research.workspaceConsent": "Contribuir con la estructura de este espacio de trabajo",
  "research.withdrawHint":
    "Desactivarlo detiene la recogida y borra lo que este espacio de trabajo ya aportó.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Importar desde v1",
  "importV1.working": "Importando…",
  "importV1.done": "Se importaron {tables} tabla(s), {fields} campo(s) y {records} registro(s).",
  "importV1.notCarried": "Lo que no vino con ello:",

  // Guest hand-over link (B38)
  "claim.title": "Hacerte cargo de este trabajo",
  "claim.explainer":
    "Un asistente lo creó para ti. Pasa a tu cuenta cuando lo aceptas; no se comparte nada de vuelta.",
  "claim.accept": "Añadir a mi cuenta",
  "claim.signInFirst": "Inicia sesión o crea una cuenta abajo para aceptarlo.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Complementos",
  "plugins.hint":
    "Los complementos añaden vistas adicionales creadas por terceros. Sus páginas se ejecutan en el navegador de cada miembro, dentro de un entorno aislado, y solo ven los registros que ese miembro ya puede consultar; instala únicamente fuentes de confianza.",
  "plugins.empty": "No hay complementos instalados.",
  "plugins.install": "Instalar",
  "plugins.uninstall": "Desinstalar",
  "plugins.fetchFailed": "No se pudo obtener el manifiesto: {error}",
  "plugins.viewMissing": "Esta vista proviene de un complemento que ya no está instalado.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Continuar con {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Aquí ahora: {names}",
  "presence.someone": "Otra persona",

  // Force-released field claims (B47)
  "locks.revoked": "liberado por un administrador",
  "locks.revokedDraft":
    "Se descartó tu cambio sin guardar en {fields}: un administrador liberó el campo para que otra persona pudiera editarlo.",
  "locks.title": "Quién está trabajando",
  "locks.hint":
    "Campos retenidos ahora mismo por editores. Liberar uno descarta el cambio sin guardar de quien lo retiene: úsalo cuando un formulario abierto bloquea a otras personas.",
  "locks.none": "Ahora mismo nadie retiene ningún campo.",
  "locks.release": "Liberar",
  "locks.expiresIn": "caduca en {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "en {table}",
  "locks.onRecord": "en un registro de {table}",
  "locks.releaseConfirm":
    "¿Liberar {field}? Se descartará cualquier cambio sin guardar que {name} haya hecho en ese campo.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "edita registros",
  "plugins.catalogue": "Disponibles para instalar",
  "plugins.choose": "Elegir",
  "plugins.installed": "Instalado",
  "plugins.about": "Más información",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Aprovisionamiento desde el directorio (SCIM)",
  "scim.hint":
    "Deja que tu directorio añada y quite miembros de este espacio automáticamente. Quitar a alguien en el directorio termina su pertenencia aquí, no su cuenta, que puede estar en otros espacios.",
  "scim.endpoint": "Dale esta URL a tu directorio:",
  "scim.empty": "Aún no hay ninguna conexión de directorio.",
  "scim.namePlaceholder": "Nombre de la conexión (p. ej. Entra, Okta)",
  "scim.create": "Crear token",
  "scim.tokenOnce":
    "Token para {name}. Esta es la única vez que se muestra: cópialo ahora en tu directorio.",
  "scim.provisionsAs": "añade personas como {role}",
  "scim.lastUsed": "usado por última vez {when}",
  "scim.neverUsed": "aún sin usar",
  "scim.revoke": "Revocar",
  "scim.revokeConfirm":
    "¿Revocar {name}? Tu directorio ya no podrá añadir ni quitar miembros, y los miembros actuales se quedan.",
};
