import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sendInBackground } from "../modules/email";
import { emailProfileOf, sendTemplated } from "../modules/emailTemplates";
import { lookupIp } from "../modules/geoip";
import { describeDevice, networkOf, signInDecision } from "../modules/knownDevice";
import { impossibleTravel, riskOf } from "../modules/signInRisk";
import { logAction } from "../modules/audit";

/**
 * B58 — record which browser signed in, and say so when it is a stranger.
 *
 * Runs from `databaseHooks.session.create.after`, which is the one place every
 * way into an account converges: password, magic link, SSO, a passkey, the
 * second factor's final step. Hanging this off each sign-in route instead
 * would mean finding them all again every time one is added.
 *
 * Everything here is best-effort. A sign-in must not fail because an email
 * bounced or a write lost a race — the person is already authenticated, and
 * refusing them at this point would turn a notification feature into an
 * outage.
 */

/**
 * What this needs from Better Auth's endpoint context, and nothing more.
 *
 * Structural rather than imported: `GenericEndpointContext` lives in
 * `@better-auth/core`, which is a transitive dependency here, and naming four
 * methods is a smaller commitment than depending on a package we do not
 * otherwise use. A drift in the real shape fails at the call site in
 * `auth.ts`, where the genuine context is handed over.
 */
interface SignInContext {
  getSignedCookie: (name: string, secret: string) => Promise<string | undefined | false | null>;
  setSignedCookie: (
    name: string,
    value: string,
    secret: string,
    options?: Record<string, unknown>,
  ) => Promise<string | undefined>;
  context: {
    secret: string;
    createAuthCookie: (
      name: string,
      options?: { maxAge?: number },
    ) => { name: string; attributes: Record<string, unknown> };
  };
}

/** The cookie that identifies a browser. A year, because a device is a place. */
const DEVICE_COOKIE = "simitless.device";
const DEVICE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

const adminEmails = new Set(
  env.ADMIN_EMAILS.split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);

async function notifyOwner(
  userId: string,
  facts: { device: string; network: string; when: string },
): Promise<void> {
  const profile = await emailProfileOf(userId);
  if (!profile) return;
  await sendTemplated("newSignIn", profile, {
    name: profile.name || profile.email,
    device: facts.device,
    network: facts.network,
    when: facts.when,
    url: `${env.WEB_URL}/account`,
  });
  // A platform admin's sign-in is the deployment's keys moving, so the other
  // admins are told too. Only between addresses already in ADMIN_EMAILS —
  // this deliberately does not turn into a general "tell my colleagues".
  if (!adminEmails.has(profile.email.toLowerCase())) return;
  for (const address of adminEmails) {
    if (address === profile.email.toLowerCase()) continue;
    await sendTemplated(
      "adminSignIn",
      { id: "", email: address, name: "", locale: "en", emailPrefs: {} },
      { ...facts, name: profile.name || profile.email, email: profile.email },
    );
  }
}

async function notifyUnusual(
  userId: string,
  facts: { device: string; country: string; why: string; when: string },
): Promise<void> {
  const profile = await emailProfileOf(userId);
  if (!profile) return;
  await sendTemplated("unusualSignIn", profile, {
    ...facts,
    name: profile.name || profile.email,
    url: `${env.WEB_URL}/account`,
  });
}

export async function recordSignIn(
  session: { userId: string; ipAddress?: string | null; userAgent?: string | null },
  ctx: SignInContext | null,
): Promise<void> {
  if (!ctx) return;
  const { knownDevices } = controlSchema;
  // Built once and used for BOTH the read and the write: Better Auth prefixes
  // every cookie it mints (`better-auth.` and `__Secure-` off localhost), so
  // reading the bare name finds nothing that writing the descriptor set — the
  // same browser then looks like a stranger on every single sign-in.
  const cookie = ctx.context.createAuthCookie(DEVICE_COOKIE, {
    maxAge: DEVICE_COOKIE_MAX_AGE,
  });
  const cookieDeviceId = await ctx
    .getSignedCookie(cookie.name, ctx.context.secret)
    .catch(() => null);

  const known = await controlDb
    .select({
      id: knownDevices.id,
      deviceId: knownDevices.deviceId,
      network: knownDevices.network,
    })
    .from(knownDevices)
    .where(eq(knownDevices.userId, session.userId));

  const decision = signInDecision({
    cookieDeviceId: cookieDeviceId || null,
    knownDeviceIds: known.map((row) => row.deviceId),
  });

  const label = describeDevice(session.userAgent);
  const network = networkOf(session.ipAddress) ?? "unknown";
  const now = new Date();

  // B59/B60 — where this is, and where the last one was. Both are null on a
  // deployment that configured no provider, and the risk score then rests on
  // the device and network history alone, which is most of its value anyway.
  const here = await lookupIp(session.ipAddress);
  const [previous] = await controlDb
    .select()
    .from(controlSchema.signInLocations)
    .where(eq(controlSchema.signInLocations.userId, session.userId))
    .limit(1);

  const travelled =
    here?.latitude !== undefined &&
    here?.longitude !== undefined &&
    previous?.latitude != null &&
    previous?.longitude != null &&
    impossibleTravel(
      { latitude: previous.latitude, longitude: previous.longitude, at: previous.at },
      { latitude: here.latitude, longitude: here.longitude, at: now },
    );

  const verdict = riskOf({
    newDevice: !decision.recognised,
    newNetwork: network !== "unknown" && !known.some((row) => row.network === network),
    countryChanged: Boolean(
      here?.country && previous?.country && here.country !== previous.country,
    ),
    impossibleTravel: Boolean(travelled),
  });

  // One row per account, overwritten: two points is all impossible travel
  // needs, and a longer trail would be a movement history nobody asked for.
  await controlDb
    .insert(controlSchema.signInLocations)
    .values({
      userId: session.userId,
      country: here?.country ?? null,
      latitude: here?.latitude ?? null,
      longitude: here?.longitude ?? null,
      at: now,
    })
    .onConflictDoUpdate({
      target: controlSchema.signInLocations.userId,
      set: {
        country: here?.country ?? null,
        latitude: here?.latitude ?? null,
        longitude: here?.longitude ?? null,
        at: now,
      },
    });

  if (verdict.reasons.length > 0) {
    logAction({
      userId: session.userId,
      workspaceId: null,
      kind: "auth.signInRisk",
      detail: { score: verdict.score, reasons: verdict.reasons, country: here?.country ?? null },
    });
  }

  if (decision.recognised && cookieDeviceId) {
    await controlDb
      .update(knownDevices)
      .set({ lastSeenAt: now, network, userAgent: session.userAgent ?? null, label })
      .where(
        and(eq(knownDevices.userId, session.userId), eq(knownDevices.deviceId, cookieDeviceId)),
      );
    // B60 — a familiar browser in an unfamiliar place. This is the one case
    // B58 cannot reach: nothing about the device is new, so no "new device"
    // email would ever be sent, and a session stolen onto a machine that has
    // signed in here before would pass in silence.
    // B159 — the warning goes in the background: the person signing in is
    // owed their session now, whatever the mail server is doing.
    if (verdict.notable) {
      const userId = session.userId;
      sendInBackground("unusual sign-in warning", () =>
        notifyUnusual(userId, {
          device: label,
          country: here?.country ?? "unknown",
          why: verdict.reasons.join(", "),
          when: now.toISOString(),
        }),
      );
    }
    return;
  }

  // A stranger — or a browser that cleared its cookies, which we cannot tell
  // apart and do not pretend to. Mint an id, remember it, and set it back.
  const deviceId = randomBytes(24).toString("base64url");
  await controlDb
    .insert(knownDevices)
    .values({
      userId: session.userId,
      deviceId,
      label,
      userAgent: session.userAgent ?? null,
      network,
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .onConflictDoNothing();
  await ctx.setSignedCookie(cookie.name, deviceId, ctx.context.secret, cookie.attributes);

  if (decision.notify) {
    const userId = session.userId;
    sendInBackground("new sign-in warning", () =>
      notifyOwner(userId, { device: label, network, when: now.toISOString() }),
    );
  }
}
