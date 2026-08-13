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
};
