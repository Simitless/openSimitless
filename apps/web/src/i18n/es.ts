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

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Cargar esta perspectiva",
  "data.perspectiveSaveInto":
    "Renombrar y guardar los filtros, el orden y la vista actuales en esta perspectiva",
  "data.perspectiveDefault": "Perspectiva predeterminada",
  "data.perspectiveMakeDefault": "Hacerla predeterminada para todos",
  "data.perspectiveSharedClickPrivate": "Compartida con el espacio: haz clic para hacerla privada",
  "data.perspectiveShare": "Compartir con todo el espacio",
  "data.perspectivePublicLink": "Enlace público de solo lectura (cualquiera con el enlace)",
  "data.perspectiveDelete": "Eliminar perspectiva",
  "data.perspectiveMenu": "Perspectivas: vistas guardadas de estos datos",
  "data.perspectiveLabel": "Perspectiva",
  "data.perspectiveNamePrompt": "Nombra esta perspectiva:",
  "data.displayAs": "Mostrar como",
  "data.viewTable": "Tabla",
  "data.filterMenu": "Filtrar: condiciones Y/O anidadas",
  "data.filterClear": "Quitar todos los filtros",
  "data.issuesTitle": "Registros con un valor que su campo ya no acepta",
  "data.issuesOnly": "Mostrar solo estos registros",
  "data.issuesStopOnly": "Dejar de mostrar solo los registros con este problema",
  "data.fieldsSettings": "Campos, ajustes y permisos",
  "data.statsPanels": "Paneles de estadísticas",
  "data.importExport": "Importar / exportar datos",
  "data.recalculate": "Recalcular todos los campos calculados de este tipo de datos",
  "data.sharedView": "Vista compartida",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Haz clic para editar aquí mismo",
  "data.codePlaceholder": "Código…",
  "data.findByCode": "Buscar un registro por su código",
  "data.columnOptions": "Opciones de la columna",
  "data.systemColumn": "Columna del sistema",
  "data.pageFirst": "Primera página",
  "data.pagePrevious": "Página anterior",
  "data.pageNext": "Página siguiente",
  "data.pageLast": "Última página",
  "data.pageNumber": "Número de página",
  "data.rowsPerPage": "Filas por página",
  "data.searchPlaceholder": "Buscar…",
  "data.groupBy": "Agrupar filas por un campo",
  "data.groupNone": "Sin agrupar",
  "data.toggleColumns": "Mostrar / ocultar columnas",
  "data.sortBy": "Ordenar por:",
  "data.sortToggleDirection": "Cambiar el sentido",
  "data.sortRemove": "Quitar",
  "data.sortAdd": "Añadir un campo de orden",
  "data.sortAddOption": "＋ añadir orden…",
  "data.editRowInPlace": "Editar los campos de esta fila aquí mismo, sin abrir el registro",
  "data.noFieldsYet": "Esta tabla aún no tiene campos.",
  "data.addFirstField": "Añadir el primer campo",
  "data.needsSchemaAccess":
    "Alguien con acceso al esquema tiene que añadir uno antes de poder meter datos.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "Tus perspectivas",
  "data.perspectivesNoneYet": "Ninguna todavía: guarda la vista actual abajo.",
  "data.perspectivesShared": "Compartidas con el espacio",
  "data.perspectiveSaveCurrent": "Guardar la vista actual como perspectiva…",
  "data.perspectiveDeleteConfirm": "¿Eliminar la perspectiva «{name}»?",
  "data.clearFilters": "Quitar los filtros",
  "data.filter": "Filtrar",
  "data.issuesHeading": "Valores que su campo ya no acepta",
  "data.issuesRecordCount": "{count} registro(s)",
  "data.issuesPartial": "Contados en los primeros {scanned} registros: puede haber más.",
  "data.exportAs": "Exportar {label}",
  "data.importFrom": "Importar {label}",
  "data.recalculating": "Recalculando…",
  "data.recalculateProgress": "{updated}/{scanned} actualizados",
  "data.recalculateAction": "Recalcular",
  "data.newEntry": "Nuevo registro",
  "data.publicLink": "Enlace público:",
  "data.copy": "Copiar",
  "data.revoke": "Revocar",
  "data.statsDescribingOne": "Describiendo el 1 registro seleccionado.",
  "data.statsDescribingMany": "Describiendo los {count} registros seleccionados.",
  "data.statsDescribingPartial":
    "Describiendo {count} de los {total} registros seleccionados: el resto están en otras páginas.",
  "data.statsDescribeAll": "Describir todos",
  "data.statsNone": "No hay campos con estadísticas en este tipo de datos.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Otra persona",
  "data.noMatch": "Sin coincidencia",
  "data.save": "Guardar",
  "data.cancel": "Cancelar",
  "data.metaCreated": "Creado",
  "data.metaModified": "Modificado",
  "data.sortAscending": "Ordenar ascendente",
  "data.sortDescending": "Ordenar descendente",
  "data.sortClear": "Quitar el orden",
  "data.ungroup": "Desagrupar",
  "data.groupByThisField": "Agrupar por este campo",
  "data.hideColumn": "Ocultar la columna",
  "data.editField": "Editar el campo",
  "data.countResult": "resultado",
  "data.countResults": "resultados",
  "data.countRecord": "registro",
  "data.countRecords": "registros",
  "data.pagePrefix": "Página",
  "data.pageOfTotal": "de {total}",
  "data.rowOnPageSelected": "La 1 fila de esta página está seleccionada.",
  "data.rowsOnPageSelected": "Las {count} filas de esta página están seleccionadas.",
  "data.selectAllMatchingOne": "Seleccionar el 1 registro coincidente",
  "data.selectAllMatching": "Seleccionar los {total} registros coincidentes",
  "data.selectAllCapped": "(limitado a los primeros {cap})",
  "data.search": "Buscar",
  "data.groupByField": "Agrupar por {name}",
  "data.columns": "Columnas",
  "data.columnsHidden": "{count} ocultas",
  "data.columnsData": "Datos",
  "data.columnsMetadata": "Metadatos",
  "data.columnsAll": "Todas",
  "data.columnsNone": "Ninguna",
  "data.showRows": "Mostrar",
  "data.perPage": "por página",
  "data.sortClearAll": "quitar",
  "data.openRecord": "Abrir",
  "data.viewRecord": "Ver",
  "data.editRecord": "Editar",
  "data.quickEdit": "Edición rápida",
  "data.formAccordion": "Formulario",
  "data.formAccordionTitle":
    "Abrir el formulario completo en un acordeón bajo esta fila: todos los campos, en su contexto",
  "data.deleteRecord": "Eliminar",
  "data.noResultsFor": "No hay resultados para «{query}».",
  "data.noEntriesYet": "Todavía no hay registros.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Ayuda sobre la programación de sincronización",
  "schema.helpConnectorMatch": "Ayuda sobre el campo de coincidencia del conector",
  "schema.helpDeliveryMatch": "Ayuda sobre el campo de coincidencia de la entrega",
  "schema.helpCommaDecimals": "Ayuda sobre los decimales con coma",
  "schema.helpNumberBase": "Ayuda sobre la base numérica",
  "schema.helpListSeparator": "Ayuda sobre el separador de lista",
  "schema.helpCreateLink": "Ayuda sobre el enlace público de creación",
  "schema.helpReadOnly": "Ayuda sobre solo lectura",
  "schema.helpHelperField": "Ayuda sobre los campos auxiliares",
  "schema.helpIndexing": "Ayuda sobre la indexación",
  "schema.helpInlineEdit": "Ayuda sobre la edición en línea",
  "schema.helpFieldEditor": "Ayuda sobre el editor del campo",
  "schema.helpTranslatable": "Ayuda sobre los campos traducibles",
  "schema.helpValuePattern": "Ayuda sobre el patrón del valor",
  "schema.helpPortalVisibility": "Ayuda sobre la visibilidad en el portal",
  "schema.helpClosedPeriods": "Ayuda sobre los periodos cerrados",
  "schema.helpRecordLabel": "Ayuda sobre la etiqueta del registro",
  "schema.helpRecordColour": "Ayuda sobre el color del registro",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Sincronizar automáticamente con esta programación, escrita como cron: {example} para cada hora. En blanco significa solo manual.",
  "schema.proseConnectorMatch":
    "Una fila sincronizada cuyo valor aquí ya existe actualiza ese registro en lugar de insertar otro.",
  "schema.proseDeliveryMatch":
    "Una entrega cuyo valor aquí ya existe actualiza ese registro en lugar de crear otro. Solo se pueden elegir los campos que asignes arriba.",
  "schema.proseCommaDecimals":
    "Tratar la coma como separador decimal, de modo que «1 234,56» se convierte en 1234.56.",
  "schema.proseNumberBase":
    "Interpretar los números enteros en esta base (2–36): 16 para hexadecimal, 2 para binario. En blanco significa decimal.",
  "schema.proseListSeparator":
    "Separar los elementos de la lista con esta cadena en lugar de con comas.",
  "schema.proseCreateLink":
    "Una URL secreta que cualquiera puede usar para enviar un registro a esta tabla: sin cuenta y sin acceso al resto de la aplicación.",
  "schema.proseReadOnly":
    "Nadie puede cambiar los valores después de crearlos, ni siquiera los administradores. Para datos gestionados por máquina o de escritura única.",
  "schema.proseHelperFieldA":
    "Conserva el valor y oculta el campo: fuera del formulario, fuera de la lista de columnas. Para las piezas de trabajo de un cálculo: un subtotal que necesita una fórmula, un código que trae una importación.",
  "schema.proseHelperFieldStrong": "No es un ajuste de privacidad",
  "schema.proseHelperFieldB":
    ": el valor sigue estando en las exportaciones y en la API. Para ocultarlo a las personas, ajusta el permiso de lectura del campo.",
  "schema.proseIndexing":
    "Mantener un índice en este campo para que filtrar y ordenar sigan siendo rápidos a medida que crece la tabla. Se construye en segundo plano; puedes seguir trabajando.",
  "schema.proseInlineEdit":
    "Editar el valor de este campo directamente en la tabla haciendo clic en su celda (edición en línea del sistema anterior). No se ofrece en campos de solo lectura ni calculados.",
  "schema.proseFieldEditor":
    "Qué control usan las personas para rellenar este campo. El editor de un complemento solo cambia eso: lo que se almacena sigue siendo el valor propio de este tipo de campo, validado igual y legible por exportaciones, fórmulas y la API, esté instalado el complemento o no.",
  "schema.proseTranslatable":
    "Los registros pueden llevar traducciones de este campo en los idiomas de contenido de la aplicación (M58); el valor almacenado se queda en el idioma predeterminado.",
  "schema.proseValuePattern":
    "Los valores deben coincidir con esta expresión regular, comprobada mientras escribes y de nuevo al guardar el registro.",
  "schema.prosePortalVisibility":
    "Las personas usuarias externas del portal —sin plaza en este espacio— pueden enviar registros aquí y ver los que enviaron, nada más.",
  "schema.proseClosedPeriods":
    "Los registros fechados el día de cierre o antes quedan asentados: sin ediciones, sin borrados y sin nada nuevo fechado dentro del periodo; las filas de subtablas se asientan con su registro padre. Cerrar un mes es mover el día hacia delante; reabrirlo es moverlo hacia atrás, y ambas cosas quedan en el historial de configuración de la aplicación.",
  "schema.proseRecordLabel":
    "Los campos que componen la etiqueta de cada registro: en todos los sitios donde se nombra un registro en lugar de mostrarlo entero. Haz clic en ellos en el orden en que quieres que se lean.",
  "schema.proseRecordColour":
    "El campo cuyo valor tiñe cada registro allí donde una vista lo muestra: el borde de una carpeta, por ejemplo. Puede ser un campo de color o cualquier campo de opciones que tenga colores asignados a sus opciones («bloqueado» es rojo). Se lee del campo cada vez que se muestra, así que cambiar el campo cambia el color al instante.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Tipo de datos",
  "schema.rename": "Renombrar",
  "schema.fieldName": "Nombre del campo",
  "schema.required": "obligatorio",
  "schema.unique": "único",
  "schema.readOnly": "solo lectura",
  "schema.helperField": "campo auxiliar",
  "schema.indexed": "indexado",
  "schema.inlineEdit": "edición en línea",
  "schema.builtInEditor": "editor integrado",
  "schema.translatable": "traducible",
  "schema.editableBy": "editable por",
  "schema.visibleTo": "visible para",
  "schema.viewableBy": "visible por",
  "schema.save": "Guardar",
  "schema.cancel": "Cancelar",
  "schema.delete": "Eliminar",
  "schema.addField": "Añadir campo",
  "schema.editFieldTitle": "Editar los ajustes y el acceso de este campo",
  "schema.uniqueValues": "valores únicos",
  "schema.requiredConditionally": "obligatorio, condicionalmente",
  "schema.roleRestricted": "campo restringido por rol",
  "schema.valuePatternPlaceholder": "patrón (regex)",
  "schema.defaultPlaceholder": "predeterminado",
  "schema.prefillsNewRecords": "Rellena previamente los registros nuevos",
  "schema.strandedWarning":
    "⚠ Guardar esto dejaría {count}{more} registro(s) con un valor que este campo ya no aceptaría, por ejemplo «{sample}». No se elimina nada: se quedan, marcados, y aparecen en la lista de problemas de la tabla.",
  "schema.subTypes": "Subtipos",
  "schema.noSubTypes": "Ninguno: los registros de un subtipo viven dentro de un registro padre.",
  "schema.addSubType": "Añadir subtipo",
  "schema.newSubTypeName": "Nombre del subtipo nuevo",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "color",
  "schema.reset": "restablecer",
  "schema.pageSize": "tamaño de página",
  "schema.hideDisplayOnly": "Ocultar (solo visualización, no control de acceso)",
  "schema.recordOpening": "Apertura de registros (editor emergente del sistema anterior)",
  "schema.opensAs": "se abre como",
  "schema.popupMode": "modo emergente",
  "schema.popupWidth": "ancho emergente",
  "schema.hideOnRecordView": "Ocultar en la vista del registro (emergente o página completa)",
  "schema.showAsTab": "mostrar como pestaña en el registro padre (en lugar de una sección apilada)",
  "schema.membersSeeOwn": "los miembros solo ven sus propios registros",
  "schema.membersEditOwn": "los miembros solo editan sus propios registros",
  "schema.portalVisible": "visible en el portal (personas usuarias externas)",
  "schema.closedPeriod": "Periodo cerrado",
  "schema.closedThrough": "cerrado hasta",
  "schema.recordsPerParent": "Registros por padre (restricciones de objeto del sistema anterior)",
  "schema.childCountHint":
    "«Como máximo» rechaza el registro que lo superaría; «como mínimo» rechaza el borrado que quedaría por debajo: un padre no tiene hijos cuando se crea, así que un mínimo solo puede exigirse al bajar.",
  "schema.recordLabel": "Etiqueta del registro",
  "schema.recordLabelHint":
    "Elige los campos (en orden) que nombran cada registro en todas partes: relaciones, búsqueda, migas de pan. Sin definir = automático (primer campo de texto con valor).",
  "schema.recordColour": "Color del registro",
  "schema.noColourSources":
    "Añade un campo de color a esta tabla, o asigna colores a las opciones de un campo de opciones, para usar esto.",
  "schema.dataLicence": "Licencia de datos",
  "schema.overrideForTable": "Anular para esta tabla",
  "schema.dataConnectors": "Conectores de datos",
  "schema.connectorsHint":
    "Traer filas de una fuente externa a esta tabla. Las columnas de origen se asignan a los campos por nombre. Un campo de coincidencia convierte una sincronización repetida del mismo valor en una actualización en lugar de una fila nueva; una programación sincroniza automáticamente en lugar de solo bajo demanda.",
  "schema.syncNow": "Sincronizar ahora",
  "schema.addConnector": "Añadir conector",
  "schema.matchOn": "coincidir por",
  "schema.syncSchedulePlaceholder": "cron (desactivado)",
  "schema.syncSchedule": "Programación de sincronización",
  "schema.matchField": "Campo de coincidencia",
  "schema.deliveryMatchField": "Campo de coincidencia de la entrega",
  "schema.inboundWebhook": "Webhook entrante",
  "schema.webhookHint":
    "Una URL a la que un sistema externo (n8n, Zapier, Stripe…) envía JSON por POST, creando o actualizando un registro aquí: sin cuenta, sin formulario.",
  "schema.incomingKeyPlaceholder": "clave JSON entrante (customer.email)",
  "schema.revoke": "revocar",
  "schema.rotate": "rotar",
  "schema.mintNewSecret": "Generar un secreto nuevo: el enlace antiguo deja de funcionar",
  "schema.publicCreateLink": "Enlace público de creación",
  "schema.createLink": "Crear enlace",
  "schema.portalUsersSee": "las personas usuarias del portal ven",
  "schema.acceptSubmissions": "aceptar envíos",
  "schema.remove": "quitar",
  "schema.valuePlaceholder": "valor",
  "schema.valueOrMePlaceholder": "valor o {{me.email}}",
  "schema.optionLabelsIn": "etiquetas de opciones en",
  "schema.saveLabels": "Guardar etiquetas",
  "schema.changeKindTo": "cambiar el tipo a",
  "schema.commaDecimals": "decimales con coma",
  "schema.radixPlaceholder": "base",
  "schema.numberBase": "Base numérica",
  "schema.separatorPlaceholder": "separador",
  "schema.listSeparator": "Separador de lista",
  "schema.previewConversion": "Vista previa de la conversión",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Patrón del valor",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "coincidir por {name}",
  "schema.addRule": "＋ añadir regla",
  "schema.portalRulesA":
    "Las reglas se combinan con Y. Los valores pueden hacer referencia a la persona que ha iniciado sesión:",
  "schema.portalRulesB": "La configuración clásica: un campo de correo que",
  "schema.portalRulesEquals": "es igual a",
  "schema.portalRulesC":
    "muestra a cada cliente las filas que una persona creadora archivó bajo su dirección.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "guardar",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Nuevo: {table}",
  "createLink.intro":
    "Rellene el formulario siguiente: su envío va directamente al espacio de trabajo.",
  "createLink.thanks": "Gracias: su envío ha quedado registrado.",
  "createLink.again": "Enviar otro",
  "createLink.loading": "Cargando…",
  "createLink.gone":
    "Este formulario no está disponible. Puede que el enlace se haya revocado o que la dirección esté incompleta.",
  "share.loading": "Cargando…",
  "share.poweredBy": "Con tecnología de Simitless",
  "share.readOnly": "{table} · solo lectura",
  "share.noEntries": "Sin registros.",
  "share.viewGone":
    "Esta vista no está disponible. Puede que se haya dejado de publicar o que la dirección esté incompleta.",
  "share.pageGone":
    "Esta página no está disponible. Puede que se haya dejado de publicar o que la dirección esté incompleta.",
  "invite.loading": "Cargando la invitación…",
  "invite.join": "Unirse a {workspace}",
  "invite.asRole": "Le han invitado como {role}.",
  "invite.accept": "Aceptar la invitación",
  "invite.needsAccount": "Inicie sesión o cree una cuenta abajo para aceptarla.",
  "invite.spentAccepted":
    "Esta invitación ya se ha utilizado. Inicie sesión y debería encontrar el espacio de trabajo esperándole.",
  "invite.spentDeclined": "Esta invitación se rechazó. Pida una nueva a quien se la envió.",
  "invite.spentExpired": "Esta invitación ha caducado. Pida una nueva a quien se la envió.",
  "invite.unknown": "Este enlace de invitación no es válido. Pida uno nuevo a quien se lo envió.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "Cargando…",
  "portal.pages": "Páginas",
  "portal.allPages": "← Todas las páginas",
  "portal.checkInbox": "Consulte su bandeja de entrada",
  "portal.checkInboxBody":
    "Si {email} puede usarse aquí, le hemos enviado un enlace. Siga el enlace para iniciar sesión.",
  "portal.backToLogin": "Volver a iniciar sesión",
  "portal.signInOrCreate": "Inicie sesión o cree una cuenta para empezar.",
  "portal.signInOnly": "Inicie sesión para continuar.",
  "portal.createAccount": "Crear cuenta",
  "portal.logIn": "Iniciar sesión",
  "portal.logOut": "Cerrar sesión",
  "portal.yourName": "Su nombre",
  "portal.email": "Correo electrónico",
  "portal.password": "Contraseña (8+ caracteres)",
  "portal.emailMeALink": "Enviarme un enlace por correo",
  "portal.noPassword": "¿Sin contraseña? Envíenme un enlace de acceso por correo",
  "portal.usePassword": "Usar una contraseña en su lugar",
  "portal.submit": "Enviar",
  "portal.save": "Guardar",
  "portal.cancel": "Cancelar",
  "portal.edit": "Editar",
  "portal.emptyOwn": "Todavía no ha añadido nada.",
  "portal.emptyAll": "Aquí todavía no hay nada.",
  "portal.verifyTitle": "Verifique su dirección de correo electrónico.",
  "portal.verifyBody":
    "Hemos enviado un enlace de verificación a su bandeja de entrada. En cuanto lo confirme, sus registros aparecerán aquí.",
  "portal.noTables": "Este portal aún no tiene tipos de datos.",
  "portal.unavailable":
    "Este portal no está disponible. Puede que se haya retirado el enlace o que la dirección esté incompleta.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "Cargando…",
  "openApp.poweredBy": "Con tecnología de Simitless",
  "openApp.openApp": "Abrir la aplicación →",
  "openApp.protected": "Esta aplicación está protegida",
  "openApp.passphrase": "Frase de contraseña",
  "openApp.open": "Abrir",
  "openApp.introduceYourself": "Quien publica esta aplicación pide a las visitas que se presenten.",
  "openApp.captureName": "Nombre",
  "openApp.captureEmail": "Correo electrónico",
  "openApp.capturePhone": "Teléfono",
  "openApp.continue": "Continuar",
  "openApp.requestJoin": "Solicitar unirse a este espacio de trabajo",
  "openApp.joinSent": "Solicitud enviada: la revisará una persona administradora.",
  "openApp.signInToRequest": "Inicie sesión para solicitar acceso",
  "openApp.contentLanguage": "Idioma del contenido",
  "openApp.langDefault": "predeterminado",
  "openApp.submitEntry": "+ Enviar un registro",
  "openApp.entryRecorded": "Gracias: su registro ha quedado guardado.",
  "openApp.noRecords": "Todavía no hay registros.",
  "openApp.footer": "Vista pública de solo lectura · con tecnología de Simitless ·",
  "openApp.termsLink": "Condiciones y licencia de datos",
  "legal.publicOnly": "Esta página solo está disponible para aplicaciones públicas.",
  "legal.title": "Condiciones de uso y licencia de datos",
  "legal.composedA": "Compuesto automáticamente a partir de lo que declara",
  "legal.composedB": ".",
  "legal.theApp": "La aplicación",
  "legal.noDescription": "(todavía sin descripción)",
  "legal.operator": "Responsable",
  "legal.aWorkspace": "Un espacio de trabajo de Simitless",
  "legal.administeredBy": ", administrado por {name}",
  "legal.contactOperator":
    ". Contacte con la persona responsable a través de la propia aplicación.",
  "legal.access": "Acceso",
  "legal.publiclyReadable": "Esta aplicación es de lectura pública.",
  "legal.visitorsMaySubmit":
    "Las visitas también pueden enviar nuevos registros; los envíos pasan por la estructura de datos de quien opera y pueden moderarse o eliminarse.",
  "legal.membersOnlyWrite":
    "Solo los miembros del espacio de trabajo pueden añadir o cambiar registros.",
  "legal.dataLicence": "Licencia de datos",
  "legal.providedUnder": "Los datos publicados aquí se ofrecen bajo",
  "legal.attribution": "Se requiere atribución.",
  "legal.noCommercial": "No se permite el uso comercial.",
  "legal.noModified": "No se permite la redistribución modificada.",
  "legal.shareAlike": "Los datos derivados deben conservar la misma licencia.",
  "legal.noLicence":
    "No se ha fijado ninguna licencia de datos explícita: todos los derechos quedan reservados a quien opera, salvo indicación en contrario.",
  "legal.operatorTerms": "Condiciones del responsable",
  "legal.additionalTerms": "Quien opera publica condiciones adicionales:",
  "legal.platform": "Plataforma",
  "legal.hosted":
    "Alojado en Simitless. La plataforma almacena los datos en nombre de quien opera y no reclama derechos sobre ellos.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menú",
  "shell.closeMenu": "Cerrar el menú",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (en {field})",
  "presence.reading": "{name} (leyendo)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Vista predeterminada",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Tus datos",
  "portal.download": "Descargar una copia",
  "portal.eraseMe": "Eliminar mi acceso",
  "portal.eraseConfirm":
    "¿Eliminar tu acceso a esta aplicación? Los registros que enviaste permanecen con el propietario de la aplicación, ya no vinculados a tu cuenta.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Personas en {org}",
  "portal.orgAdmin": "administrador",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Introduce el código de seis dígitos de tu aplicación de autenticación.",
  "auth.twoFactorCode": "Código de seis dígitos",
  "auth.twoFactorVerify": "Verificar",
  "auth.twoFactorHint": "¿Has perdido el teléfono? Introduce uno de tus códigos de recuperación.",
  "auth.twoFactorBad": "Ese código no se ha aceptado.",
  "account.twoFactor": "Autenticación en dos pasos",
  "account.twoFactorBody":
    "Pedir un código de tu aplicación de autenticación además de la contraseña al iniciar sesión.",
  "account.twoFactorEnabled": "La autenticación en dos pasos está activada.",
  "account.twoFactorTurnOn": "Activar dos pasos",
  "account.twoFactorTurnOff": "Desactivar dos pasos",
  "account.twoFactorScan":
    "Escanea esto en tu aplicación de autenticación, o pega la dirección en ella, y confirma con el código que muestre.",
  "account.twoFactorCode": "Código de seis dígitos",
  "account.twoFactorConfirm": "Confirmar código",
  "account.twoFactorCodesTitle": "Códigos de recuperación",
  "account.twoFactorCodesBody":
    "Guárdalos en un lugar seguro. Cada uno te permite iniciar sesión una vez si pierdes el teléfono, y solo se muestran ahora.",
  "account.twoFactorOn": "La autenticación en dos pasos ya está activada.",
  "account.twoFactorOff": "La autenticación en dos pasos ya está desactivada.",
  "account.twoFactorFailed": "Esa contraseña no se ha aceptado.",
  "account.twoFactorBadCode": "Ese código no se ha aceptado.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Claves de acceso",
  "account.passkeysBody":
    "Inicia sesión con tu huella, tu cara o una llave de seguridad. Una clave de acceso no se puede robar por phishing: el navegador comprueba el sitio antes de usarla.",
  "account.passkeyName": "Ponle un nombre a esta clave",
  "account.passkeyAdd": "Añadir una clave de acceso",
  "account.passkeyAdded": "Clave de acceso añadida.",
  "account.passkeyFailed": "No se ha podido añadir esa clave de acceso.",
  "account.passkeyRemove": "Quitar",
  "account.passkeyNone": "Aún no hay claves de acceso.",
  "account.passkeySynced": "sincronizada",
  "account.passkeyThisDevice": "solo en este dispositivo",
  "account.passkeyUnnamed": "Clave sin nombre",
  "account.passkeyOnlyOne":
    "Es tu única clave de acceso. Añade otra en un segundo dispositivo: una clave que vive en un solo dispositivo se pierde con él.",
  "auth.passkeySignIn": "Iniciar sesión con una clave de acceso",
  "auth.passkeyFailed": "Esa clave de acceso no ha iniciado tu sesión.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Confirma que eres tú",
  "stepUp.body":
    "Esto entrega muchos datos de una vez, así que te lo preguntamos otra vez. Tu respuesta vale durante {minutes} minutos.",
  "stepUp.confirm": "Confirmar",
  "stepUp.cancel": "Cancelar",
  "stepUp.failed": "No se ha aceptado.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Dispositivos",
  "account.devicesBody":
    "Navegadores desde los que esta cuenta ha iniciado sesión. Uno nuevo genera un correo, así te enteras si otra persona usa tu contraseña. Olvidar uno hace que el siguiente inicio de sesión desde él se trate como nuevo.",
  "account.deviceForget": "Olvidar",
  "account.deviceNone": "Aún no hay dispositivos registrados.",
  "account.deviceUnknownNetwork": "red desconocida",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Verificar con tu proveedor de identidad",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "Tu cambio no se ha guardado: no se ha podido contactar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Aún no se ha enviado: parece que no tienes conexión. Se enviará cuando vuelva; deja esta pestaña abierta.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Seleccionar este registro",
  "data.selectAllRows": "Seleccionar todos los registros de esta página",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Nombre de la tabla",
  "schema.fieldKindLabel": "Tipo de campo",
  "schema.connectorKindLabel": "Tipo de conector",
  "schema.mapToFieldLabel": "Campo al que corresponde esta clave",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Nombre del espacio de trabajo",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Rol de este miembro",
  "members.roleForInviteLabel": "Rol de la persona a la que invita",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Guardado en este dispositivo",
  "capture.notRecordsYet":
    "Registrado sin conexión. No son registros hasta que el servidor los acepte.",
  "capture.waiting": "{count} esperando a enviarse.",
  "capture.refused": "{count} no se aceptaron",
  "capture.retry": "Volver a intentarlo",
  "capture.discard": "Descartar",
  "capture.taken": "Guardado en este dispositivo: se enviará cuando vuelva a tener conexión.",
  "capture.unavailable":
    "Este navegador no puede guardar nada sin conexión, así que guardar requiere conexión.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Dónde se encuentra",
  "app.tablesNav": "Tipos de datos de esta aplicación",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Acciones",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Esto cambia adónde van tu inicio de sesión y los restablecimientos de contraseña, así que primero te lo volvemos a pedir. Tu respuesta vale durante {minutes} minutos.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "No encontramos esa página",
  "notFound.body":
    "Puede que la dirección esté mal escrita, que la página se haya renombrado o eliminado, o que no tengas acceso a ella.",
  "notFound.home": "Ir a mis espacios de trabajo",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Editar la aplicación",
  "build.done": "Terminar de editar",
  "build.banner": "Estás editando esta aplicación. Quienes la usan no ven estos controles.",
  "app.nothingYet": "Aquí todavía no se ha configurado nada.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Descripción: se muestra bajo el nombre del campo",
  "schema.fieldUnit": "Unidad (kg, €, h)",
  "schema.fieldHelp": "Ayuda: indicaciones más largas, bajo el campo de entrada",
  "schema.fieldDefault": "Valor predeterminado para los registros nuevos",
  "schema.moveEarlier": "Antes",
  "schema.moveLater": "Después",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "Los cambios se guardan a medida que los haces.",
  "autosave.pending": "Se guardará en un momento…",
  "autosave.saving": "Guardando…",
  "autosave.saved": "Todos los cambios guardados.",
  "autosave.failed": "Aún no se ha guardado.",
  "autosave.done": "Listo",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Vista",
  "data.moreActions": "Más acciones para este registro",
  "data.confirmDeleteRecord": "¿Eliminar este registro?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Ancho en el formulario",
  "schema.widthHalf": "Media fila",
  "schema.widthFull": "Toda la fila",
  "schema.widthThird": "Un tercio de la fila",
  "schema.fieldSection": "Empezar aquí una sección nueva, titulada",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Empezar aquí una pestaña nueva, titulada",
  "schema.hideLabel": "Ocultar el nombre en el formulario",
  "form.tabHasError": "Algo en esta pestaña requiere atención",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Un valor fijo",
  "schema.defaultNone": "Sin valor predeterminado",
  "schema.defaultToday": "El día en que se crea el registro",
  "schema.defaultYesterday": "El día anterior",
  "schema.defaultTomorrow": "El día siguiente",
  "schema.defaultNow": "El momento en que se crea el registro",
  "schema.defaultCurrentUser": "Quien crea el registro",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Media hora, a partir del momento en que se crea el registro",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Zona horaria",
  "wsSettings.zoneUnset": "Sin definir (se lee como UTC)",
  "wsSettings.defaultZoneHint":
    "El calendario al que se refiere «hoy» cuando no hay nadie ante una pantalla: un flujo de trabajo, un webhook, una regla guardada. Cada persona sigue viendo las fechas y horas en su propia zona.",
  "wsSettings.useMyZone": "Usar la mía ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Dominios propios",
  "domains.intro":
    "Abra esto desde una dirección propia. Añada un dominio, demuestre que es suyo (un registro DNS TXT o un archivo en el sitio) y luego apúntelo a esta plataforma.",
  "domains.failed": "La verificación ha fallado",
  "domains.wholeWorkspace": "Todo el espacio de trabajo",
  "domains.appGone": "una aplicación que ya no existe",
  "domains.opens": "Abre",
  "domains.verified": "verificado",
  "domains.failing": "la comprobación falla",
  "domains.failingUntil": "la comprobación falla, caduca en {days} días",
  "domains.expired": "caducado",
  "domains.pending": "pendiente",
  "domains.recheck": "Volver a comprobar",
  "domains.verify": "Verificar",
  "domains.remove": "Quitar",
  "domains.dnsRecord": "Registro DNS TXT",
  "domains.orHttp": "o sirva ese valor como texto sin formato en",
  "domains.lastCheck": "Última comprobación: {error}",
  "domains.name": "Nombre de dominio",
  "domains.add": "Añadir dominio",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Se ejecuta en la hora de {zone}",
  "schedule.zoneUnset":
    "Se ejecuta en hora UTC: este espacio de trabajo no tiene zona horaria definida",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Deje este registro en su sitio. El dominio se vuelve a comprobar cada día, y esta es la prueba que sigue funcionando cuando apunta aquí.",
  "domains.httpUntil": "El archivo solo funciona hasta que el dominio apunte aquí.",
  "domains.pointHere": "Apúntelo aquí:",
  "domains.pointApex":
    "Para un dominio sin subdominio (example.com), donde no se permite un CNAME, use un registro ALIAS o ANAME hacia {target}, o un registro A hacia su dirección.",
  "domains.verifiedKeep": "Conserve el registro TXT, que se comprueba cada día:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "en línea",
  "domains.notReaching": "aún no apunta aquí",
  "domains.reachHint":
    "Este nombre es suyo, pero este sitio aún no responde en él. Añada el registro de abajo y vuelva a comprobar. Un registro nuevo puede tardar un poco en verse en todas partes.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "Su cuenta se gestiona en {platform}",
  "confined.body":
    "{domain} es la dirección de un solo espacio de trabajo. Iniciar sesión aquí abre ese espacio y nada más. Su contraseña, la verificación en dos pasos, las notificaciones y sus otros espacios están en {platform}.",
  "confined.open": "Abrir mi cuenta en {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Iniciar sesión a través de {platform}",
  "handover.doorHint":
    "Para una clave de acceso o el inicio de sesión de tu organización, o si ya has iniciado sesión allí.",
  "handover.failed": "No se pudo completar ese inicio de sesión. Inténtalo de nuevo.",
  "handover.signInFor": "Inicia sesión para continuar a {domain}",
  "handover.askTitle": "¿Iniciar sesión en {domain}?",
  "handover.askBody":
    "{domain} lo gestiona uno de nuestros clientes. Si continúas, te conocerá como {email}.",
  "handover.continue": "Continuar como {email}",
  "handover.cancel": "No iniciar sesión allí",
  "handover.working": "Iniciando tu sesión en {domain}…",
  "handover.unknownDomain":
    "{domain} no es un sitio que alojemos, así que no hay nada en lo que iniciar sesión.",
  "handover.incomplete":
    "Este enlace está incompleto. Vuelve al sitio del que vienes y elige iniciar sesión de nuevo.",
  "handover.error": "No pudimos iniciar tu sesión en {domain}. Vuelve allí e inténtalo de nuevo.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint":
    "Inicias sesión, o creas una cuenta, en {platform} y vuelves directamente aquí.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "La nueva contraseña se establece en {platform}, no aquí.",
  "auth.resetElsewhereLink": "Continuar en {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Antes, tenemos que comprobar que sigues siendo tú. Eso se hace en {platform}, y vuelves directamente aquí.",
  "stepUp.elsewhereContinue": "Continuar en {platform}",
  "handover.proofTitle": "Confirma que eres tú, para {domain}",
  "handover.proofBody":
    "{domain} nos ha pedido comprobar que sigues siendo tú antes de entregar algo. Cuando lo confirmes, volverás allí directamente.",
  "handover.proofButton": "Confirmar que eres tú",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Sin acceso a {app}",
  "portal.noAccessBody": "Has iniciado sesión como {email}. Esa cuenta no tiene acceso aquí.",
  "portal.noAccessHint":
    "Si te dieron acceso con otra dirección, cierra sesión e inicia sesión con esa.",
  "portal.useAnotherAccount": "Cerrar sesión y usar otra cuenta",

  // B138 — a portal that could not be read
  "portal.loadFailed": "No se pudo cargar esta página. Comprueba tu conexión e inténtalo de nuevo.",
  "portal.retry": "Intentar de nuevo",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "a través de {domain}",

  // Portal invitations (B147)
  "portal.invitedAs":
    "Esta invitación es para {email}. Inicia sesión con esa dirección para entrar.",
  "portal.noAccessUnconfirmed":
    "Esta dirección aún no se ha confirmado. Si te invitaron aquí, confírmala primero: basta con iniciar sesión con un enlace enviado a ella por correo.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Invitar a personas",
  "portalInvite.noPortal":
    "Para invitar a personas, muestra primero una tabla en el portal: en los ajustes de la tabla, marca «visible en el portal».",
  "portalInvite.addressesLabel": "Direcciones de correo a invitar",
  "portalInvite.addressesPlaceholder":
    "Direcciones de correo — una por línea o separadas por comas, hasta {max} a la vez",
  "portalInvite.orgLabel": "Organización de las personas invitadas",
  "portalInvite.noOrg": "sin organización",
  "portalInvite.roleLabel": "Rol en la organización",
  "portalInvite.roleAdmin": "administrador de la organización",
  "portalInvite.resultMailed":
    "Invitaciones: {count}. Se está enviando por correo la dirección del portal a cada persona.",
  "portalInvite.resultNotMailed": "Invitaciones: {count}. No se ha enviado ningún correo.",
  "portalInvite.resultAlready": "Ya tenían invitación: {list}.",
  "portalInvite.resultHasAccess": "Ya tienen acceso: {list}.",
  "portalInvite.resultInvalid": "No es una dirección de correo: {list}.",
  "portalInvite.addressMail": "Las personas invitadas inician sesión en:",
  "portalInvite.addressNoMail":
    "Este servidor no envía correo. Di a las personas que invites que inicien sesión, con la dirección que invitaste, en:",
  "portalInvite.copied": "Copiado ✓",
  "portalInvite.pendingTitle": "Con invitación, aún sin iniciar sesión ({count})",
  "portalInvite.emailedOn": "correo enviado el {date}",
  "portalInvite.notEmailed": "sin correo enviado",
  "portalInvite.send": "Enviar correo",
  "portalInvite.sendAgain": "Enviar de nuevo",
  "portalInvite.revokeConfirm": "¿Retirar la invitación de {email}?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Última actualización: {date}",
  "stamp.title": "Desplegada el {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "automatización «{name}»",
  "history.byDeletedAutomation": "una automatización eliminada",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "conector «{name}»",
  "history.byDeletedConnector": "un conector eliminado",
  "history.byWebhook": "webhook entrante",
  "history.byForm": "enlace público de creación",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Estás probando Simitless sin cuenta. Todo lo que crees aquí se conserva en cuanto crees una.",
  "guest.keep": "Conservar mi trabajo",
  "guest.signOutConfirm":
    "Aún no has creado una cuenta. Si cierras la sesión, no podrás volver a este espacio de trabajo. ¿Cerrar sesión de todos modos?",

  // B168: a record's timeline
  "timeline.title": "Cronología",
  "timeline.all": "Todo",
  "timeline.changes": "Cambios",
  "timeline.comments": "Comentarios",
  "timeline.emails": "Correos",
  "timeline.related": "Registros vinculados",
  "timeline.created": "Registro creado",
  "timeline.changed": "Registro modificado",
  "timeline.restored": "Versión anterior restaurada",
  "timeline.emptied": "vaciado",
  "timeline.emailTo": "Correo a {address}",
  "timeline.emailHidden":
    "Un correo sobre este registro. No se muestra su texto porque puede citar un campo oculto para usted.",
  "timeline.emailFailed": "No enviado",
  "timeline.emailLogged": "No enviado: no hay ningún servidor de correo configurado",
  "timeline.earlier": "Mostrar anteriores",
  "timeline.empty": "Todavía no hay nada.",
  "schema.timelineDate": "Fecha en la cronología de otros registros",
  "schema.timelineAdded": "cuándo se añadió el registro",
  "schema.timelineNever": "no mostrarlos allí",
  "schema.timelineHint":
    "Un registro de esta tabla aparece en la cronología de cada registro al que está vinculado o del que depende.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Mantener ambos lados al día",
  "twoWay.intro":
    "Los cambios hechos aquí se escriben en el servicio y los hechos allí se traen aquí. Un registro eliminado en un lado permanece en el otro.",
  "twoWay.field": "Campo",
  "twoWay.column": "Columna en el servicio",
  "twoWay.direction": "En qué sentido",
  "twoWay.off": "Sin sincronizar",
  "twoWay.both": "En ambos sentidos",
  "twoWay.in": "Solo se trae",
  "twoWay.out": "Solo se envía",
  "twoWay.match": "Dos registros son el mismo cuando esto coincide",
  "twoWay.prefer": "Cuando ambos lados cambiaron el mismo campo",
  "twoWay.preferThere": "Conservar el valor del servicio",
  "twoWay.preferHere": "Conservar el valor de aquí",
  "twoWay.save": "Guardar",
  "twoWay.preview": "Ver qué haría una sincronización",
  "twoWay.stop": "Solo traer registros",
  "twoWay.wouldDo": "Todavía no se ha escrito nada. Una sincronización haría esto:",
  "twoWay.nothing": "Ambos lados ya coinciden",
  "twoWay.inserted": "Añadidos aquí: {count}",
  "twoWay.updated": "Modificados aquí: {count}",
  "twoWay.sentNew": "Añadidos al servicio: {count}",
  "twoWay.sentChanged": "Modificados en el servicio: {count}",
  "twoWay.conflicts": "Campos cambiados en ambos lados: {count}",
  "twoWay.gone": "Eliminados en un lado, conservados en el otro: {count}",
  "twoWay.unclear": "Omitidos, porque lo que los identifica está vacío o repetido: {count}",
  "twoWay.waiting": "Quedan para la próxima sincronización: {count}",
  "twoWay.failed": "Rechazados: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Detalles",
  "recordPage.numbers": "Cifras clave",
  "recordPage.timeline": "Cronología",
  "recordPage.comments": "Comentarios",
  "recordPage.history": "Historial",
  "recordPage.links": "Referenciado por",
  "recordPage.none": "Aún no hay nada.",
  "recordPage.add": "Añadir uno",
  "recordPage.all": "Mostrar todos ({count})",
  "recordPage.fewer": "Mostrar menos",
  "recordPage.arrange": "Organizar esta página",
  "recordPage.columns": "Columnas",
  "recordPage.column": "Columna {number}",
  "recordPage.top": "Arriba, a todo lo ancho",
  "recordPage.narrow": "Estrecha",
  "recordPage.wide": "Ancha",
  "recordPage.addBlock": "Añadir un bloque…",
  "recordPage.blockTitle": "Título del bloque",
  "recordPage.place": "Lugar de {name}",
  "recordPage.up": "Subir {name}",
  "recordPage.down": "Bajar {name}",
  "recordPage.remove": "Quitar {name}",
  "recordPage.folded": "Empieza plegado",
  "recordPage.chooseFields": "Campos",
  "recordPage.restHint":
    "No marque ninguno para mostrar todos los campos que ningún otro bloque muestra.",
  "recordPage.firstHint": "No marque ninguno para mostrar los cuatro primeros.",
  "recordPage.order": "Orden de {name}",
  "recordPage.newest": "Orden habitual",
  "recordPage.save": "Guardar la página",
  "recordPage.cancel": "Cancelar",
  "recordPage.standard": "Volver a la página estándar",
  "data.compact": "Filas compactas",

  // B179 — issued records
  "issue.button": "Emitir",
  "issue.confirm": "Emitirlo",
  "issue.draft": "Borrador. Recibe su número al emitirse.",
  "issue.warning":
    "Recibe el número siguiente y ya no se puede modificar ni eliminar. Un error se corrige después con otro documento, como una factura rectificativa.",
  "issue.done": "Emitido como {number}. Su contenido ya no puede cambiar.",
  "issue.rule": "Documentos emitidos",
  "issue.ruleHelp": "Ayuda sobre los documentos emitidos",
  "issue.ruleProse":
    "Para facturas, facturas rectificativas y todo lo que se numera y luego queda fijo. Un documento emitido recibe el número siguiente, sin huecos. Después solo pueden cambiar los campos marcados aquí, y no se puede eliminar. Sus fórmulas conservan su valor.",
  "issue.numberIn": "Número en",
  "issue.never": "los registros no se emiten",
  "issue.dateIn": "fecha en",
  "issue.prefix": "empieza por",
  "issue.digits": "cifras",
  "issue.first": "primer número",
  "issue.open": "Pueden cambiar después",
  "recordPage.copies": "Se copia en uno nuevo",

  "issue.unnumbered": "Borrador",
  // B180 — themes
  "theme.title": "Tema",
  "theme.hint": "El aspecto de esta aplicación, en todos los lugares donde se ve.",
  "theme.choose": "Elegir un tema",
  "theme.close": "Cerrar",
  "theme.build": "Adaptarlo a su gusto",
  "theme.buildClose": "Ocultar las opciones",
  "theme.remove": "Sin tema",
  "theme.onlyYou": "Solo usted lo ve hasta que lo guarde.",
  "theme.save": "Guardar el tema",
  "theme.cancel": "Cancelar",
  "theme.inLight": "En modo claro",
  "theme.inDark": "En modo oscuro",
  "theme.colours": "Colores",
  "theme.main": "Color principal",
  "theme.accent": "Segundo color",
  "theme.page": "Fondo de la página",
  "theme.panel": "Paneles",
  "theme.text": "Texto",
  "theme.readable":
    "Los textos y enlaces se oscurecen donde no se podrían leer. El modo oscuro se calcula a partir de estos colores.",
  "theme.lightened": "Los fondos deben ser claros, así que este se ha aclarado.",
  "theme.borders": "Bordes",
  "theme.border": "Líneas",
  "theme.border.none": "Ninguna",
  "theme.border.light": "Suaves",
  "theme.border.strong": "Marcadas",
  "theme.borderWidth": "Grosor",
  "theme.borderWidth.thin": "Fino",
  "theme.borderWidth.thick": "Grueso",
  "theme.ownBorderColor": "Un color propio",
  "theme.borderColor": "Color de los bordes",
  "theme.shapes": "Formas",
  "theme.corners": "Esquinas",
  "theme.corners.square": "Rectas",
  "theme.corners.slight": "Poco redondeadas",
  "theme.corners.normal": "Normales",
  "theme.corners.round": "Muy redondeadas",
  "theme.depth": "Profundidad",
  "theme.depth.flat": "Plano",
  "theme.depth.soft": "Sombras suaves",
  "theme.depth.deep": "Sombras marcadas",
  "theme.spacing": "Espaciado",
  "theme.spacing.compact": "Compacto",
  "theme.spacing.normal": "Normal",
  "theme.spacing.roomy": "Amplio",
  "theme.letters": "Letras",
  "theme.fontText": "Fuente del texto",
  "theme.fontTitle": "Fuente de los títulos",
  "theme.font.system": "La del lector",
  "theme.font.serif": "Con serifas",
  "theme.font.mono": "Máquina de escribir",
  "theme.size": "Tamaño",
  "theme.size.small": "Pequeño",
  "theme.size.normal": "Normal",
  "theme.size.large": "Grande",
  "theme.sampleTitle": "Clientes",
  "theme.sampleText": "Visita el martes",
  "theme.sampleNote": "Modificado hoy",
  "theme.sampleButton": "Añadir",
  "theme.sampleTag": "Nuevo",
};
