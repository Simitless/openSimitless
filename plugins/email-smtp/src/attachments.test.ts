import { createServer, type Server } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

/** B166 — what reaches the wire, from a real nodemailer to a small SMTP server. */
let server: Server;
let received = "";

beforeAll(async () => {
  server = createServer((socket) => {
    let inData = false;
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      const text = chunk.toString();
      if (inData) {
        received += text;
        if (received.endsWith("\r\n.\r\n")) {
          inData = false;
          socket.write("250 ok\r\n");
        }
      } else if (/^DATA/i.test(text)) {
        inData = true;
        socket.write("354 go\r\n");
      } else if (/^QUIT/i.test(text)) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

it("sends the files with the message", async () => {
  const { port } = server.address() as { port: number };
  vi.stubEnv("SMTP_URL", `smtp://127.0.0.1:${port}?ignoreTLS=true`);
  vi.resetModules();
  const smtp = (await import("./index")).default.emailTransports![0]!;
  const outcome = await smtp.send({
    to: "ann@example.test",
    subject: "Invoice",
    text: "Attached.",
    attachments: [
      {
        filename: "invoice.pdf",
        content: new TextEncoder().encode("%PDF-pretend"),
        contentType: "application/pdf",
      },
    ],
  });
  expect(outcome).toEqual({ status: "sent" });
  expect(received).toContain("application/pdf");
  expect(received).toContain("filename=invoice.pdf");
  expect(received).toContain(Buffer.from("%PDF-pretend").toString("base64"));
});
