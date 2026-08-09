import { createHash } from "node:crypto";
import { createServer } from "node:http";

/**
 * A very small S3-compatible object store, for tests only.
 *
 * The S3 driver had **no test coverage at all** — every file spec runs on the
 * local disk driver, so `s3Driver` and now the whole direct-upload path were
 * shipped on inspection. That is a poor bargain for the code that decides
 * where a customer's multi-gigabyte asset goes, and it is why this exists.
 *
 * ## What it does and does not check
 *
 * It implements the subset the driver uses: PUT/GET/HEAD/DELETE object,
 * ListObjectsV2, ListMultipartUploads, and the three multipart calls. It
 * stores bytes in memory.
 *
 * Two endpoints outside the S3 API (`/__test/backdate`, `/__test/state`) exist
 * because the storage audit's rules are about age — an object older than the
 * grace period, an upload begun days ago — and the alternative to backdating
 * is either a test that waits a week or a production knob that lets somebody
 * turn the grace period off.
 *
 * It deliberately does **not** verify AWS SigV4. Verifying a signature here
 * would mean writing a second implementation of SigV4 and comparing it to
 * `aws4fetch`'s — if my understanding were wrong, both sides would be wrong
 * together and the test would pass for the wrong reason. What it does instead
 * is assert that a presigned request *looks* presigned (the query carries
 * `X-Amz-Signature`, `X-Amz-Credential`, `X-Amz-Expires`), which catches the
 * mistakes that actually happen in this layer: signing the wrong verb, losing
 * a query parameter, signing a header the client then does not send.
 *
 * **Acceptance of these signatures by real S3 or MinIO is therefore not
 * proven here.** `docker compose -f docker-compose.dev.yml --profile s3 up`
 * brings up MinIO for that check; docs/OPERATIONS.md says so too.
 */

const PORT = Number(process.env.S3_DOUBLE_PORT ?? 4569);
const BUCKET = process.env.S3_DOUBLE_BUCKET ?? "simitless-test";

/** key → { body: Buffer, mime: string, at: Date } */
const objects = new Map();
/** uploadId → { key, mime, parts: Map<number, Buffer>, at: Date } */
const uploads = new Map();

const xmlEscape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const etagOf = (buffer) => `"${createHash("md5").update(buffer).digest("hex")}"`;

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
  });
}

/**
 * A presigned request carries its authorisation in the query string. Checked
 * because a URL that is *not* presigned would be rejected by real S3 with a
 * 403 that this double would otherwise silently accept.
 */
function looksPresigned(url) {
  return (
    url.searchParams.has("X-Amz-Signature") &&
    url.searchParams.has("X-Amz-Credential") &&
    url.searchParams.has("X-Amz-Expires")
  );
}

/** Requests the server makes itself are signed in the Authorization header. */
function looksSigned(request, url) {
  return (
    looksPresigned(url) || (request.headers.authorization ?? "").startsWith("AWS4-HMAC-SHA256")
  );
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://localhost:${PORT}`);
  const send = (status, body = "", headers = {}) => {
    response.writeHead(status, headers);
    response.end(body);
  };

  // CORS, exactly as a bucket must be configured for a browser to upload
  // directly — including exposing ETag, without which multipart cannot be
  // completed. Getting this wrong in production is the commonest way direct
  // upload "works in dev".
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,PUT,POST,DELETE,HEAD",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Expose-Headers": "ETag",
  };
  if (request.method === "OPTIONS") return send(204, "", cors);

  // ---- Test-only control surface, outside the S3 API ------------------------
  //
  // Deliberately NOT an S3 verb: the rules being exercised are about *age*
  // ("an object older than the grace period", "an upload begun days ago"), and
  // the alternative to backdating is either waiting seven days or making the
  // rule's clock configurable — which would mean shipping a knob whose only
  // purpose is to let a test turn the safety off.
  if (url.pathname === "/__test/backdate" && request.method === "POST") {
    const wanted = url.searchParams.get("prefix") ?? "";
    const days = Number(url.searchParams.get("days") ?? 30);
    const at = new Date(Date.now() - days * 24 * 3600 * 1000);
    let moved = 0;
    for (const [candidate, object] of objects)
      if (candidate.startsWith(wanted)) {
        object.at = at;
        moved += 1;
      }
    for (const upload of uploads.values())
      if (upload.key.startsWith(wanted)) {
        upload.at = at;
        moved += 1;
      }
    return send(200, JSON.stringify({ moved }), { "Content-Type": "application/json" });
  }
  if (url.pathname === "/__test/state" && request.method === "GET") {
    const wanted = url.searchParams.get("prefix") ?? "";
    const stored = [...objects].filter(([key]) => key.startsWith(wanted));
    return send(
      200,
      JSON.stringify({
        objects: stored.length,
        bytes: stored.reduce((total, [, object]) => total + object.body.byteLength, 0),
        uploads: [...uploads.values()].filter((upload) => upload.key.startsWith(wanted)).length,
      }),
      { "Content-Type": "application/json" },
    );
  }

  const prefix = `/${BUCKET}/`;
  if (!url.pathname.startsWith(`/${BUCKET}`)) return send(404, "<Error>NoSuchBucket</Error>", cors);
  if (!looksSigned(request, url)) return send(403, "<Error>AccessDenied</Error>", cors);

  const key = decodeURIComponent(url.pathname.slice(prefix.length));

  // ListObjectsV2 — the bucket itself, with ?list-type=2.
  if (request.method === "GET" && url.searchParams.get("list-type") === "2") {
    const wanted = url.searchParams.get("prefix") ?? "";
    const listed = [...objects].filter(([candidate]) => candidate.startsWith(wanted));
    return send(
      200,
      `<ListBucketResult>${listed
        .map(
          ([k, object]) =>
            `<Contents><Key>${xmlEscape(k)}</Key><Size>${object.body.byteLength}</Size>` +
            `<LastModified>${object.at.toISOString()}</LastModified></Contents>`,
        )
        .join("")}</ListBucketResult>`,
      { ...cors, "Content-Type": "application/xml" },
    );
  }

  // ListMultipartUploads — GET ?uploads. The uploads a listing cannot see and
  // a bucket still bills for.
  if (request.method === "GET" && url.searchParams.has("uploads")) {
    const wanted = url.searchParams.get("prefix") ?? "";
    const pending = [...uploads].filter(([, upload]) => upload.key.startsWith(wanted));
    return send(
      200,
      `<ListMultipartUploadsResult><Bucket>${BUCKET}</Bucket><IsTruncated>false</IsTruncated>${pending
        .map(
          ([uploadId, upload]) =>
            `<Upload><Key>${xmlEscape(upload.key)}</Key><UploadId>${xmlEscape(uploadId)}</UploadId>` +
            `<Initiated>${upload.at.toISOString()}</Initiated></Upload>`,
        )
        .join("")}</ListMultipartUploadsResult>`,
      { ...cors, "Content-Type": "application/xml" },
    );
  }

  // CreateMultipartUpload — POST ?uploads
  if (request.method === "POST" && url.searchParams.has("uploads")) {
    const uploadId = `upload-${uploads.size + 1}-${Date.now()}`;
    uploads.set(uploadId, {
      key,
      mime: request.headers["content-type"] ?? "application/octet-stream",
      parts: new Map(),
      at: new Date(),
    });
    return send(
      200,
      `<InitiateMultipartUploadResult><Bucket>${BUCKET}</Bucket><Key>${xmlEscape(
        key,
      )}</Key><UploadId>${uploadId}</UploadId></InitiateMultipartUploadResult>`,
      { ...cors, "Content-Type": "application/xml" },
    );
  }

  // CompleteMultipartUpload — POST ?uploadId=…
  if (request.method === "POST" && url.searchParams.has("uploadId")) {
    const uploadId = url.searchParams.get("uploadId");
    const upload = uploads.get(uploadId);
    if (!upload) return send(404, "<Error>NoSuchUpload</Error>", cors);
    const body = (await readBody(request)).toString("utf8");
    // The ORDER IN THE DOCUMENT is what S3 assembles by, so the double must
    // honour it rather than sorting — otherwise a server that sent parts out
    // of order would still produce a correct file here and a shredded one in
    // production.
    const numbers = [...body.matchAll(/<PartNumber>(\d+)<\/PartNumber>/g)].map((m) => Number(m[1]));
    if (numbers.length !== upload.parts.size) return send(400, "<Error>InvalidPart</Error>", cors);
    const assembled = [];
    for (const number of numbers) {
      const part = upload.parts.get(number);
      if (!part) return send(400, "<Error>InvalidPart</Error>", cors);
      assembled.push(part);
    }
    objects.set(upload.key, {
      body: Buffer.concat(assembled),
      mime: upload.mime,
      at: new Date(),
    });
    uploads.delete(uploadId);
    return send(
      200,
      `<CompleteMultipartUploadResult><Key>${xmlEscape(
        upload.key,
      )}</Key></CompleteMultipartUploadResult>`,
      { ...cors, "Content-Type": "application/xml" },
    );
  }

  // AbortMultipartUpload — DELETE ?uploadId=…
  if (request.method === "DELETE" && url.searchParams.has("uploadId")) {
    const existed = uploads.delete(url.searchParams.get("uploadId"));
    return send(existed ? 204 : 404, "", cors);
  }

  // UploadPart — PUT ?partNumber=&uploadId=
  if (request.method === "PUT" && url.searchParams.has("partNumber")) {
    const upload = uploads.get(url.searchParams.get("uploadId"));
    if (!upload) return send(404, "<Error>NoSuchUpload</Error>", cors);
    const bytes = await readBody(request);
    upload.parts.set(Number(url.searchParams.get("partNumber")), bytes);
    return send(200, "", { ...cors, ETag: etagOf(bytes) });
  }

  if (request.method === "PUT") {
    const bytes = await readBody(request);
    objects.set(key, {
      body: bytes,
      mime: request.headers["content-type"] ?? "application/octet-stream",
      at: new Date(),
    });
    return send(200, "", { ...cors, ETag: etagOf(bytes) });
  }

  if (request.method === "HEAD") {
    const object = objects.get(key);
    if (!object) return send(404, "", cors);
    return send(200, "", {
      ...cors,
      "Content-Length": String(object.body.byteLength),
      "Content-Type": object.mime,
    });
  }

  if (request.method === "GET") {
    const object = objects.get(key);
    if (!object) return send(404, "<Error>NoSuchKey</Error>", cors);
    return send(200, object.body, { ...cors, "Content-Type": object.mime });
  }

  if (request.method === "DELETE") {
    objects.delete(key);
    return send(204, "", cors);
  }

  return send(405, "", cors);
});

server.listen(PORT, () => console.log(`[s3-double] listening on ${PORT}, bucket ${BUCKET}`));
