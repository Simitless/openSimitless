import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sendMail } from "./email";

/**
 * Platform email templates (legacy Mailer.templatesList + emails.i18n.json):
 * named templates with EN/FR subjects and bodies, a shared HTML layout, and
 * per-user category opt-outs with signed unsubscribe links.
 *
 * Categories — "system" mails always go out (security/transactional);
 * "notifications" and "product" honor the user's email_prefs.
 */

export type EmailCategory = "system" | "notifications" | "product";
export type Locale = "en" | "fr";

interface TemplateParams {
  [key: string]: string;
}

interface RenderedTemplate {
  subject: string;
  body: string; // HTML fragment
}

type TemplateFn = (params: TemplateParams) => RenderedTemplate;

const esc = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const EMAIL_TEMPLATES: Record<
  string,
  { category: EmailCategory; render: Record<Locale, TemplateFn> }
> = {
  invitation: {
    category: "system",
    render: {
      en: ({ inviterName = "", workspaceName = "", acceptUrl = "" }) => ({
        subject: `${inviterName} invited you to "${workspaceName}" on Simitless`,
        body: `<p>${esc(inviterName)} invited you to join the workspace <strong>${esc(workspaceName)}</strong>.</p><p><a href="${esc(acceptUrl)}">Accept the invitation</a></p><p>If you don't have an account yet, you can create one with this email address.</p>`,
      }),
      fr: ({ inviterName = "", workspaceName = "", acceptUrl = "" }) => ({
        subject: `${inviterName} vous invite à rejoindre « ${workspaceName} » sur Simitless`,
        body: `<p>${esc(inviterName)} vous invite à rejoindre l'espace de travail <strong>${esc(workspaceName)}</strong>.</p><p><a href="${esc(acceptUrl)}">Accepter l'invitation</a></p><p>Si vous n'avez pas encore de compte, créez-en un avec cette adresse e-mail.</p>`,
      }),
    },
  },
  passwordReset: {
    category: "system",
    render: {
      en: ({ name = "", url = "" }) => ({
        subject: "Reset your Simitless password",
        body: `<p>Hello ${esc(name)},</p><p>Someone requested a password reset for this account. The link below expires in one hour:</p><p><a href="${esc(url)}">Choose a new password</a></p><p>If this wasn't you, you can safely ignore this email.</p>`,
      }),
      fr: ({ name = "", url = "" }) => ({
        subject: "Réinitialisez votre mot de passe Simitless",
        body: `<p>Bonjour ${esc(name)},</p><p>Une réinitialisation du mot de passe de ce compte a été demandée. Le lien ci-dessous expire dans une heure :</p><p><a href="${esc(url)}">Choisir un nouveau mot de passe</a></p><p>Si ce n'était pas vous, ignorez simplement cet e-mail.</p>`,
      }),
    },
  },
  emailVerification: {
    category: "system",
    render: {
      en: ({ name = "", url = "" }) => ({
        subject: "Verify your Simitless email address",
        body: `<p>Hello ${esc(name)},</p><p>Please confirm this email address:</p><p><a href="${esc(url)}">Verify my address</a></p><p>If you didn't create a Simitless account, you can ignore this email.</p>`,
      }),
      fr: ({ name = "", url = "" }) => ({
        subject: "Vérifiez votre adresse e-mail Simitless",
        body: `<p>Bonjour ${esc(name)},</p><p>Merci de confirmer cette adresse e-mail :</p><p><a href="${esc(url)}">Vérifier mon adresse</a></p><p>Si vous n'avez pas créé de compte Simitless, ignorez cet e-mail.</p>`,
      }),
    },
  },
  notification: {
    category: "notifications",
    render: {
      en: ({ title = "", link = "" }) => ({
        subject: `Simitless: ${title}`,
        body: `<p>${esc(title)}</p>${link ? `<p><a href="${esc(env.WEB_URL)}${esc(link)}">Open in Simitless</a></p>` : ""}`,
      }),
      fr: ({ title = "", link = "" }) => ({
        subject: `Simitless : ${title}`,
        body: `<p>${esc(title)}</p>${link ? `<p><a href="${esc(env.WEB_URL)}${esc(link)}">Ouvrir dans Simitless</a></p>` : ""}`,
      }),
    },
  },
  quotaExceeded: {
    category: "system",
    render: {
      en: ({ workspaceName = "", quota = "" }) => ({
        subject: `Workspace "${workspaceName}" reached its entry quota`,
        body: `<p>The workspace <strong>${esc(workspaceName)}</strong> reached its quota of ${esc(quota)} records — new records are being rejected.</p><p>Free up space or raise the quota to keep collecting data.</p>`,
      }),
      fr: ({ workspaceName = "", quota = "" }) => ({
        subject: `L'espace « ${workspaceName} » a atteint son quota`,
        body: `<p>L'espace de travail <strong>${esc(workspaceName)}</strong> a atteint son quota de ${esc(quota)} fiches — les nouvelles fiches sont refusées.</p><p>Libérez de l'espace ou augmentez le quota pour continuer à collecter des données.</p>`,
      }),
    },
  },
  broadcast: {
    category: "product",
    render: {
      en: ({ subject = "", body = "" }) => ({ subject, body }),
      fr: ({ subject = "", body = "" }) => ({ subject, body }),
    },
  },
};

/** Signed token for one-click unsubscribe links (no session needed). */
export function unsubscribeSignature(userId: string, category: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`unsubscribe:${userId}:${category}`)
    .digest("hex")
    .slice(0, 32);
}

function layout(locale: Locale, rendered: RenderedTemplate, unsubscribeUrl?: string): string {
  const footer = unsubscribeUrl
    ? `<p style="font-size:12px;color:#888;text-align:right"><a href="${unsubscribeUrl}" style="color:#888">${locale === "fr" ? "Se désabonner de ces e-mails" : "Unsubscribe from these emails"}</a></p>`
    : "";
  return `<div style="font-family:system-ui,sans-serif;max-width:36rem;margin:0 auto;line-height:1.5"><h2 style="text-align:center">${rendered.subject}</h2>${rendered.body}${footer}</div>`;
}

function toPlainText(html: string): string {
  return html
    .replaceAll(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g, "$2: $1")
    .replaceAll(/<\/(p|h\d|div)>/g, "\n")
    .replaceAll(/<[^>]+>/g, "")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .trim();
}

export interface UserEmailProfile {
  id?: string;
  email: string;
  name?: string;
  locale?: string;
  emailPrefs?: Record<string, unknown>;
}

/** Look up delivery details for a known account. */
export async function emailProfileOf(userId: string): Promise<UserEmailProfile | null> {
  const { users } = controlSchema;
  const [user] = await controlDb
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      locale: users.locale,
      emailPrefs: users.emailPrefs,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user ? { ...user, emailPrefs: (user.emailPrefs ?? {}) as Record<string, unknown> } : null;
}

/**
 * Render + send a named template to a user (or raw address). Non-system
 * categories honor the user's opt-outs and carry an unsubscribe link.
 * Returns false when skipped by preference.
 */
export async function sendTemplated(
  templateName: keyof typeof EMAIL_TEMPLATES,
  recipient: UserEmailProfile,
  params: TemplateParams,
): Promise<boolean> {
  const template = EMAIL_TEMPLATES[templateName];
  if (!template) throw new Error(`unknown email template "${String(templateName)}"`);
  if (template.category !== "system" && recipient.emailPrefs?.[template.category] === false) {
    return false;
  }
  const locale: Locale = recipient.locale === "fr" ? "fr" : "en";
  const rendered = template.render[locale](params);
  const unsubscribeUrl =
    template.category !== "system" && recipient.id
      ? `${env.BETTER_AUTH_URL}/api/unsubscribe?u=${recipient.id}&c=${template.category}&sig=${unsubscribeSignature(recipient.id, template.category)}`
      : undefined;
  const html = layout(locale, rendered, unsubscribeUrl);
  await sendMail({
    to: recipient.email,
    subject: rendered.subject,
    text: toPlainText(html),
    html,
  });
  return true;
}
