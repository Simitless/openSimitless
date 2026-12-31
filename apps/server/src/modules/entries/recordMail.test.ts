import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { MAX_ATTACHED_MB, readMailFiles } from "../mailAttachments";
import { composeRecordMails, repeats } from "./recordMail";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "mail", kind: "email", name: "Email", config: {} },
  { id: "num", kind: "text", name: "Number", config: {} },
  { id: "due", kind: "money", name: "Due", config: { currency: "EUR" } },
  { id: "pdf", kind: "file", name: "PDF", config: {} },
];
const file = (name: string) => ({ url: `/files/ws_a/${name}`, name, size: 3, mime: "text/plain" });
const records = [
  { mail: "ann@example.test", num: "F-1", due: 0.1, pdf: file("f1.txt") },
  { mail: "bob@example.test", num: "F-2", due: 50 },
  { mail: "Ann@example.test ", num: "F-3", due: 0.2, pdf: file("f3.txt") },
  { mail: "", num: "F-4", due: 9 },
];
const compose = (over: Partial<Parameters<typeof composeRecordMails>[0]>) =>
  composeRecordMails({
    records,
    fields,
    emailFieldId: "mail",
    subject: "{{count}} due",
    body: "Hi\n{{#each}}- {{num}}: {{due}}\n{{/each}}Total {{sum due}}",
    html: false,
    grouped: true,
    files: [],
    fileFieldIds: ["pdf"],
    registry,
    zone: "UTC",
    ...over,
  });

describe("composeRecordMails (B166)", () => {
  it("writes one email per address, whatever its capitals, covering its records", () => {
    const { mails, skipped } = compose({});
    expect(skipped).toBe(1);
    expect(mails.map((mail) => [mail.to, mail.subject, mail.text])).toEqual([
      ["ann@example.test", "2 due", "Hi\n- F-1: 0.10 EUR\n- F-3: 0.20 EUR\nTotal 0.30 EUR"],
      ["bob@example.test", "1 due", "Hi\n- F-2: 50.00 EUR\nTotal 50.00 EUR"],
    ]);
  });

  it("sends each address its own records' files, and everybody the common ones", () => {
    const { mails } = compose({ files: [{ url: "/files/ws_a/terms.txt", name: "terms.txt" }] });
    expect(mails.map((mail) => mail.files.map((one) => one.name))).toEqual([
      ["terms.txt", "f1.txt", "f3.txt"],
      ["terms.txt"],
    ]);
  });

  it("writes one per record when not grouped", () => {
    const { mails } = compose({ grouped: false, body: "{{num}}" });
    expect(mails.map((mail) => mail.text)).toEqual(["F-1", "F-2", "F-3"]);
  });

  it("never fills in a placeholder that was typed into a record", () => {
    const { mails } = compose({
      records: [{ mail: "ann@example.test", num: "{{due}} {{count}}", due: 7 }],
      body: "{{#each}}{{num}}{{/each}}|{{num}}",
    });
    expect(mails[0]!.text).toBe("{{due}} {{count}}|{{due}} {{count}}");
  });

  it("knows whether a body repeats", () => {
    expect(repeats("a {{#each}}\nb\n{{/each}}")).toBe(true);
    expect(repeats("a {{#each}} b")).toBe(false);
  });
});

describe("readMailFiles", () => {
  const read = async (key: string, max: number) =>
    key.endsWith("gone.txt") ? null : max < 10 * 1024 * 1024 ? "too-large" : Buffer.alloc(9 << 20);

  it("reads the workspace's files", async () => {
    const [one] = await readMailFiles("ws_a", [file("a.txt")], read as never);
    expect(one).toMatchObject({ filename: "a.txt", contentType: "text/plain" });
  });

  it.each([
    ["another workspace's file", [{ url: "/files/ws_b/a.txt", name: "a" }], "not a file stored"],
    ["a web address", [{ url: "https://example.test/a", name: "a" }], "not a file stored"],
    ["a file that is gone", [file("gone.txt")], "no longer in storage"],
    ["too much together", [file("a.txt"), file("b.txt")], `over ${MAX_ATTACHED_MB} MB`],
  ])("refuses the message for %s", async (_what, files, says) => {
    await expect(readMailFiles("ws_a", files, read as never)).rejects.toThrow(says);
  });
});
