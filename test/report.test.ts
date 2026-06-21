import { describe, it, expect } from "vitest";
import { render } from "../src/report.js";
import { scanContent } from "../src/scanner.js";

const findings = scanContent(
  'h["Mcp-Session-Id"]; call("logging/setLevel"); t = new SSEServerTransport()',
  "x.ts",
);

describe("render", () => {
  it("emits valid JSON with a summary", () => {
    const obj = JSON.parse(render(findings, { format: "json" }));
    expect(obj.specTarget).toBe("2026-07-28");
    expect(obj.summary.total).toBe(findings.length);
    expect(Array.isArray(obj.findings)).toBe(true);
    expect(obj.advisories.length).toBeGreaterThan(0);
  });

  it("omits advisories when asked", () => {
    const obj = JSON.parse(render(findings, { format: "json", showAdvisories: false }));
    expect(obj.advisories).toHaveLength(0);
  });

  it("emits markdown with a heading and the offending token", () => {
    const md = render(findings, { format: "md", target: "x.ts" });
    expect(md).toContain("# MCP 2026-07-28 migration checklist");
    expect(md).toContain("Mcp-Session-Id");
  });

  it("summarizes counts in text format", () => {
    const txt = render(findings, { format: "text" });
    expect(txt).toMatch(/Summary: \d+ error\(s\), \d+ warning\(s\)/);
  });

  it("renders a friendly message for a clean scan", () => {
    const md = render([], { format: "md" });
    expect(md).toContain("No deprecated or removed protocol features");
    // blank line before the heading so CommonMark doesn't fold it into the blockquote
    expect(md).toContain("\n\n## Manual review");
  });
});
