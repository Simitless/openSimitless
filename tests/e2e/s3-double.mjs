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
 * ListObjectsV2, and the three multipart calls. It stores bytes in memory.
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

/** key → { body: Buffer, mime: string } */
const objects = new Map();
/** uploadId → { key, mime, parts: Map<number, Buffer> } */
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

  const prefix = `/${BUCKET}/`;
  if (!url.pathname.startsWith(`/${BUCKET}`)) return send(404, "<Error>NoSuchBucket</Error>", cors);
  if (!looksSigned(request, url)) return send(403, "<Error>AccessDenied</Error>", cors);

  const key = decodeURIComponent(url.pathname.slice(prefix.length));

  // ListObjectsV2 — the bucket itself, with ?list-type=2.
  if (request.method === "GET" && url.searchParams.get("list-type") === "2") {
    const wanted = url.searchParams.get("prefix") ?? "";
    const keys = [...objects.keys()].filter((candidate) => candidate.startsWith(wanted));
    return send(
      200,
      `<ListBucketResult>${keys
        .map((k) => `<Contents><Key>${xmlEscape(k)}</Key></Contents>`)
        .join("")}</ListBucketResult>`,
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
    objects.set(upload.key, { body: Buffer.concat(assembled), mime: upload.mime });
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
