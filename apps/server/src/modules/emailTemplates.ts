import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sendMail } from "./email";
import { escapeHtml } from "./html";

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

export const EMAIL_TEMPLATES: Record<
  string,
  { category: EmailCategory; render: Record<Locale, TemplateFn> }
> = {
  invitation: {
    category: "system",
    render: {
      en: ({ inviterName = "", workspaceName = "", acceptUrl = "" }) => ({
        subject: `${inviterName} invited you to "${workspaceName}" on Simitless`,
        body: `<p>${escapeHtml(inviterName)} invited you to join the workspace <strong>${escapeHtml(workspaceName)}</strong>.</p><p><a href="${escapeHtml(acceptUrl)}">Accept the invitation</a></p><p>If you don't have an account yet, you can create one with this email address.</p>`,
      }),
      fr: ({ inviterName = "", workspaceName = "", acceptUrl = "" }) => ({
        subject: `${inviterName} vous invite à rejoindre « ${workspaceName} » sur Simitless`,
        body: `<p>${escapeHtml(inviterName)} vous invite à rejoindre l'espace de travail <strong>${escapeHtml(workspaceName)}</strong>.</p><p><a href="${escapeHtml(acceptUrl)}">Accepter l'invitation</a></p><p>Si vous n'avez pas encore de compte, créez-en un avec cette adresse e-mail.</p>`,
      }),
    },
  },
  /**
   * B147 — an address has been let into a portal.
   *
   * The link is the portal's own address and not a sign-in link
   * (`invitationLink`): this is read hours or days after it is sent, and
   * nothing in it is worth stealing. It names the address because the one
   * thing the reader has to get right is which of theirs to sign in with —
   * the invitation is that address's and no other's.
   *
   * It speaks for the workspace, not for the member who clicked: a customer
   * knows the company they buy from and has usually never heard of whoever
   * keeps its client list.
   */
  portalInvitation: {
    category: "system",
    render: {
      en: ({ workspaceName = "", appName = "", url = "", email = "" }) => ({
        subject: `You have access to ${appName}`,
        body: `<p><strong>${escapeHtml(workspaceName)}</strong> has given you access to <strong>${escapeHtml(appName)}</strong>.</p><p><a href="${escapeHtml(url)}">Open ${escapeHtml(appName)}</a></p><p>Sign in there with this address, ${escapeHtml(email)}: it is the one that was invited, and no other will be let in.</p><p>If you were not expecting this, you can ignore this email. Nothing happens until somebody signs in with this address.</p>`,
      }),
      fr: ({ workspaceName = "", appName = "", url = "", email = "" }) => ({
        subject: `Vous avez accès à ${appName}`,
        body: `<p><strong>${escapeHtml(workspaceName)}</strong> vous a donné accès à <strong>${escapeHtml(appName)}</strong>.</p><p><a href="${escapeHtml(url)}">Ouvrir ${escapeHtml(appName)}</a></p><p>Connectez-vous avec cette adresse, ${escapeHtml(email)} : c'est elle qui a été invitée, et aucune autre ne sera admise.</p><p>Si vous n'attendiez pas ce message, ignorez-le. Rien ne se passe tant que personne ne se connecte avec cette adresse.</p>`,
      }),
    },
  },
  passwordReset: {
    category: "system",
    render: {
      en: ({ name = "", url = "" }) => ({
        subject: "Reset your Simitless password",
        body: `<p>Hello ${escapeHtml(name)},</p><p>Someone requested a password reset for this account. The link below expires in one hour:</p><p><a href="${escapeHtml(url)}">Choose a new password</a></p><p>If this wasn't you, you can safely ignore this email.</p>`,
      }),
      fr: ({ name = "", url = "" }) => ({
        subject: "Réinitialisez votre mot de passe Simitless",
        body: `<p>Bonjour ${escapeHtml(name)},</p><p>Une réinitialisation du mot de passe de ce compte a été demandée. Le lien ci-dessous expire dans une heure :</p><p><a href="${escapeHtml(url)}">Choisir un nouveau mot de passe</a></p><p>Si ce n'était pas vous, ignorez simplement cet e-mail.</p>`,
      }),
    },
  },
  emailVerification: {
    category: "system",
    render: {
      en: ({ name = "", url = "" }) => ({
        subject: "Verify your Simitless email address",
        body: `<p>Hello ${escapeHtml(name)},</p><p>Please confirm this email address:</p><p><a href="${escapeHtml(url)}">Verify my address</a></p><p>If you didn't create a Simitless account, you can ignore this email.</p>`,
      }),
      fr: ({ name = "", url = "" }) => ({
        subject: "Vérifiez votre adresse e-mail Simitless",
        body: `<p>Bonjour ${escapeHtml(name)},</p><p>Merci de confirmer cette adresse e-mail :</p><p><a href="${escapeHtml(url)}">Vérifier mon adresse</a></p><p>Si vous n'avez pas créé de compte Simitless, ignorez cet e-mail.</p>`,
      }),
    },
  },
  notification: {
    category: "notifications",
    render: {
      en: ({ title = "", link = "" }) => ({
        subject: `Simitless: ${title}`,
        body: `<p>${escapeHtml(title)}</p>${link ? `<p><a href="${escapeHtml(env.WEB_URL)}${escapeHtml(link)}">Open in Simitless</a></p>` : ""}`,
      }),
      fr: ({ title = "", link = "" }) => ({
        subject: `Simitless : ${title}`,
        body: `<p>${escapeHtml(title)}</p>${link ? `<p><a href="${escapeHtml(env.WEB_URL)}${escapeHtml(link)}">Ouvrir dans Simitless</a></p>` : ""}`,
      }),
    },
  },
  /**
   * B58 — somebody signed in from a browser this account has not used before.
   *
   * "system" and not "notifications": a security notice is not a newsletter,
   * and an account whose owner has muted product mail must still be told that
   * a stranger got in. It is the one message the platform owes them.
   */
  newSignIn: {
    category: "system",
    render: {
      en: ({ name = "", device = "", network = "", when = "", url = "" }) => ({
        subject: "New sign-in to your Simitless account",
        body: `<p>Hello ${escapeHtml(name)},</p><p>Your account was signed in to from a browser we have not seen before.</p><ul><li><strong>${escapeHtml(device)}</strong></li><li>Network: ${escapeHtml(network)}</li><li>When: ${escapeHtml(when)}</li></ul><p>If this was you, there is nothing to do — the browser is now remembered and you will not be told again.</p><p><strong>If it was not you</strong>, change your password and sign the other sessions out: <a href="${escapeHtml(url)}">your account settings</a>.</p>`,
      }),
      fr: ({ name = "", device = "", network = "", when = "", url = "" }) => ({
        subject: "Nouvelle connexion à votre compte Simitless",
        body: `<p>Bonjour ${escapeHtml(name)},</p><p>Une connexion à votre compte a eu lieu depuis un navigateur que nous n'avions jamais vu.</p><ul><li><strong>${escapeHtml(device)}</strong></li><li>Réseau : ${escapeHtml(network)}</li><li>Quand : ${escapeHtml(when)}</li></ul><p>Si c'était vous, il n'y a rien à faire — ce navigateur est désormais reconnu et vous ne serez plus prévenu.</p><p><strong>Si ce n'était pas vous</strong>, changez votre mot de passe et déconnectez les autres sessions : <a href="${escapeHtml(url)}">vos paramètres de compte</a>.</p>`,
      }),
    },
  },
  /**
   * B60 — a sign-in that looks wrong even though the browser is familiar.
   *
   * Separate from `newSignIn` because it says something different: not "a
   * browser we have not seen" but "this does not look like where you were an
   * hour ago". Sent for a KNOWN device too, which is the only case
   * `newSignIn` cannot cover.
   */
  unusualSignIn: {
    category: "system",
    render: {
      en: ({ name = "", device = "", country = "", why = "", when = "", url = "" }) => ({
        subject: "Unusual sign-in to your Simitless account",
        body: `<p>Hello ${escapeHtml(name)},</p><p>A sign-in to your account looked unusual:</p><ul><li><strong>${escapeHtml(why)}</strong></li><li>${escapeHtml(device)}</li><li>Country: ${escapeHtml(country)}</li><li>When: ${escapeHtml(when)}</li></ul><p>Location is estimated from the network address and can be wrong — a VPN or a phone roaming will do it. If this was you, nothing needs doing.</p><p><strong>If it was not</strong>, change your password and sign the other sessions out: <a href="${escapeHtml(url)}">your account settings</a>.</p>`,
      }),
      fr: ({ name = "", device = "", country = "", why = "", when = "", url = "" }) => ({
        subject: "Connexion inhabituelle à votre compte Simitless",
        body: `<p>Bonjour ${escapeHtml(name)},</p><p>Une connexion à votre compte a semblé inhabituelle :</p><ul><li><strong>${escapeHtml(why)}</strong></li><li>${escapeHtml(device)}</li><li>Pays : ${escapeHtml(country)}</li><li>Quand : ${escapeHtml(when)}</li></ul><p>La localisation est estimée à partir de l'adresse réseau et peut se tromper — un VPN ou un téléphone en itinérance suffit. Si c'était vous, il n'y a rien à faire.</p><p><strong>Sinon</strong>, changez votre mot de passe et déconnectez les autres sessions : <a href="${escapeHtml(url)}">vos paramètres de compte</a>.</p>`,
      }),
    },
  },
  /**
   * B58 — the same event, told to the OTHER platform administrators.
   *
   * A platform admin account is the deployment's keys, so its sign-ins are
   * everybody's business in a way an ordinary account's are not. Sent only
   * between the addresses already listed in `ADMIN_EMAILS`, and only for a
   * device that account has not used before.
   */
  adminSignIn: {
    category: "system",
    render: {
      en: ({ name = "", device = "", network = "", when = "", email = "" }) => ({
        subject: `New device signed in to the admin account ${email}`,
        body: `<p>The platform administrator <strong>${escapeHtml(email)}</strong> (${escapeHtml(name)}) signed in from a browser that account has not used before.</p><ul><li><strong>${escapeHtml(device)}</strong></li><li>Network: ${escapeHtml(network)}</li><li>When: ${escapeHtml(when)}</li></ul><p>You are receiving this because your address is in ADMIN_EMAILS. If this was not expected, treat it as an incident.</p>`,
      }),
      fr: ({ name = "", device = "", network = "", when = "", email = "" }) => ({
        subject: `Nouvelle connexion au compte administrateur ${email}`,
        body: `<p>L'administrateur de la plateforme <strong>${escapeHtml(email)}</strong> (${escapeHtml(name)}) s'est connecté depuis un navigateur que ce compte n'avait jamais utilisé.</p><ul><li><strong>${escapeHtml(device)}</strong></li><li>Réseau : ${escapeHtml(network)}</li><li>Quand : ${escapeHtml(when)}</li></ul><p>Vous recevez ceci parce que votre adresse figure dans ADMIN_EMAILS. Si ce n'était pas prévu, traitez-le comme un incident.</p>`,
      }),
    },
  },
  /**
   * P-S3 — the account's primary address was replaced, told to the address
   * being replaced.
   *
   * "system", like the sign-in notices: password resets follow the primary,
   * so if this change was not the owner's, this mail is the last thing the
   * old address will ever receive about the account. It names the new address
   * because "your email changed" without saying to what cannot be acted on.
   */
  primaryEmailChanged: {
    category: "system",
    render: {
      en: ({ name = "", newEmail = "", url = "" }) => ({
        subject: "Your Simitless sign-in address was changed",
        body: `<p>Hello ${escapeHtml(name)},</p><p>The primary address of your Simitless account was just changed to <strong>${escapeHtml(newEmail)}</strong>. Sign-in and password resets now go there; this address stays on the account as a secondary one.</p><p>If this was you, there is nothing to do.</p><p><strong>If it was not</strong>, somebody else has access to your account: change your password, sign the other sessions out, and remove that address — <a href="${escapeHtml(url)}">your account settings</a>.</p>`,
      }),
      fr: ({ name = "", newEmail = "", url = "" }) => ({
        subject: "L'adresse de connexion de votre compte Simitless a changé",
        body: `<p>Bonjour ${escapeHtml(name)},</p><p>L'adresse principale de votre compte Simitless vient d'être remplacée par <strong>${escapeHtml(newEmail)}</strong>. La connexion et les réinitialisations de mot de passe passent désormais par elle ; cette adresse reste sur le compte comme adresse secondaire.</p><p>Si c'était vous, il n'y a rien à faire.</p><p><strong>Sinon</strong>, quelqu'un d'autre a accès à votre compte : changez votre mot de passe, déconnectez les autres sessions et retirez cette adresse — <a href="${escapeHtml(url)}">vos paramètres de compte</a>.</p>`,
      }),
    },
  },
  quotaExceeded: {
    category: "system",
    render: {
      en: ({ workspaceName = "", quota = "" }) => ({
        subject: `Workspace "${workspaceName}" reached its entry quota`,
        body: `<p>The workspace <strong>${escapeHtml(workspaceName)}</strong> reached its quota of ${escapeHtml(quota)} records — new records are being rejected.</p><p>Free up space or raise the quota to keep collecting data.</p>`,
      }),
      fr: ({ workspaceName = "", quota = "" }) => ({
        subject: `L'espace « ${workspaceName} » a atteint son quota`,
        body: `<p>L'espace de travail <strong>${escapeHtml(workspaceName)}</strong> a atteint son quota de ${escapeHtml(quota)} fiches — les nouvelles fiches sont refusées.</p><p>Libérez de l'espace ou augmentez le quota pour continuer à collecter des données.</p>`,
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

/**
 * Does an unsubscribe link carry the right signature? (L5)
 *
 * In constant time: `===` stops at the first differing character, which is a
 * timing signal an attacker can use to learn a valid signature one character
 * at a time, for any user id they like. The length check first, because
 * `timingSafeEqual` throws on unequal lengths — and the length of a correct
 * signature is no secret.
 */
export function unsubscribeSignatureMatches(
  userId: string,
  category: string,
  signature: string,
): boolean {
  const expected = Buffer.from(unsubscribeSignature(userId, category));
  const offered = Buffer.from(signature);
  return offered.length === expected.length && timingSafeEqual(offered, expected);
}

/**
 * The email a recipient actually receives: the rendered template wrapped in
 * the platform's chrome.
 *
 * Exported so it can be tested as the whole document. Testing the *body*
 * alone is what let a template's escaped body sit under a heading built from
 * the same unescaped value — a subject line is plain text where it is a
 * subject, and markup the moment it becomes an `<h2>`.
 */
export function layout(
  locale: Locale,
  rendered: RenderedTemplate,
  unsubscribeUrl?: string,
): string {
  const footer = unsubscribeUrl
    ? `<p style="font-size:12px;color:#888;text-align:right"><a href="${unsubscribeUrl}" style="color:#888">${locale === "fr" ? "Se désabonner de ces e-mails" : "Unsubscribe from these emails"}</a></p>`
    : "";
  return `<div style="font-family:system-ui,sans-serif;max-width:36rem;margin:0 auto;line-height:1.5"><h2 style="text-align:center">${escapeHtml(rendered.subject)}</h2>${rendered.body}${footer}</div>`;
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
