import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { controlSchema } from "@simitless/core";
import { currentUserId, requireUser } from "../auth/session";
import { controlDb } from "../db/control";
import { unsubscribeSignature } from "../modules/emailTemplates";

const { users } = controlSchema;

const prefsSchema = z.object({
  locale: z
    .enum(["en", "fr", "de", "es", "pt", "sco", "gd", "cy", "hu", "sv", "nb", "fi"])
    .optional(),
  emailPrefs: z
    .object({
      notifications: z.boolean().optional(),
      product: z.boolean().optional(),
    })
    .optional(),
});

/** Per-user delivery preferences + the public unsubscribe landing. */
export default async function meRoutes(app: FastifyInstance) {
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);

    scoped.get("/me/prefs", async (request) => {
      const [user] = await controlDb
        .select({ locale: users.locale, emailPrefs: users.emailPrefs })
        .from(users)
        .where(eq(users.id, currentUserId(request)))
        .limit(1);
      return { locale: user?.locale ?? "en", emailPrefs: user?.emailPrefs ?? {} };
    });

    scoped.post("/me/prefs", async (request) => {
      const body = prefsSchema.parse(request.body);
      const userId = currentUserId(request);
      const [current] = await controlDb
        .select({ emailPrefs: users.emailPrefs })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      const merged = {
        ...((current?.emailPrefs ?? {}) as Record<string, unknown>),
        ...(body.emailPrefs ?? {}),
      };
      await controlDb
        .update(users)
        .set({
          ...(body.locale ? { locale: body.locale } : {}),
          ...(body.emailPrefs ? { emailPrefs: merged } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
      return { ok: true };
    });

    /** Address → coordinates via OSM Nominatim (legacy tools/maps geocoder). */
    scoped.get("/geocode", async (request, reply) => {
      const { q } = request.query as { q?: string };
      if (!q || q.trim().length < 3)
        return reply.code(400).send({ error: "q must be at least 3 characters" });
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q.trim())}`,
          {
            headers: { "User-Agent": "Simitless-Platform/1.0 (self-hosted)" },
            signal: AbortSignal.timeout(8000),
          },
        );
        if (!response.ok) return reply.code(502).send({ error: `geocoder returned ${response.status}` });
        const results = (await response.json()) as { lat: string; lon: string; display_name: string }[];
        return results.map((result) => ({
          lat: Number(result.lat),
          lng: Number(result.lon),
          label: result.display_name,
        }));
      } catch (error) {
        return reply
          .code(502)
          .send({ error: error instanceof Error ? error.message : String(error) });
      }
    });
  });

  /** One-click unsubscribe from email footers (signed link, no session). */
  app.get("/unsubscribe", async (request, reply) => {
    const { u, c, sig } = request.query as { u?: string; c?: string; sig?: string };
    const valid =
      typeof u === "string" &&
      (c === "notifications" || c === "product") &&
      typeof sig === "string" &&
      sig === unsubscribeSignature(u, c);
    if (!valid) return reply.code(400).send({ error: "invalid unsubscribe link" });
    const [user] = await controlDb
      .select({ emailPrefs: users.emailPrefs })
      .from(users)
      .where(eq(users.id, u))
      .limit(1);
    if (user) {
      await controlDb
        .update(users)
        .set({ emailPrefs: { ...((user.emailPrefs ?? {}) as Record<string, unknown>), [c]: false } })
        .where(eq(users.id, u));
    }
    reply.header("Content-Type", "text/html; charset=utf-8");
    return reply.send(
      `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;text-align:center"><h2>Unsubscribed</h2><p>You will no longer receive ${c} emails. You can re-enable them any time from your account settings.</p></body></html>`,
    );
  });
}
