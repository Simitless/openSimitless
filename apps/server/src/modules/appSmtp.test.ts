import { describe, expect, it } from "vitest";
import { asAppSmtp } from "./appSmtp";

describe("asAppSmtp (M22 per-app SMTP settings)", () => {
  it("parses complete settings", () => {
    expect(asAppSmtp({ host: "smtp.example.com", port: 587, user: "u", pass: "p" })).toEqual({
      host: "smtp.example.com",
      port: 587,
      user: "u",
      pass: "p",
    });
  });

  it("coerces string ports and defaults missing credentials", () => {
    expect(asAppSmtp({ host: "smtp.example.com", port: "465" })).toEqual({
      host: "smtp.example.com",
      port: 465,
      user: "",
      pass: "",
    });
  });

  it("rejects unusable values", () => {
    expect(asAppSmtp(null)).toBeNull();
    expect(asAppSmtp("smtp.example.com")).toBeNull();
    expect(asAppSmtp({ host: "", port: 587 })).toBeNull();
    expect(asAppSmtp({ host: "smtp.example.com", port: 0 })).toBeNull();
    expect(asAppSmtp({ host: "smtp.example.com", port: "not-a-port" })).toBeNull();
  });
});
