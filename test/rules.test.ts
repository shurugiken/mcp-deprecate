import { describe, it, expect } from "vitest";
import { rules, advisories } from "../src/rules.js";

describe("rule table", () => {
  it("has unique ids", () => {
    const ids = rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("compiles every pattern as a valid regex", () => {
    for (const r of rules) {
      for (const p of r.patterns) {
        expect(() => new RegExp(p, "g")).not.toThrow();
      }
    }
  });

  it("keeps severity consistent with lifecycle kind", () => {
    for (const r of rules) {
      if (r.kind === "removed") expect(r.severity).toBe("error");
      else expect(r.severity).toBe("warning");
    }
  });

  it("gives every rule a SEP, summary, and migration guidance", () => {
    for (const r of rules) {
      expect(r.sep).toMatch(/^(SEP-\d+|PR #\d+)$/);
      expect(r.summary.length).toBeGreaterThan(0);
      expect(r.replacement.length).toBeGreaterThan(0);
      expect(r.patterns.length).toBeGreaterThan(0);
    }
  });

  it("exposes non-detectable advisories", () => {
    expect(advisories.length).toBeGreaterThan(0);
    for (const a of advisories) {
      expect(a.title.length).toBeGreaterThan(0);
      expect(a.detail.length).toBeGreaterThan(0);
    }
  });
});
