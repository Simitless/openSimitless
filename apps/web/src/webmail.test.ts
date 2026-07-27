import { describe, expect, it } from "vitest";
import { webmailLinks } from "./webmail";

describe("webmail compose links (B18 P2)", () => {
  it("single recipient goes in `to`", () => {
    const [gmail] = webmailLinks({ addresses: ["a@x.io"], subject: "Hi" });
    expect(gmail!.href).toBe("https://mail.google.com/mail/?view=cm&fs=1&to=a%40x.io&su=Hi");
  });

  it("several recipients go in `bcc`, never `to`", () => {
    const links = webmailLinks({ addresses: ["a@x.io", "b@y.io"], subject: "News" });
    for (const link of links) {
      expect(link.href).toContain("bcc=a%40x.io%2Cb%40y.io");
      expect(link.href).not.toContain("to=");
    }
    expect(links.map((link) => link.name)).toEqual(["Gmail", "Outlook", "Yahoo"]);
  });

  it("subject is optional and encoded", () => {
    const [gmail] = webmailLinks({ addresses: ["a@x.io"], subject: "50% off & more" });
    expect(gmail!.href).toContain("su=50%25+off+%26+more");
    const [plain] = webmailLinks({ addresses: ["a@x.io"] });
    expect(plain!.href).not.toContain("su=");
  });

  it("no addresses → no links", () => {
    expect(webmailLinks({ addresses: [] })).toEqual([]);
  });
});
