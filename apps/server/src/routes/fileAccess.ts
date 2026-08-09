import { fromNodeHeaders } from "better-auth/node";
import type { FastifyInstance } from "fastify";
import { auth } from "../auth/auth";
import { loadWorkspaceIds } from "../realtime";
import { recordEgress } from "../modules/egress";
import { verifyFileSig } from "../modules/fileUrls";
import { learnObjectSize, objectSizeOf } from "../modules/objectSizes";
import { storage } from "../modules/storage";
import { storageKeyOf, storageKeyPartsOf } from "../modules/storageKeys";

/**
 * Reading a file out of S3: redirect to a fresh presigned GET.
 *
 * Registered on its own rather than inside `fileRoutes`, and the reason is the
 * whole point of this file. `fileRoutes` puts `requireUser` +
 * `requireWorkspaceMember` on every route it owns, so while this lived there,
 * **an S3 deployment could not show an image to anyone who was not a member**:
 * a guest on a public app, a portal end-user, somebody opening a share link.
 * The app config and the record rows travelled to them perfectly; every
 * picture in them 401'd.
 *
 * The local driver never had that problem, because `/files/*` is authorised in
 * `app.ts` by **either** a member session **or** a signed token. This is the
 * same rule, applied to the other driver — the two are deliberately identical,
 * down to sharing `verifyFileSig`, because "who may read an uploaded file" is
 * one question and two answers to it is how they drift.
 *
 * The redirect target is a presigned S3 URL that expires on its own
 * (`S3_SIGNED_URL_TTL`), so what leaks if one of these is forwarded is bounded
 * twice over: our token has a short life, and so does the URL it leads to.
 */
export default async function fileAccessRoutes(app: FastifyInstance) {
  /**
   * Count a download we authorised but will never see.
   *
   * The bytes go from the bucket to the browser without passing through this
   * process, so the response's own length is 302 bytes of redirect and means
   * nothing. What can be attributed is the size of the object — from the
   * cache, filled by uploads and by background HEADs.
   *
   * A miss is recorded as *unmeasured* rather than estimated, and the HEAD it
   * starts is never awaited: a picture must not load more slowly because we are
   * doing bookkeeping about it.
   */
  const countRedirect = (workspaceId: string, key: string) => {
    const size = objectSizeOf(key);
    recordEgress(workspaceId, size);
    if (size === null) learnObjectSize(key);
  };

  app.get("/workspaces/:workspaceId/files/*", async (request, reply) => {
    const { workspaceId } = request.params as { workspaceId: string };
    const rest = (request.params as Record<string, string>)["*"] ?? "";
    if (!storage.presignGet)
      return reply.code(404).send({ error: "not using a presigning storage driver" });

    // Through the parser rather than concatenated: this is request-controlled
    // path data on its way to a storage key, and `storageKeyPartsOf` is what
    // refuses a traversal segment or any shape `put` never wrote.
    const parts = storageKeyPartsOf(`/api/workspaces/${workspaceId}/files/${rest}`);
    const key = parts && storageKeyOf(`/api/workspaces/${workspaceId}/files/${rest}`);
    if (!parts || !key) return reply.code(404).send({ error: "not found" });

    // The signature covers the object, not the URL — the same payload the
    // local driver's token uses — so it is checked against the DECODED path
    // below the workspace, which is what `signFileUrl` signed.
    const { exp, sig } = request.query as { exp?: string; sig?: string };
    const fileName = [...parts.scope, parts.fileName].join("/");
    if (verifyFileSig(workspaceId, fileName, exp, sig, Date.now() / 1000)) {
      countRedirect(workspaceId, key);
      return reply.redirect(await storage.presignGet(key), 302);
    }

    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (session) {
      const memberOf = await loadWorkspaceIds(session.user.id);
      if (memberOf.has(workspaceId)) {
        countRedirect(workspaceId, key);
        return reply.redirect(await storage.presignGet(key), 302);
      }
    }
    return reply.code(403).send({ error: "forbidden" });
  });
}
