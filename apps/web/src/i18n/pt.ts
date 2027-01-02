import type { TranslationKey } from "./en";

/** Portuguese UI strings. */
export const pt: Partial<Record<TranslationKey, string>> = {
  "shell.signOut": "Terminar sessão",
  "shell.loading": "A carregar…",
  "shell.notifications": "Notificações",
  "shell.markAllRead": "Marcar tudo como lido",
  "shell.noNotifications": "Sem notificações.",

  "auth.signInTitle": "Inicie sessão na sua conta",
  "auth.signUpTitle": "Crie a sua conta",
  "auth.forgotTitle": "Repor a palavra-passe",
  "auth.name": "Nome",
  "auth.email": "E-mail",
  "auth.password": "Palavra-passe (mín. 8 caracteres)",
  "auth.signIn": "Iniciar sessão",
  "auth.signUp": "Criar conta",
  "auth.sendResetLink": "Enviar ligação de reposição",
  "auth.resetSent": "Se essa morada tiver uma conta, a ligação está a caminho.",
  "auth.toSignUp": "Ainda sem conta? Crie uma",
  "auth.toSignIn": "Já tem conta? Inicie sessão",
  "auth.forgotLink": "Esqueceu-se da palavra-passe?",
  "auth.newPasswordTitle": "Escolha uma nova palavra-passe",
  "auth.newPassword": "Nova palavra-passe (mín. 8 caracteres)",
  "auth.setNewPassword": "Guardar nova palavra-passe",
  "auth.resetDone": "A sua palavra-passe foi atualizada. Já pode iniciar sessão.",
  "auth.goToSignIn": "Ir para o início de sessão",
  "auth.invalidResetLink": "Esta ligação é inválida ou está incompleta.",

  "workspaces.title": "Os seus espaços de trabalho",
  "workspaces.newPlaceholder": "Nome do novo espaço",
  "workspaces.create": "Criar",
  "workspaces.welcomeTitle": "Bem-vindo ao Simitless!",
  "workspaces.welcomeBody":
    "Um espaço de trabalho reúne as suas aplicações, os dados e as pessoas com quem os partilha. Crie o seu primeiro espaço para começar — pode renomeá-lo a qualquer momento.",

  "workspace.apps": "aplicações",
  "workspace.settings": "Definições",
  "workspace.noApps": "Ainda sem aplicações — crie uma abaixo.",
  "workspace.searchApps": "Procurar aplicações…",
  "workspace.allLabels": "Todas",
  "workspace.noAppsMatch": "Nenhuma aplicação corresponde.",
  "workspace.newAppPlaceholder": "Nome da nova aplicação",
  "workspace.create": "Criar",

  "members.title": "Membros",
  "members.you": "(você)",
  "members.online": "online",
  "members.offline": "offline",
  "members.leave": "Sair",
  "members.remove": "Remover",
  "members.leaveConfirm": "Sair deste espaço de trabalho?",
  "members.removeConfirm": "Remover {name} do espaço de trabalho?",
  "members.pending": "Convites pendentes",
  "members.revoke": "Revogar",
  "members.invite": "Convidar",
  "members.role.viewer": "leitor",
  "members.role.member": "membro",
  "members.role.admin": "admin",
  "members.role.owner": "proprietário",

  "wsSettings.title": "Definições do espaço de trabalho",
  "wsSettings.general": "Geral",
  "wsSettings.rename": "Renomear",
  "wsSettings.saved": "Guardado.",
  "wsSettings.profile": "Perfil",
  "wsSettings.postalAddress": "Endereço postal principal",
  "wsSettings.website": "Endereço do site",
  "wsSettings.supportContact": "Contacto de apoio",
  "wsSettings.defaultLanguage": "Idioma predefinido",
  "wsSettings.saveProfile": "Guardar perfil",
  "wsSettings.yourRole": "O seu papel:",
  "wsSettings.danger": "Zona de perigo",
  "wsSettings.dangerBody":
    "Eliminar um espaço de trabalho remove definitivamente todas as aplicações, registos e históricos.",
  "wsSettings.delete": "Eliminar este espaço de trabalho",
  "wsSettings.deleteConfirm": "Eliminar mesmo «{name}» e TODOS os dados? Esta ação é irreversível.",
  "wsSettings.notFound": "Espaço de trabalho não encontrado.",

  "account.title": "Definições da conta",
  "account.profile": "Perfil",
  "account.saveName": "Guardar nome",
  "account.nameSaved": "Nome atualizado.",
  "account.email": "E-mail",
  "account.verified": "verificado",
  "account.notVerified": "não verificado",
  "account.resendVerification": "Reenviar e-mail de verificação",
  "account.verificationSent": "E-mail de verificação enviado.",
  "account.changePassword": "Alterar palavra-passe",
  "account.currentPassword": "Palavra-passe atual",
  "account.passwordChanged": "Palavra-passe alterada. As outras sessões foram terminadas.",

  "breadcrumbs.appMenu": "Menu da aplicação",
  "app.dashboards": "Painéis",
  "app.workflows": "Automatizações",
  "app.newTablePlaceholder": "Nome do novo tipo de dados",
  "app.addTable": "Adicionar tipo de dados",
  "app.noTables": "Ainda sem tipos de dados — adicione um para definir os seus dados.",
  "app.schema": "Esquema",
  "app.import": "Importar",
  "app.export": "Exportar CSV",

  // M60 P1: notebook pages
  "app.pages": "Páginas",
  "app.newPage": "Nova página",
  "app.noPages": "Ainda não há páginas.",
  "page.title": "Título",
  "page.untitled": "Sem título",
  "page.body": "Conteúdo",
  "page.addSubpage": "+ Adicionar subpágina",
  "page.subpages": "Subpáginas",
  "page.delete": "Excluir página",
  "page.deleteConfirm": "Excluir esta página e suas subpáginas?",
  "page.back": "Voltar ao app",

  "entry.edit": "Editar",
  "entry.cancelEdit": "Cancelar edição",
  "entry.delete": "Eliminar",
  "entry.save": "Guardar",
  "entry.cancel": "Cancelar",
  "entry.history": "Histórico",
  "entry.noHistory": "Sem alterações registadas.",
  "entry.restore": "Restaurar esta versão",
  "entry.referencedBy": "Referenciado por",
  "entry.noFields": "Sem campos.",
  "entry.notFound": "Registo não encontrado.",
  "entry.lockWarning":
    "Outra pessoa está a editar este registo neste momento — guardar pode sobrescrever as alterações dela.",
  "entry.duplicate": "Duplicar",
  "entry.close": "Fechar",
  "entry.fullScreen": "Ecrã inteiro",

  "tour.title": "Visita rápida",
  "tour.step1": "As tabelas e os campos vivem no painel Esquema — desenhe aí os seus dados.",
  "tour.step2": "Os registos aparecem ao centro: adicione, pesquise, filtre e mude de vista.",
  "tour.step3": "Os painéis mostram os seus dados; as automatizações põem-nos a trabalhar.",
  "tour.step4": "Convide colegas a partir da página do espaço — os papéis controlam as permissões.",
  "tour.done": "Entendido",

  "theme.toggle": "Tema",
  "theme.light": "Claro",
  "theme.dark": "Escuro",
  "theme.system": "Sistema",
  "lang.label": "Idioma",
  "lang.suggest": "Continuar em {language}?",
  "lang.switch": "Mudar",
  "lang.keep": "Não, obrigado",

  // Anonymous accounts (M31)
  "auth.tryAnonymous": "Experimente sem conta",
  "auth.acceptTermsPrefix": "Aceito os",
  "auth.termsOfService": "Termos de Serviço",
  "auth.andThe": "e a",
  "auth.privacyPolicy": "Política de Privacidade",
  "account.claimTitle": "Reivindique a sua conta",
  "account.claimBody":
    "Está a usar uma conta de convidado. Adicione um e-mail e uma palavra-passe para manter os seus dados e iniciar sessão em qualquer lugar.",
  "account.claim": "Criar a minha conta",

  // AI assistant (M35)
  "ai.buildTitle": "Construir com IA",
  "ai.promptPlaceholder": "Descreva a aplicação de que precisa — tabelas, campos, relações…",
  "ai.generate": "Gerar",
  "ai.generating": "A pensar…",
  "ai.previewTitle": "Aplicação proposta",
  "ai.previewHint": "nada é criado ainda — reveja primeiro o esquema",
  "ai.create": "Criar esta aplicação",
  "ai.discard": "Descartar",
  "ai.notConfigured": "A IA não está configurada para este espaço de trabalho.",
  "ai.configureLink": "Configure um fornecedor nas definições do espaço.",
  "ai.askTitle": "Perguntar à IA",
  "ai.askPlaceholder": "Faça uma pergunta sobre os registos desta tabela…",
  "ai.askButton": "Perguntar",
  "ai.askRecords": "Com base nos {count} registos mais recentes.",
  "ai.tierFree": "Respondido pelo modelo gratuito.",
  "ai.tierDegraded": "A quota de IA de hoje esgotou — esta resposta veio do modelo gratuito.",
  "ai.fields": "campos",
  "ai.settingsTitle": "Fornecedor de IA",
  "ai.provider": "Fornecedor",
  "ai.model": "Modelo",
  "ai.baseUrl": "URL do ponto de acesso",
  "ai.apiKey": "Chave API (em branco mantém a guardada)",
  "ai.save": "Guardar",
  "ai.clear": "Remover configuração",
  "ai.configured": "Configurado: {provider} — {model}",
  "ai.fromPlatform":
    "A IA é fornecida por esta plataforma ({model}) — nada a configurar. Adicione a sua própria chave abaixo para usar o seu fornecedor e faturação.",

  // Builder AI (M36)
  "ai.suggestFields": "Sugerir campos",
  "ai.suggestNone": "Sem sugestões novas.",
  "ai.add": "Adicionar",
  "ai.formulaTitle": "Fórmula a partir de uma descrição",
  "ai.formulaPlaceholder": "p. ex. preço com IVA de 20 %, arredondado a 2 casas",
  "ai.formulaFieldName": "Nome do novo campo",
  "ai.addCalculation": "Adicionar campo de cálculo",
  "ai.suggestMapping": "Sugerir correspondência",
  "ai.draftTitle": "Rascunhar um fluxo com IA",
  "ai.draftPlaceholder": "p. ex. quando um registo é criado, enviá-lo ao meu webhook",
  "ai.draftButton": "Rascunhar",
  "ai.draftCreated": "Rascunho criado desativado — reveja-o e ative-o.",

  // Global search (M42)
  "search.title": "Pesquisar",
  "search.placeholder": "Pesquisar aplicações, tabelas e registos…",
  "search.noResults": "Sem resultados.",
  "search.hint": "Escreva pelo menos 2 caracteres.",

  // UX shell (M43)
  "app.tables": "Tipos de dados",
  "app.appMenu": "Aplicação",
  "app.documents": "Documentos",
  "app.email": "E-mail",
  "app.exportZip": "Exportar (.zip)",
  "app.terms": "Termos e condições",
  "app.dataLicence": "Licença de dados",

  // App main views (M44)
  "app.home": "Início",

  // SaaS consent (B33)
  "terms.updated": "Os nossos termos foram atualizados.",
  "terms.review": "Rever os termos",
  "terms.accept": "Aceitar",

  // Research consent (M37 phase 0)
  "research.title": "Investigação e melhoria",
  "research.consent": "Ajudar a melhorar as sugestões de aplicações",
  "research.consentHint":
    "Partilha a estrutura do que constrói — nomes de tipos e campos, e como se ligam — nunca os dados que contêm.",
  "research.accountHint":
    "Aplica-se aos espaços de trabalho que criar a partir de agora; os existentes mantêm a sua própria definição.",
  "research.unanswered": "Ainda não respondeu a isto.",
  "research.workspaceConsent": "Contribuir com a estrutura deste espaço de trabalho",
  "research.withdrawHint":
    "Desativar interrompe a recolha e apaga o que este espaço de trabalho já contribuiu.",

  // Simitless v1 import (COMMERCIAL.md §2bis win-back)
  "importV1.button": "Importar da v1",
  "importV1.working": "A importar…",
  "importV1.done": "Importados {tables} tabela(s), {fields} campo(s) e {records} registo(s).",
  "importV1.notCarried": "O que não veio junto:",

  // Guest hand-over link (B38)
  "claim.title": "Assumir este trabalho",
  "claim.explainer":
    "Um assistente criou isto para si. Passa para a sua conta quando o aceitar; nada é partilhado de volta.",
  "claim.accept": "Adicionar à minha conta",
  "claim.signInFirst": "Inicie sessão ou crie uma conta abaixo para o aceitar.",

  // Runtime-installed plugins (B42)
  "plugins.title": "Extensões",
  "plugins.hint":
    "As extensões acrescentam vistas adicionais criadas por terceiros. As suas páginas correm no navegador de cada membro, numa sandbox, e só veem os registos que o membro já pode consultar — instale apenas fontes em que confia.",
  "plugins.empty": "Nenhuma extensão instalada.",
  "plugins.install": "Instalar",
  "plugins.uninstall": "Desinstalar",
  "plugins.fetchFailed": "Não foi possível obter o manifesto: {error}",
  "plugins.viewMissing": "Esta vista vem de uma extensão que já não está instalada.",

  // Self-host SSO sign-in (B6)
  "auth.continueWithSso": "Continuar com {name}",

  // Presence stack — who else is on this screen (#12 P2)
  "presence.here": "Aqui agora: {names}",
  "presence.someone": "Outra pessoa",

  // Force-released field claims (B47)
  "locks.revoked": "libertado por um administrador",
  "locks.revokedDraft":
    "A sua alteração não guardada em {fields} foi descartada: um administrador libertou o campo para que outra pessoa o pudesse editar.",
  "locks.title": "Quem está a trabalhar",
  "locks.hint":
    "Campos atualmente retidos por editores. Libertar um descarta a alteração não guardada de quem o retém — use-o quando um formulário deixado aberto está a bloquear outras pessoas.",
  "locks.none": "Ninguém está a reter um campo neste momento.",
  "locks.release": "Libertar",
  "locks.expiresIn": "expira em {seconds}s",

  // Who is working — the admin's live editing view (B47)
  "locks.onTable": "em {table}",
  "locks.onRecord": "num registo em {table}",
  "locks.releaseConfirm":
    "Libertar {field}? Qualquer alteração não guardada que {name} tenha feito nesse campo será descartada.",

  // Runtime plugins P2 — writes, widgets and the curated catalogue (B42 P2)
  "plugins.writes": "edita registos",
  "plugins.catalogue": "Disponíveis para instalar",
  "plugins.choose": "Escolher",
  "plugins.installed": "Instalado",
  "plugins.about": "Saber mais",

  // SCIM directory provisioning (B6 P2)
  "scim.title": "Aprovisionamento por diretório (SCIM)",
  "scim.hint":
    "Deixe o seu diretório adicionar e remover membros deste espaço automaticamente. Remover alguém no diretório termina a adesão aqui — não a conta, que pode pertencer a outros espaços.",
  "scim.endpoint": "Dê este URL ao seu diretório:",
  "scim.empty": "Ainda não há ligação de diretório.",
  "scim.namePlaceholder": "Nome da ligação (p. ex. Entra, Okta)",
  "scim.create": "Criar token",
  "scim.tokenOnce":
    "Token para {name}. Esta é a única vez que é mostrado — copie-o agora para o seu diretório.",
  "scim.provisionsAs": "adiciona pessoas como {role}",
  "scim.lastUsed": "usado pela última vez {when}",
  "scim.neverUsed": "ainda não usado",
  "scim.revoke": "Revogar",
  "scim.revokeConfirm":
    "Revogar {name}? O seu diretório deixará de poder adicionar ou remover membros, e os membros atuais mantêm-se.",

  // The data surface: perspectives, filters, view chrome (B48 P1)
  "data.perspectiveLoad": "Carregar esta perspetiva",
  "data.perspectiveSaveInto":
    "Mudar o nome e guardar os filtros, a ordenação e a vista atuais nesta perspetiva",
  "data.perspectiveDefault": "Perspetiva predefinida",
  "data.perspectiveMakeDefault": "Tornar predefinida para todos",
  "data.perspectiveSharedClickPrivate": "Partilhada com o espaço — clique para a tornar privada",
  "data.perspectiveShare": "Partilhar com todos no espaço",
  "data.perspectivePublicLink": "Ligação pública só de leitura (qualquer pessoa com a ligação)",
  "data.perspectiveDelete": "Eliminar perspetiva",
  "data.perspectiveMenu": "Perspetivas — vistas guardadas destes dados",
  "data.perspectiveLabel": "Perspetiva",
  "data.perspectiveNamePrompt": "Dê um nome a esta perspetiva:",
  "data.displayAs": "Mostrar como",
  "data.viewTable": "Tabela",
  "data.filterMenu": "Filtrar — condições E/OU aninhadas",
  "data.filterClear": "Limpar todos os filtros",
  "data.issuesTitle": "Registos com um valor que o seu campo já não aceita",
  "data.issuesOnly": "Mostrar apenas estes registos",
  "data.issuesStopOnly": "Deixar de mostrar apenas os registos com este problema",
  "data.fieldsSettings": "Campos, definições e direitos de acesso",
  "data.statsPanels": "Painéis de estatísticas",
  "data.importExport": "Importar / exportar dados",
  "data.recalculate": "Recalcular todos os campos calculados deste tipo de dados",
  "data.sharedView": "Vista partilhada",

  // The records table: paging, sorting, columns, inline editing (B48 P1)
  "data.clickToEdit": "Clique para editar no lugar",
  "data.codePlaceholder": "Código…",
  "data.findByCode": "Encontrar um registo pelo seu código",
  "data.columnOptions": "Opções da coluna",
  "data.systemColumn": "Coluna do sistema",
  "data.pageFirst": "Primeira página",
  "data.pagePrevious": "Página anterior",
  "data.pageNext": "Página seguinte",
  "data.pageLast": "Última página",
  "data.pageNumber": "Número da página",
  "data.rowsPerPage": "Linhas por página",
  "data.searchPlaceholder": "Procurar…",
  "data.groupBy": "Agrupar linhas por um campo",
  "data.groupNone": "Sem agrupamento",
  "data.toggleColumns": "Mostrar / ocultar colunas",
  "data.sortBy": "Ordenar por:",
  "data.sortToggleDirection": "Inverter o sentido",
  "data.sortRemove": "Remover",
  "data.sortAdd": "Adicionar um campo de ordenação",
  "data.sortAddOption": "＋ adicionar ordenação…",
  "data.editRowInPlace": "Editar os campos desta linha no lugar, sem abrir o registo",
  "data.noFieldsYet": "Esta tabela ainda não tem campos.",
  "data.addFirstField": "Adicionar o primeiro campo",
  "data.needsSchemaAccess":
    "Alguém com acesso ao esquema precisa de adicionar um antes de poderem entrar dados.",

  // The data surface, text nodes: perspective menu, issues dropdown, stats line (B48 P1)
  "data.perspectivesYours": "As suas perspetivas",
  "data.perspectivesNoneYet": "Ainda nenhuma — guarde a vista atual abaixo.",
  "data.perspectivesShared": "Partilhadas com o espaço",
  "data.perspectiveSaveCurrent": "Guardar a atual como perspetiva…",
  "data.perspectiveDeleteConfirm": "Eliminar a perspetiva “{name}”?",
  "data.clearFilters": "Limpar os filtros",
  "data.filter": "Filtrar",
  "data.issuesHeading": "Valores que o seu campo já não aceita",
  "data.issuesRecordCount": "{count} registo(s)",
  "data.issuesPartial": "Contados nos primeiros {scanned} registos — pode haver mais.",
  "data.exportAs": "Exportar {label}",
  "data.importFrom": "Importar {label}",
  "data.recalculating": "A recalcular…",
  "data.recalculateProgress": "{updated}/{scanned} atualizados",
  "data.recalculateAction": "Recalcular",
  "data.newEntry": "Novo registo",
  "data.publicLink": "Ligação pública:",
  "data.copy": "Copiar",
  "data.revoke": "Revogar",
  "data.statsDescribingOne": "A descrever o 1 registo selecionado.",
  "data.statsDescribingMany": "A descrever os {count} registos selecionados.",
  "data.statsDescribingPartial":
    "A descrever {count} dos {total} registos selecionados — os restantes estão noutras páginas.",
  "data.statsDescribeAll": "Descrever todos",
  "data.statsNone": "Não há campos com estatísticas neste tipo de dados.",

  // The records table, remainder: column menu, columns dropdown, row actions, paging counts (B48 P1)
  "data.someoneElse": "Outra pessoa",
  "data.noMatch": "Sem correspondência",
  "data.save": "Guardar",
  "data.cancel": "Cancelar",
  "data.metaCreated": "Criado",
  "data.metaModified": "Modificado",
  "data.sortAscending": "Ordenar ascendente",
  "data.sortDescending": "Ordenar descendente",
  "data.sortClear": "Limpar a ordenação",
  "data.ungroup": "Desagrupar",
  "data.groupByThisField": "Agrupar por este campo",
  "data.hideColumn": "Ocultar a coluna",
  "data.editField": "Editar o campo",
  "data.countResult": "resultado",
  "data.countResults": "resultados",
  "data.countRecord": "registo",
  "data.countRecords": "registos",
  "data.pagePrefix": "Página",
  "data.pageOfTotal": "de {total}",
  "data.rowOnPageSelected": "A 1 linha desta página está selecionada.",
  "data.rowsOnPageSelected": "As {count} linhas desta página estão selecionadas.",
  "data.selectAllMatchingOne": "Selecionar o 1 registo correspondente",
  "data.selectAllMatching": "Selecionar todos os {total} registos correspondentes",
  "data.selectAllCapped": "(limitado aos primeiros {cap})",
  "data.search": "Procurar",
  "data.groupByField": "Agrupar por {name}",
  "data.columns": "Colunas",
  "data.columnsHidden": "{count} ocultas",
  "data.columnsData": "Dados",
  "data.columnsMetadata": "Metadados",
  "data.columnsAll": "Todas",
  "data.columnsNone": "Nenhuma",
  "data.showRows": "Mostrar",
  "data.perPage": "por página",
  "data.sortClearAll": "limpar",
  "data.openRecord": "Abrir",
  "data.viewRecord": "Ver",
  "data.editRecord": "Editar",
  "data.quickEdit": "Edição rápida",
  "data.formAccordion": "Formulário",
  "data.formAccordionTitle":
    "Abrir o formulário completo num acordeão sob esta linha — todos os campos, em contexto",
  "data.deleteRecord": "Eliminar",
  "data.noResultsFor": "Sem resultados para “{query}”.",
  "data.noEntriesYet": "Ainda não há registos.",

  // The record-id metadata column header (B48 P1)
  "data.metaId": "ID",

  // SchemaPanel HelpTip labels (B48 P2)
  "schema.helpSyncSchedule": "Ajuda sobre o agendamento de sincronização",
  "schema.helpConnectorMatch": "Ajuda sobre o campo de correspondência do conector",
  "schema.helpDeliveryMatch": "Ajuda sobre o campo de correspondência da entrega",
  "schema.helpCommaDecimals": "Ajuda sobre as decimais com vírgula",
  "schema.helpNumberBase": "Ajuda sobre a base numérica",
  "schema.helpListSeparator": "Ajuda sobre o separador de lista",
  "schema.helpCreateLink": "Ajuda sobre a ligação pública de criação",
  "schema.helpReadOnly": "Ajuda sobre só de leitura",
  "schema.helpHelperField": "Ajuda sobre os campos auxiliares",
  "schema.helpIndexing": "Ajuda sobre a indexação",
  "schema.helpInlineEdit": "Ajuda sobre a edição no lugar",
  "schema.helpFieldEditor": "Ajuda sobre o editor do campo",
  "schema.helpTranslatable": "Ajuda sobre os campos traduzíveis",
  "schema.helpValuePattern": "Ajuda sobre o padrão do valor",
  "schema.helpPortalVisibility": "Ajuda sobre a visibilidade no portal",
  "schema.helpClosedPeriods": "Ajuda sobre os períodos fechados",
  "schema.helpRecordLabel": "Ajuda sobre a etiqueta do registo",
  "schema.helpRecordColour": "Ajuda sobre a cor do registo",

  // SchemaPanel HelpTip prose (B48 P2)
  "schema.proseSyncSchedule":
    "Sincronizar automaticamente com este agendamento, escrito como cron — {example} para de hora a hora. Em branco significa apenas manual.",
  "schema.proseConnectorMatch":
    "Uma linha sincronizada cujo valor aqui já existe atualiza esse registo em vez de inserir outro.",
  "schema.proseDeliveryMatch":
    "Uma entrega cujo valor aqui já existe atualiza esse registo em vez de criar outro. Só podem ser escolhidos os campos que mapear acima.",
  "schema.proseCommaDecimals":
    "Tratar a vírgula como separador decimal, para que “1 234,56” se converta em 1234.56.",
  "schema.proseNumberBase":
    "Interpretar os números inteiros nesta base (2–36) — 16 para hexadecimal, 2 para binário. Em branco significa decimal.",
  "schema.proseListSeparator": "Dividir os itens da lista por esta cadeia em vez de por vírgulas.",
  "schema.proseCreateLink":
    "Um URL secreto que qualquer pessoa pode usar para submeter um registo a esta tabela — sem conta e sem acesso ao resto da aplicação.",
  "schema.proseReadOnly":
    "Ninguém pode alterar os valores após a criação — nem os administradores. Para dados geridos por máquina ou de escrita única.",
  "schema.proseHelperFieldA":
    "Mantém o valor e oculta o campo: fora do formulário, fora da lista de colunas. Para as peças de trabalho de um cálculo — um subtotal de que uma fórmula precisa, um código que uma importação transporta.",
  "schema.proseHelperFieldStrong": "Não é uma definição de privacidade",
  "schema.proseHelperFieldB":
    ": o valor continua a constar nas exportações e na API. Para o ocultar das pessoas, defina antes a permissão de leitura do campo.",
  "schema.proseIndexing":
    "Manter um índice neste campo para que filtrar e ordenar continuem rápidos à medida que a tabela cresce. Construído em segundo plano; pode continuar a trabalhar.",
  "schema.proseInlineEdit":
    "Editar o valor deste campo diretamente na tabela clicando na sua célula (edição no lugar do sistema anterior). Não é oferecido em campos só de leitura ou calculados.",
  "schema.proseFieldEditor":
    "Que controlo as pessoas usam para preencher este campo. O editor de uma extensão altera apenas isso — o que fica guardado continua a ser o valor próprio deste tipo de campo, validado da mesma forma e legível por exportações, fórmulas e pela API, esteja a extensão instalada ou não.",
  "schema.proseTranslatable":
    "Os registos podem conter traduções deste campo nos idiomas de conteúdo da aplicação (M58); o valor guardado permanece no idioma predefinido.",
  "schema.proseValuePattern":
    "Os valores têm de corresponder a esta expressão regular, verificada enquanto escreve e de novo ao guardar o registo.",
  "schema.prosePortalVisibility":
    "Os utilizadores externos do portal — pessoas sem lugar neste espaço — podem submeter registos aqui e ver os que submeteram, nada mais.",
  "schema.proseClosedPeriods":
    "Os registos datados no dia de fecho ou antes ficam assentes: sem edições, sem eliminações e sem nada de novo datado dentro do período — as linhas das subtabelas assentam com o seu registo pai. Fechar um mês é mover o dia para a frente; reabrir é movê-lo para trás, e ambos ficam no histórico de configuração da aplicação.",
  "schema.proseRecordLabel":
    "Os campos que compõem a etiqueta de apresentação de cada registo — em todo o lado onde um registo é nomeado em vez de mostrado por inteiro. Clique neles pela ordem em que quer que sejam lidos.",
  "schema.proseRecordColour":
    "O campo cujo valor tinge cada registo onde uma vista mostra cor — o contorno de um mosaico de pasta, por exemplo. Ou um campo de cor, ou qualquer campo de opções que tenha cores definidas nas suas opções (“bloqueado” é vermelho). Lido do campo sempre que é mostrado, pelo que alterar o campo altera a cor de imediato.",

  // SchemaPanel controls, part 1: field row, flags, actions (B48 P2)
  "schema.dataType": "Tipo de dados",
  "schema.rename": "Mudar o nome",
  "schema.fieldName": "Nome do campo",
  "schema.required": "obrigatório",
  "schema.unique": "único",
  "schema.readOnly": "só de leitura",
  "schema.helperField": "campo auxiliar",
  "schema.indexed": "indexado",
  "schema.inlineEdit": "edição no lugar",
  "schema.builtInEditor": "editor incorporado",
  "schema.translatable": "traduzível",
  "schema.editableBy": "editável por",
  "schema.visibleTo": "visível para",
  "schema.viewableBy": "visualizável por",
  "schema.save": "Guardar",
  "schema.cancel": "Cancelar",
  "schema.delete": "Eliminar",
  "schema.addField": "Adicionar campo",
  "schema.editFieldTitle": "Editar as definições e o acesso deste campo",
  "schema.uniqueValues": "valores únicos",
  "schema.requiredConditionally": "obrigatório, condicionalmente",
  "schema.roleRestricted": "campo restrito por função",
  "schema.valuePatternPlaceholder": "padrão (regex)",
  "schema.defaultPlaceholder": "predefinição",
  "schema.prefillsNewRecords": "Pré-preenche os registos novos",
  "schema.strandedWarning":
    "⚠ Guardar isto deixaria {count}{more} registo(s) com um valor que este campo já não aceitaria — por exemplo “{sample}”. Nada é eliminado: ficam, sinalizados, e aparecem na lista de problemas da tabela.",
  "schema.subTypes": "Subtipos",
  "schema.noSubTypes": "Nenhum — os registos de um subtipo vivem dentro de um registo pai.",
  "schema.addSubType": "Adicionar subtipo",
  "schema.newSubTypeName": "Nome do novo subtipo",

  // SchemaPanel controls, part 2: type settings, connectors, links (B48 P2)
  "schema.colour": "cor",
  "schema.reset": "repor",
  "schema.pageSize": "tamanho da página",
  "schema.hideDisplayOnly": "Ocultar (apenas apresentação — não é controlo de acesso)",
  "schema.recordOpening": "Abertura de registos (editor de pop-up do sistema anterior)",
  "schema.opensAs": "abre como",
  "schema.popupMode": "modo de pop-up",
  "schema.popupWidth": "largura do pop-up",
  "schema.hideOnRecordView": "Ocultar na vista do registo (pop-up ou página inteira)",
  "schema.showAsTab": "mostrar como separador no registo pai (em vez de uma secção empilhada)",
  "schema.membersSeeOwn": "os membros veem apenas os seus próprios registos",
  "schema.membersEditOwn": "os membros editam apenas os seus próprios registos",
  "schema.portalVisible": "visível no portal (utilizadores externos)",
  "schema.closedPeriod": "Período fechado",
  "schema.closedThrough": "fechado até",
  "schema.recordsPerParent": "Registos por pai (restrições de objeto do sistema anterior)",
  "schema.childCountHint":
    "“No máximo” recusa o registo que o excederia; “no mínimo” recusa a eliminação que ficaria abaixo — um pai não tem filhos quando é criado, por isso um mínimo só pode ser imposto na descida.",
  "schema.recordLabel": "Etiqueta do registo",
  "schema.recordLabelHint":
    "Escolha os campos (por ordem) que nomeiam cada registo em todo o lado — relações, pesquisa, migalhas. Não definido = automático (primeiro campo de texto com valor).",
  "schema.recordColour": "Cor do registo",
  "schema.noColourSources":
    "Adicione um campo de cor a esta tabela, ou defina cores nas opções de um campo de opções, para usar isto.",
  "schema.dataLicence": "Licença de dados",
  "schema.overrideForTable": "Substituir para esta tabela",
  "schema.dataConnectors": "Conectores de dados",
  "schema.connectorsHint":
    "Trazer linhas de uma fonte externa para esta tabela. As colunas de origem são mapeadas para campos pelo nome. Um campo de correspondência transforma uma sincronização repetida do mesmo valor numa atualização em vez de uma linha nova; um agendamento sincroniza automaticamente em vez de apenas a pedido.",
  "schema.syncNow": "Sincronizar agora",
  "schema.addConnector": "Adicionar conector",
  "schema.matchOn": "corresponder por",
  "schema.syncSchedulePlaceholder": "cron (desligado)",
  "schema.syncSchedule": "Agendamento de sincronização",
  "schema.matchField": "Campo de correspondência",
  "schema.deliveryMatchField": "Campo de correspondência da entrega",
  "schema.inboundWebhook": "Webhook de entrada",
  "schema.webhookHint":
    "Um URL para o qual um sistema externo (n8n, Zapier, Stripe…) envia JSON por POST, criando ou atualizando um registo aqui — sem conta, sem formulário.",
  "schema.incomingKeyPlaceholder": "chave JSON de entrada (customer.email)",
  "schema.revoke": "revogar",
  "schema.rotate": "rodar",
  "schema.mintNewSecret": "Gerar um segredo novo — a ligação antiga deixa de funcionar",
  "schema.publicCreateLink": "Ligação pública de criação",
  "schema.createLink": "Criar ligação",
  "schema.portalUsersSee": "os utilizadores do portal veem",
  "schema.acceptSubmissions": "aceitar submissões",
  "schema.remove": "remover",
  "schema.valuePlaceholder": "valor",
  "schema.valueOrMePlaceholder": "valor ou {{me.email}}",
  "schema.optionLabelsIn": "etiquetas das opções em",
  "schema.saveLabels": "Guardar etiquetas",
  "schema.changeKindTo": "mudar o tipo para",
  "schema.commaDecimals": "decimais com vírgula",
  "schema.radixPlaceholder": "base",
  "schema.numberBase": "Base numérica",
  "schema.separatorPlaceholder": "separador",
  "schema.listSeparator": "Separador de lista",
  "schema.previewConversion": "Pré-visualizar a conversão",

  // The value-pattern input's accessible name (B48 P2)
  "schema.valuePatternLabel": "Padrão do valor",

  // SchemaPanel stragglers: match-on option, portal rule hint, add rule (B48 P2)
  "schema.matchOnField": "corresponder por {name}",
  "schema.addRule": "＋ adicionar regra",
  "schema.portalRulesA":
    "As regras combinam-se com E. Os valores podem referenciar a pessoa com sessão iniciada:",
  "schema.portalRulesB": "A configuração clássica: um campo de e-mail que",
  "schema.portalRulesEquals": "é igual a",
  "schema.portalRulesC":
    "mostra a cada cliente as linhas que um criador arquivou sob o seu endereço.",

  // The inline save link on the connector schedule (B48 P2)
  "schema.saveLower": "guardar",

  // B52 — the visitor surfaces: public create form, shared view, published page, invitation link
  "createLink.title": "Novo: {table}",
  "createLink.intro":
    "Preencha o formulário abaixo — o seu envio vai diretamente para a área de trabalho.",
  "createLink.thanks": "Obrigado — o seu envio foi registado.",
  "createLink.again": "Enviar outro",
  "createLink.loading": "A carregar…",
  "createLink.gone":
    "Este formulário não está disponível. A ligação pode ter sido revogada ou o endereço pode estar incompleto.",
  "share.loading": "A carregar…",
  "share.poweredBy": "Fornecido por Simitless",
  "share.readOnly": "{table} · apenas leitura",
  "share.noEntries": "Sem registos.",
  "share.viewGone":
    "Esta vista não está disponível. A publicação pode ter sido retirada ou o endereço pode estar incompleto.",
  "share.pageGone":
    "Esta página não está disponível. A publicação pode ter sido retirada ou o endereço pode estar incompleto.",
  "invite.loading": "A carregar o convite…",
  "invite.join": "Juntar-se a {workspace}",
  "invite.asRole": "Foi convidado como {role}.",
  "invite.accept": "Aceitar o convite",
  "invite.needsAccount": "Inicie sessão ou crie uma conta abaixo para o aceitar.",
  "invite.spentAccepted":
    "Este convite já foi utilizado. Inicie sessão e deverá encontrar a área de trabalho à sua espera.",
  "invite.spentDeclined": "Este convite foi recusado. Peça um novo a quem o enviou.",
  "invite.spentExpired": "Este convite expirou. Peça um novo a quem o enviou.",
  "invite.unknown": "Esta ligação de convite não é válida. Peça uma nova a quem a enviou.",

  // B52 — the app portal, as an external end user meets it
  "portal.loading": "A carregar…",
  "portal.pages": "Páginas",
  "portal.allPages": "← Todas as páginas",
  "portal.checkInbox": "Verifique a sua caixa de entrada",
  "portal.checkInboxBody":
    "Se {email} puder ser usado aqui, enviámos-lhe uma ligação. Siga a ligação para iniciar sessão.",
  "portal.backToLogin": "Voltar ao início de sessão",
  "portal.signInOrCreate": "Inicie sessão ou crie uma conta para começar.",
  "portal.signInOnly": "Inicie sessão para continuar.",
  "portal.createAccount": "Criar conta",
  "portal.logIn": "Iniciar sessão",
  "portal.logOut": "Terminar sessão",
  "portal.yourName": "O seu nome",
  "portal.email": "E-mail",
  "portal.password": "Palavra-passe (8+ caracteres)",
  "portal.emailMeALink": "Enviem-me uma ligação por e-mail",
  "portal.noPassword": "Sem palavra-passe? Enviem-me antes uma ligação de acesso",
  "portal.usePassword": "Usar antes uma palavra-passe",
  "portal.submit": "Enviar",
  "portal.save": "Guardar",
  "portal.cancel": "Cancelar",
  "portal.edit": "Editar",
  "portal.emptyOwn": "Ainda não adicionou nada.",
  "portal.emptyAll": "Ainda não há nada aqui.",
  "portal.verifyTitle": "Verifique o seu endereço de e-mail.",
  "portal.verifyBody":
    "Enviámos uma ligação de verificação para a sua caixa de entrada. Assim que a confirmar, os seus registos aparecerão aqui.",
  "portal.noTables": "Este portal ainda não tem tipos de dados.",
  "portal.unavailable":
    "Este portal não está disponível. A ligação pode ter sido retirada ou o endereço pode estar incompleto.",

  // B52 — an open app and its auto-composed terms, as a visitor reads them
  "openApp.loading": "A carregar…",
  "openApp.poweredBy": "Fornecido por Simitless",
  "openApp.openApp": "Abrir a aplicação →",
  "openApp.protected": "Esta aplicação está protegida",
  "openApp.passphrase": "Frase-passe",
  "openApp.open": "Abrir",
  "openApp.introduceYourself": "Quem publica esta aplicação pede aos visitantes que se apresentem.",
  "openApp.captureName": "Nome",
  "openApp.captureEmail": "E-mail",
  "openApp.capturePhone": "Telefone",
  "openApp.continue": "Continuar",
  "openApp.requestJoin": "Pedir para se juntar a esta área de trabalho",
  "openApp.joinSent": "Pedido enviado — será analisado por quem administra.",
  "openApp.signInToRequest": "Inicie sessão para pedir acesso",
  "openApp.contentLanguage": "Idioma do conteúdo",
  "openApp.langDefault": "predefinido",
  "openApp.submitEntry": "+ Enviar um registo",
  "openApp.entryRecorded": "Obrigado — o seu registo foi guardado.",
  "openApp.noRecords": "Ainda não há registos.",
  "openApp.footer": "Vista pública apenas de leitura · fornecido por Simitless ·",
  "openApp.termsLink": "Termos e licença de dados",
  "legal.publicOnly": "Esta página só está disponível para aplicações públicas.",
  "legal.title": "Condições de utilização e licença de dados",
  "legal.composedA": "Composto automaticamente a partir do que",
  "legal.composedB": " declara.",
  "legal.theApp": "A aplicação",
  "legal.noDescription": "(ainda sem descrição definida)",
  "legal.operator": "Operador",
  "legal.aWorkspace": "Uma área de trabalho Simitless",
  "legal.administeredBy": ", administrado por {name}",
  "legal.contactOperator": ". Contacte o operador através da própria aplicação.",
  "legal.access": "Acesso",
  "legal.publiclyReadable": "Esta aplicação é de leitura pública.",
  "legal.visitorsMaySubmit":
    "Os visitantes também podem enviar novos registos; os envios passam pela estrutura de dados do operador e podem ser moderados ou removidos.",
  "legal.membersOnlyWrite":
    "Só os membros da área de trabalho podem adicionar ou alterar registos.",
  "legal.dataLicence": "Licença de dados",
  "legal.providedUnder": "Os dados publicados aqui são disponibilizados sob",
  "legal.attribution": "É obrigatória a atribuição.",
  "legal.noCommercial": "A utilização comercial não é permitida.",
  "legal.noModified": "A redistribuição modificada não é permitida.",
  "legal.shareAlike": "Os dados derivados têm de manter a mesma licença.",
  "legal.noLicence":
    "Não está definida qualquer licença de dados explícita — todos os direitos reservados ao operador, salvo indicação em contrário.",
  "legal.operatorTerms": "Condições do operador",
  "legal.additionalTerms": "O operador publica condições adicionais:",
  "legal.platform": "Plataforma",
  "legal.hosted":
    "Alojado na Simitless. A plataforma armazena os dados em nome do operador e não reivindica direitos sobre eles.",

  // M43 item 7 — the global nav drawer on small screens
  "shell.menu": "Menu",
  "shell.closeMenu": "Fechar o menu",
  // #12 last item - the presence stack says where each person is, not only that they are here
  "presence.inField": "{name} (em {field})",
  "presence.reading": "{name} (a ler)",

  // M43 item 8 - the per-type default view picker in the schema panel
  "schema.defaultView": "Vista predefinida",

  // M48 - GDPR self-service export and erasure on the portal page
  "portal.yourData": "Os seus dados",
  "portal.download": "Descarregar uma cópia",
  "portal.eraseMe": "Remover o meu acesso",
  "portal.eraseConfirm":
    "Remover o seu acesso a esta aplicação? Os registos que submeteu permanecem com o proprietário da aplicação, já sem ligação à sua conta.",

  // M48 - the portal org roster an org admin sees
  "portal.orgPeople": "Pessoas em {org}",
  "portal.orgAdmin": "administrador",

  // Two-factor authentication: the sign-in challenge and the account section that enrols, arms and disables it.
  "auth.twoFactorTitle": "Introduza o código de seis dígitos da sua aplicação de autenticação.",
  "auth.twoFactorCode": "Código de seis dígitos",
  "auth.twoFactorVerify": "Verificar",
  "auth.twoFactorHint": "Perdeu o telemóvel? Introduza antes um dos seus códigos de recuperação.",
  "auth.twoFactorBad": "Esse código não foi aceite.",
  "account.twoFactor": "Autenticação em dois passos",
  "account.twoFactorBody":
    "Pedir um código da sua aplicação de autenticação além da palavra-passe ao iniciar sessão.",
  "account.twoFactorEnabled": "A autenticação em dois passos está ativada.",
  "account.twoFactorTurnOn": "Ativar dois passos",
  "account.twoFactorTurnOff": "Desativar dois passos",
  "account.twoFactorScan":
    "Leia isto na sua aplicação de autenticação, ou cole lá o endereço, e confirme com o código que aparecer.",
  "account.twoFactorCode": "Código de seis dígitos",
  "account.twoFactorConfirm": "Confirmar código",
  "account.twoFactorCodesTitle": "Códigos de recuperação",
  "account.twoFactorCodesBody":
    "Guarde-os num local seguro. Cada um permite iniciar sessão uma vez se perder o telemóvel, e só são mostrados agora.",
  "account.twoFactorOn": "A autenticação em dois passos está agora ativada.",
  "account.twoFactorOff": "A autenticação em dois passos está agora desativada.",
  "account.twoFactorFailed": "Essa palavra-passe não foi aceite.",
  "account.twoFactorBadCode": "Esse código não foi aceite.",

  // B56 passkeys: the account section that manages enrolled credentials, and the sign-in button.
  "account.passkeys": "Chaves de acesso",
  "account.passkeysBody":
    "Inicie sessão com a impressão digital, o rosto ou uma chave de segurança. Uma chave de acesso não pode ser roubada por phishing: o navegador verifica o site antes de a usar.",
  "account.passkeyName": "Dar um nome a esta chave",
  "account.passkeyAdd": "Adicionar uma chave de acesso",
  "account.passkeyAdded": "Chave de acesso adicionada.",
  "account.passkeyFailed": "Não foi possível adicionar essa chave de acesso.",
  "account.passkeyRemove": "Remover",
  "account.passkeyNone": "Ainda não há chaves de acesso.",
  "account.passkeySynced": "sincronizada",
  "account.passkeyThisDevice": "apenas neste dispositivo",
  "account.passkeyUnnamed": "Chave sem nome",
  "account.passkeyOnlyOne":
    "Esta é a sua única chave de acesso. Adicione outra num segundo dispositivo — uma chave que vive num só dispositivo perde-se com ele.",
  "auth.passkeySignIn": "Iniciar sessão com uma chave de acesso",
  "auth.passkeyFailed": "Essa chave de acesso não iniciou a sua sessão.",

  // B57 step-up: the prompt in front of bulk export, backup download and bulk print.
  "stepUp.title": "Confirme que é você",
  "stepUp.body":
    "Isto entrega muitos dados de uma vez, por isso perguntamos outra vez. A sua resposta vale {minutes} minutos.",
  "stepUp.confirm": "Confirmar",
  "stepUp.cancel": "Cancelar",
  "stepUp.failed": "Não foi aceite.",

  // B58 known devices: the account-page list of browsers this account has signed in from.
  "account.devices": "Dispositivos",
  "account.devicesBody":
    "Navegadores a partir dos quais esta conta iniciou sessão. Um novo gera um e-mail, para saber se outra pessoa usa a sua palavra-passe. Esquecer um faz com que o próximo início de sessão a partir dele seja tratado como novo.",
  "account.deviceForget": "Esquecer",
  "account.deviceNone": "Ainda não há dispositivos registados.",
  "account.deviceUnknownNetwork": "rede desconhecida",

  // B61 SSO step-up: the button that sends somebody back to their identity provider to re-authenticate.
  "stepUp.continueWithSso": "Verificar com o seu fornecedor de identidade",

  // Write that never reached the server (B68) — offline or connection lost
  "save.offline":
    "A sua alteração não foi guardada: não foi possível contactar o servidor. Verifique a ligação e tente novamente.",

  // A write held back because the browser is offline (B68)
  "save.queued":
    "Ainda não enviado: parece estar sem ligação. Será enviado quando a ligação voltar; mantenha este separador aberto.",

  // B75 — names for the row-selection checkboxes, which a screen reader reads and nobody else sees
  "data.selectRow": "Selecionar este registo",
  "data.selectAllRows": "Selecionar todos os registos desta página",

  // B75 — names for controls a sighted reader identifies from the layout and a screen reader cannot
  "schema.tableNameLabel": "Nome da tabela",
  "schema.fieldKindLabel": "Tipo de campo",
  "schema.connectorKindLabel": "Tipo de conector",
  "schema.mapToFieldLabel": "Campo a que esta chave corresponde",

  // B75 — the workspace's own name box, which only its Rename button identifies
  "wsSettings.workspaceNameLabel": "Nome do espaço de trabalho",

  // B75 — names for the two role pickers, which read as bare listboxes without them
  "members.roleForLabel": "Função deste membro",
  "members.roleForInviteLabel": "Função da pessoa que está a convidar",
  // B77 — records captured on a device with no connection, and the two ways that ends
  "capture.heading": "Guardado neste dispositivo",
  "capture.notRecordsYet": "Registado sem ligação. Só são registos quando o servidor os aceitar.",
  "capture.waiting": "{count} à espera de serem enviados.",
  "capture.refused": "{count} não foram aceites",
  "capture.retry": "Tentar novamente",
  "capture.discard": "Descartar",
  "capture.taken": "Guardado neste dispositivo — será enviado quando voltar a ter ligação.",
  "capture.unavailable":
    "Este navegador não consegue guardar nada offline, por isso guardar exige ligação.",

  // B76 - names for the two navigation landmarks on an app screen. Both are announced to a screen reader, which otherwise meets two unlabelled 'navigation' regions and cannot tell which is the trail and which is the list of data types.
  "breadcrumbs.label": "Onde você está",
  "app.tablesNav": "Tipos de dados desta aplicação",

  // B76 - the row-actions column header, read out by a screen reader and by nobody else. Every other column announces its name when a cell in it is reached; this one announced nothing.
  "data.rowActionsColumn": "Ações",

  // P-S3 step-up in front of changing the account's email addresses
  "stepUp.bodyIdentity":
    "Isto muda para onde vão o início de sessão e as redefinições de palavra-passe, por isso pedimos de novo primeiro. A sua resposta é válida durante {minutes} minutos.",

  // Not found — an address that leads nowhere, or somewhere this account cannot see
  "notFound.title": "Não encontrámos essa página",
  "notFound.body":
    "O endereço pode estar mal escrito, a página pode ter sido renomeada ou removida, ou pode não ter acesso a ela.",
  "notFound.home": "Ir para os meus espaços de trabalho",

  // Build / use — the switch between using an app and changing it (buildMode.ts)
  "build.edit": "Editar a aplicação",
  "build.done": "Concluir edição",
  "build.banner":
    "Está a editar esta aplicação. As pessoas que a utilizam não veem estes controlos.",
  "app.nothingYet": "Ainda não foi configurado nada aqui.",

  // Schema — what a field tells the people filling it in, and where it sits (B81)
  "schema.fieldDescription": "Descrição — apresentada sob o nome do campo",
  "schema.fieldUnit": "Unidade (kg, €, h)",
  "schema.fieldHelp": "Ajuda — orientação mais longa, apresentada sob o campo de entrada",
  "schema.fieldDefault": "Valor predefinido para novos registos",
  "schema.moveEarlier": "Antes",
  "schema.moveLater": "Depois",

  // Autosave — editing an existing record saves as you go (B82)
  "autosave.idle": "As alterações são guardadas à medida que as faz.",
  "autosave.pending": "A guardar dentro de momentos…",
  "autosave.saving": "A guardar…",
  "autosave.saved": "Todas as alterações guardadas.",
  "autosave.failed": "Ainda não foi guardado.",
  "autosave.done": "Concluído",

  // List screen — the display menu and a row's own menu (B84)
  "data.display": "Apresentação",
  "data.moreActions": "Mais ações para este registo",
  "data.confirmDeleteRecord": "Eliminar este registo?",

  // Schema — where a field sits on the form (B86)
  "schema.fieldWidth": "Largura no formulário",
  "schema.widthHalf": "Metade da linha",
  "schema.widthFull": "A linha inteira",
  "schema.widthThird": "Um terço da linha",
  "schema.fieldSection": "Começar aqui uma nova secção, com o título",

  // Form tabs and a field's hidden name (B88)
  "schema.fieldTab": "Começar aqui um novo separador, com o título",
  "schema.hideLabel": "Ocultar o nome no formulário",
  "form.tabHasError": "Algo neste separador precisa de atenção",

  // Dynamic defaults (B89): today on a date, whoever makes the record on a user field
  "schema.defaultFixed": "Um valor fixo",
  "schema.defaultNone": "Sem valor predefinido",
  "schema.defaultToday": "O dia em que o registo é criado",
  "schema.defaultYesterday": "O dia anterior",
  "schema.defaultTomorrow": "O dia seguinte",
  "schema.defaultNow": "O momento em que o registo é criado",
  "schema.defaultCurrentUser": "Quem cria o registo",

  // A period's dynamic default (B104): half an hour from when the record is made
  "schema.defaultHalfHour": "Meia hora, a partir do momento em que o registo é criado",

  // The workspace's time zone in settings (B107)
  "wsSettings.defaultZone": "Fuso horário",
  "wsSettings.zoneUnset": "Não definido (lido como UTC)",
  "wsSettings.defaultZoneHint":
    "O calendário a que «hoje» se refere quando ninguém está diante de um ecrã: um fluxo de trabalho, um webhook, uma regra guardada. Cada pessoa continua a ver as datas e horas no seu próprio fuso.",
  "wsSettings.useMyZone": "Usar o meu ({zone})",

  // Custom domains, in app and workspace settings (M49, B109)
  "domains.title": "Domínios próprios",
  "domains.intro":
    "Abra isto a partir de um endereço seu. Adicione um domínio, prove que é seu (um registo DNS TXT ou um ficheiro no site) e depois aponte-o para esta plataforma.",
  "domains.failed": "A verificação falhou",
  "domains.wholeWorkspace": "Todo o espaço de trabalho",
  "domains.appGone": "uma aplicação que já não existe",
  "domains.opens": "Abre",
  "domains.verified": "verificado",
  "domains.failing": "a verificação está a falhar",
  "domains.failingUntil": "a verificação está a falhar, expira em {days} dias",
  "domains.expired": "expirado",
  "domains.pending": "pendente",
  "domains.recheck": "Verificar novamente",
  "domains.verify": "Verificar",
  "domains.remove": "Remover",
  "domains.dnsRecord": "Registo DNS TXT",
  "domains.orHttp": "ou sirva esse valor como texto simples em",
  "domains.lastCheck": "Última verificação: {error}",
  "domains.name": "Nome de domínio",
  "domains.add": "Adicionar domínio",

  // The zone a schedule is read in (#390)
  "schedule.zone": "Executa-se na hora de {zone}",
  "schedule.zoneUnset":
    "Executa-se na hora UTC: este espaço de trabalho não tem fuso horário definido",

  // What to put in DNS for a custom domain (B119)
  "domains.keepDns":
    "Deixe este registo no lugar. O domínio é verificado de novo todos os dias, e esta é a prova que continua a funcionar depois de apontar para aqui.",
  "domains.httpUntil": "O ficheiro só funciona até o domínio apontar para aqui.",
  "domains.pointHere": "Aponte-o para aqui:",
  "domains.pointApex":
    "Para um domínio sem subdomínio (example.com), onde não é permitido um CNAME, use um registo ALIAS ou ANAME para {target}, ou um registo A para o respetivo endereço.",
  "domains.verifiedKeep": "Mantenha o registo TXT, que é verificado todos os dias:",

  // B128 — whether a custom domain reaches this deployment
  "domains.live": "no ar",
  "domains.notReaching": "ainda não aponta para cá",
  "domains.reachHint":
    "Este nome é seu, mas este site ainda não responde nele. Adicione o registo abaixo e verifique de novo. Um registo novo pode demorar a ser visto em todo o lado.",

  // B130 — a session on a custom domain is for that workspace only
  "confined.title": "A sua conta é gerida em {platform}",
  "confined.body":
    "{domain} é o endereço de um único espaço de trabalho. Iniciar sessão aqui abre esse espaço e nada mais. A sua palavra-passe, a verificação em dois passos, as notificações e os outros espaços estão em {platform}.",
  "confined.open": "Abrir a minha conta em {platform}",

  // B134 — signing in on a custom domain through the platform
  "handover.door": "Iniciar sessão através de {platform}",
  "handover.doorHint":
    "Para uma chave de acesso ou o início de sessão da sua organização, ou se já tiver sessão iniciada lá.",
  "handover.failed": "Não foi possível concluir esse início de sessão. Tente novamente.",
  "handover.signInFor": "Inicie sessão para continuar para {domain}",
  "handover.askTitle": "Iniciar sessão em {domain}?",
  "handover.askBody":
    "{domain} é gerido por um dos nossos clientes. Se continuar, ficará a conhecê-lo como {email}.",
  "handover.continue": "Continuar como {email}",
  "handover.cancel": "Não iniciar sessão lá",
  "handover.working": "A iniciar a sua sessão em {domain}…",
  "handover.unknownDomain":
    "{domain} não é um site que servimos, pelo que não há onde iniciar sessão.",
  "handover.incomplete":
    "Esta ligação está incompleta. Volte ao site de onde veio e escolha iniciar sessão novamente.",
  "handover.error":
    "Não foi possível iniciar a sua sessão em {domain}. Volte lá e tente novamente.",

  // B135 — no password is asked for on a custom domain
  "handover.onlyHint": "Inicia sessão, ou cria uma conta, em {platform} e volta diretamente aqui.",

  // B135 — a reset link opened on a custom domain
  "auth.resetElsewhere": "A nova palavra-passe é definida em {platform}, não aqui.",
  "auth.resetElsewhereLink": "Continuar em {platform}",

  // B136 — confirming it is you, from a custom domain
  "stepUp.elsewhereBody":
    "Antes disto, temos de confirmar que continua a ser você. Isso faz-se em {platform}, e volta diretamente aqui.",
  "stepUp.elsewhereContinue": "Continuar em {platform}",
  "handover.proofTitle": "Confirme que é você, para {domain}",
  "handover.proofBody":
    "{domain} pediu-nos para confirmar que continua a ser você antes de entregar algo. Depois de confirmar, volta diretamente para lá.",
  "handover.proofButton": "Confirmar que é você",

  // B138 — signed in at a portal, with no access to it
  "portal.noAccessTitle": "Sem acesso a {app}",
  "portal.noAccessBody": "Tem sessão iniciada como {email}. Essa conta não recebeu acesso aqui.",
  "portal.noAccessHint":
    "Se recebeu acesso com outro endereço, termine sessão e inicie sessão com esse.",
  "portal.useAnotherAccount": "Terminar sessão e usar outra conta",

  // B138 — a portal that could not be read
  "portal.loadFailed":
    "Não foi possível carregar esta página. Verifique a ligação e tente novamente.",
  "portal.retry": "Tentar novamente",

  // B142 — which custom domain an audit entry was made through
  "audit.via": "através de {domain}",

  // Portal invitations (B147)
  "portal.invitedAs": "Este convite é para {email}. Inicie sessão com esse endereço para entrar.",
  "portal.noAccessUnconfirmed":
    "Este endereço ainda não foi confirmado. Se recebeu um convite para aqui, confirme-o primeiro: basta iniciar sessão com uma ligação enviada para ele por e-mail.",

  // Inviting people into a portal — the maker's panel (B147)
  "portalInvite.title": "Convidar pessoas",
  "portalInvite.noPortal":
    "Para convidar pessoas, mostre primeiro uma tabela no portal: nas definições da tabela, assinale «visível no portal».",
  "portalInvite.addressesLabel": "Endereços de e-mail a convidar",
  "portalInvite.addressesPlaceholder":
    "Endereços de e-mail — um por linha ou separados por vírgulas, até {max} de cada vez",
  "portalInvite.orgLabel": "Organização das pessoas convidadas",
  "portalInvite.noOrg": "sem organização",
  "portalInvite.roleLabel": "Função na organização",
  "portalInvite.roleAdmin": "administrador da organização",
  "portalInvite.resultMailed":
    "Convites: {count}. O endereço do portal está a ser enviado por e-mail a cada pessoa.",
  "portalInvite.resultNotMailed": "Convites: {count}. Não foi enviado nenhum e-mail.",
  "portalInvite.resultAlready": "Já tinham convite: {list}.",
  "portalInvite.resultHasAccess": "Já têm acesso: {list}.",
  "portalInvite.resultInvalid": "Não é um endereço de e-mail: {list}.",
  "portalInvite.addressMail": "As pessoas convidadas iniciam sessão em:",
  "portalInvite.addressNoMail":
    "Este servidor não envia e-mails. Diga às pessoas que convidar para iniciarem sessão, com o endereço que convidou, em:",
  "portalInvite.copied": "Copiado ✓",
  "portalInvite.pendingTitle": "Com convite, ainda sem iniciar sessão ({count})",
  "portalInvite.emailedOn": "e-mail enviado a {date}",
  "portalInvite.notEmailed": "nenhum e-mail enviado",
  "portalInvite.send": "Enviar e-mail",
  "portalInvite.sendAgain": "Enviar de novo",
  "portalInvite.revokeConfirm": "Retirar o convite de {email}?",

  // The deployment's build stamp (#525)
  "stamp.lastUpdate": "Última atualização: {date}",
  "stamp.title": "Implementada em {datetime}",

  // B153 — a record's history names the automation that changed it
  "history.byAutomation": "automatização «{name}»",
  "history.byDeletedAutomation": "uma automatização eliminada",

  // B154 — a record's history names the connector, webhook or public link that changed it
  "history.byConnector": "conector «{name}»",
  "history.byDeletedConnector": "um conector eliminado",
  "history.byWebhook": "webhook de entrada",
  "history.byForm": "ligação pública de criação",

  // B160 — a guest is told how to keep their work
  "guest.banner":
    "Está a experimentar o Simitless sem conta. Tudo o que criar aqui fica guardado assim que criar uma.",
  "guest.keep": "Guardar o meu trabalho",
  "guest.signOutConfirm":
    "Ainda não criou uma conta. Se terminar a sessão, não poderá voltar a este espaço de trabalho. Terminar sessão mesmo assim?",

  // B168: a record's timeline
  "timeline.title": "Cronologia",
  "timeline.all": "Tudo",
  "timeline.changes": "Alterações",
  "timeline.comments": "Comentários",
  "timeline.emails": "E-mails",
  "timeline.related": "Registos ligados",
  "timeline.created": "Registo criado",
  "timeline.changed": "Registo alterado",
  "timeline.restored": "Versão anterior reposta",
  "timeline.emptied": "esvaziado",
  "timeline.emailTo": "E-mail para {address}",
  "timeline.emailHidden":
    "Um e-mail sobre este registo. O texto não é mostrado porque pode citar um campo oculto para si.",
  "timeline.emailFailed": "Não enviado",
  "timeline.emailLogged": "Não enviado: nenhum servidor de e-mail está configurado",
  "timeline.earlier": "Mostrar anteriores",
  "timeline.empty": "Ainda não há nada.",
  "schema.timelineDate": "Data na cronologia de outros registos",
  "schema.timelineAdded": "quando o registo foi adicionado",
  "schema.timelineNever": "não os mostrar aí",
  "schema.timelineHint":
    "Um registo desta tabela aparece na cronologia de cada registo a que está ligado ou subordinado.",

  // B173 — a connector that writes both ways
  "twoWay.open": "Manter os dois lados em dia",
  "twoWay.intro":
    "As alterações feitas aqui são escritas no serviço e as feitas lá são trazidas para aqui. Um registo eliminado de um lado permanece no outro.",
  "twoWay.field": "Campo",
  "twoWay.column": "Coluna no serviço",
  "twoWay.direction": "Em que sentido",
  "twoWay.off": "Não sincronizado",
  "twoWay.both": "Nos dois sentidos",
  "twoWay.in": "Só é trazido",
  "twoWay.out": "Só é enviado",
  "twoWay.match": "Dois registos são o mesmo quando isto coincide",
  "twoWay.prefer": "Quando os dois lados mudaram o mesmo campo",
  "twoWay.preferThere": "Manter o valor do serviço",
  "twoWay.preferHere": "Manter o valor daqui",
  "twoWay.save": "Guardar",
  "twoWay.preview": "Ver o que faria uma sincronização",
  "twoWay.stop": "Só trazer registos",
  "twoWay.wouldDo": "Ainda nada foi escrito. Uma sincronização faria isto:",
  "twoWay.nothing": "Os dois lados já coincidem",
  "twoWay.inserted": "Adicionados aqui: {count}",
  "twoWay.updated": "Alterados aqui: {count}",
  "twoWay.sentNew": "Adicionados ao serviço: {count}",
  "twoWay.sentChanged": "Alterados no serviço: {count}",
  "twoWay.conflicts": "Campos alterados nos dois lados: {count}",
  "twoWay.gone": "Eliminados de um lado, mantidos no outro: {count}",
  "twoWay.unclear": "Deixados de fora, porque o que os identifica está vazio ou repetido: {count}",
  "twoWay.waiting": "Ficam para a próxima sincronização: {count}",
  "twoWay.failed": "Recusados: {count}",

  // B178 — a record's page, arranged
  "recordPage.fields": "Detalhes",
  "recordPage.numbers": "Números-chave",
  "recordPage.timeline": "Cronologia",
  "recordPage.comments": "Comentários",
  "recordPage.history": "Histórico",
  "recordPage.links": "Referenciado por",
  "recordPage.none": "Ainda não há nada.",
  "recordPage.add": "Adicionar um",
  "recordPage.all": "Mostrar todos ({count})",
  "recordPage.fewer": "Mostrar menos",
  "recordPage.arrange": "Organizar esta página",
  "recordPage.columns": "Colunas",
  "recordPage.column": "Coluna {number}",
  "recordPage.top": "No topo, a toda a largura",
  "recordPage.narrow": "Estreita",
  "recordPage.wide": "Larga",
  "recordPage.addBlock": "Adicionar um bloco…",
  "recordPage.blockTitle": "Título do bloco",
  "recordPage.place": "Lugar de {name}",
  "recordPage.up": "Subir {name}",
  "recordPage.down": "Descer {name}",
  "recordPage.remove": "Remover {name}",
  "recordPage.folded": "Começa recolhido",
  "recordPage.chooseFields": "Campos",
  "recordPage.restHint":
    "Não marque nenhum para mostrar todos os campos que nenhum outro bloco mostra.",
  "recordPage.firstHint": "Não marque nenhum para mostrar os quatro primeiros.",
  "recordPage.order": "Ordem de {name}",
  "recordPage.newest": "Ordem habitual",
  "recordPage.save": "Guardar a página",
  "recordPage.cancel": "Cancelar",
  "recordPage.standard": "Voltar à página padrão",
  "data.compact": "Linhas compactas",

  // B179 — issued records
  "issue.button": "Emitir",
  "issue.confirm": "Emitir agora",
  "issue.draft": "Rascunho. Recebe o número ao ser emitido.",
  "issue.warning":
    "Recebe o número seguinte e já não pode ser alterado nem eliminado. Um erro corrige-se depois com outro documento, como uma nota de crédito.",
  "issue.done": "Emitido como {number}. O seu conteúdo já não pode mudar.",
  "issue.rule": "Documentos emitidos",
  "issue.ruleHelp": "Ajuda sobre os documentos emitidos",
  "issue.ruleProse":
    "Para faturas, notas de crédito e tudo o que é numerado e depois fica fixo. Um documento emitido recebe o número seguinte, sem falhas. Depois só podem mudar os campos assinalados aqui, e não pode ser eliminado. As suas fórmulas mantêm o valor.",
  "issue.numberIn": "Número em",
  "issue.never": "os registos não são emitidos",
  "issue.dateIn": "data em",
  "issue.prefix": "começa por",
  "issue.digits": "algarismos",
  "issue.first": "primeiro número",
  "issue.open": "Ainda podem mudar depois",
  "recordPage.copies": "Copiado para um novo",

  "issue.unnumbered": "Rascunho",
  // B180 — themes
  "theme.title": "Tema",
  "theme.hint": "O aspeto desta aplicação, em todos os sítios onde é vista.",
  "theme.choose": "Escolher um tema",
  "theme.close": "Fechar",
  "theme.build": "Adaptá-lo ao seu gosto",
  "theme.buildClose": "Ocultar as opções",
  "theme.remove": "Sem tema",
  "theme.onlyYou": "Só você vê isto até guardar.",
  "theme.save": "Guardar o tema",
  "theme.cancel": "Cancelar",
  "theme.inLight": "No modo claro",
  "theme.inDark": "No modo escuro",
  "theme.colours": "Cores",
  "theme.main": "Cor principal",
  "theme.accent": "Segunda cor",
  "theme.page": "Fundo da página",
  "theme.panel": "Painéis",
  "theme.text": "Texto",
  "theme.readable":
    "Os textos e as ligações são escurecidos onde não se conseguiriam ler. O modo escuro é calculado a partir destas cores.",
  "theme.lightened": "Os fundos têm de ser claros, por isso este foi clareado.",
  "theme.borders": "Contornos",
  "theme.border": "Linhas",
  "theme.border.none": "Nenhuma",
  "theme.border.light": "Suaves",
  "theme.border.strong": "Marcadas",
  "theme.borderWidth": "Espessura",
  "theme.borderWidth.thin": "Fina",
  "theme.borderWidth.thick": "Grossa",
  "theme.ownBorderColor": "Uma cor própria",
  "theme.borderColor": "Cor dos contornos",
  "theme.shapes": "Formas",
  "theme.corners": "Cantos",
  "theme.corners.square": "Retos",
  "theme.corners.slight": "Pouco arredondados",
  "theme.corners.normal": "Normais",
  "theme.corners.round": "Muito arredondados",
  "theme.depth": "Profundidade",
  "theme.depth.flat": "Plano",
  "theme.depth.soft": "Sombras suaves",
  "theme.depth.deep": "Sombras marcadas",
  "theme.spacing": "Espaçamento",
  "theme.spacing.compact": "Compacto",
  "theme.spacing.normal": "Normal",
  "theme.spacing.roomy": "Amplo",
  "theme.letters": "Letras",
  "theme.fontText": "Tipo de letra do texto",
  "theme.fontTitle": "Tipo de letra dos títulos",
  "theme.font.system": "A do leitor",
  "theme.font.serif": "Com serifas",
  "theme.font.mono": "Máquina de escrever",
  "theme.size": "Tamanho",
  "theme.size.small": "Pequeno",
  "theme.size.normal": "Normal",
  "theme.size.large": "Grande",
  "theme.sampleTitle": "Clientes",
  "theme.sampleText": "Visita na terça-feira",
  "theme.sampleNote": "Alterado hoje",
  "theme.sampleButton": "Adicionar",
  "theme.sampleTag": "Novo",
};
