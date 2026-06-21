import { describe, it, expect } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scanContent, scanPath, summarize } from "../src/scanner.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => path.join(here, "fixtures", name);

describe("scanContent", () => {
  it("flags Mcp-Session-Id as a breaking error", () => {
    const f = scanContent('const id = headers["Mcp-Session-Id"];', "x.ts");
    expect(f).toHaveLength(1);
    expect(f[0]!.ruleId).toBe("mcp-2567-session-id");
    expect(f[0]!.severity).toBe("error");
  });

  it("reports 1-based line and column", () => {
    const f = scanContent("\n  logging/setLevel", "x.ts");
    expect(f[0]!.line).toBe(2);
    expect(f[0]!.column).toBe(3);
  });

  it("matches the -32002 error code precisely", () => {
    expect(scanContent("return error(-32002)", "x.ts")).toHaveLength(1);
    expect(scanContent("return -32002", "x.ts")).toHaveLength(1); // space before the minus must still fire
    expect(scanContent("const code = -32002", "x.ts")).toHaveLength(1);
    expect(scanContent("return error(-320021)", "x.ts")).toHaveLength(0);
    expect(scanContent("return error(-32602)", "x.ts")).toHaveLength(0);
    expect(scanContent("foo-32002", "x.ts")).toHaveLength(0); // hyphen-prefixed identifier
  });

  it("treats deprecated features as warnings", () => {
    const f = scanContent("new SSEServerTransport(path, res)", "x.ts");
    expect(f[0]!.ruleId).toBe("mcp-2596-http-sse-transport");
    expect(f[0]!.severity).toBe("warning");
  });

  it("returns nothing for clean code", () => {
    const f = scanContent('server.registerTool("echo", {}, async () => ({}));', "x.ts");
    expect(f).toHaveLength(0);
  });

  it("lets distinct rules flag the same line", () => {
    const f = scanContent('"Mcp-Session-Id" then "tasks/list"', "x.ts");
    const ids = f.map((x) => x.ruleId);
    expect(ids).toContain("mcp-2567-session-id");
    expect(ids).toContain("mcp-2663-tasks-list");
  });
});

describe("scanPath over fixtures", () => {
  it("finds nothing in the clean fixture", async () => {
    const f = await scanPath(fixture("clean-server.ts"));
    expect(f).toHaveLength(0);
  });

  it("finds both errors and warnings in the legacy fixture", async () => {
    const f = await scanPath(fixture("legacy-server.ts"));
    const s = summarize(f);
    expect(s.errors).toBeGreaterThan(0);
    expect(s.warnings).toBeGreaterThan(0);

    const ids = new Set(f.map((x) => x.ruleId));
    expect(ids.has("mcp-2575-initialize")).toBe(true);
    expect(ids.has("mcp-2164-error-32002")).toBe(true);
    expect(ids.has("mcp-2596-http-sse-transport")).toBe(true);
  });

  it("sorts findings by file then line", async () => {
    const f = await scanPath(fixture("legacy-server.ts"));
    for (let i = 1; i < f.length; i++) {
      expect(f[i]!.line).toBeGreaterThanOrEqual(f[i - 1]!.line);
    }
  });
});

describe("precision — no false positives", () => {
  it("ignores deprecated tokens that appear only in a comment", () => {
    expect(scanContent("// migrated away from logging/setLevel", "x.ts")).toHaveLength(0);
    expect(scanContent("# old: tasks/list", "x.py")).toHaveLength(0);
    expect(scanContent('const u = "http://example.com/Mcp-Session-Id"; // url, not a header', "x.ts"))
      .toHaveLength(1); // the string literal still counts
  });

  it("still flags real code with a trailing comment", () => {
    const f = scanContent("call('logging/setLevel') // TODO remove", "x.ts");
    expect(f).toHaveLength(1);
    expect(f[0]!.ruleId).toBe("mcp-2575-logging-setlevel");
  });

  it("does not flag a non-MCP createMessage() call", () => {
    expect(scanContent("await llm.createMessage({ messages })", "x.ts")).toHaveLength(0);
    expect(scanContent("CreateMessageRequestSchema", "x.ts")[0]!.ruleId).toBe("mcp-2577-sampling");
  });

  it("only flags includeContext paired with a deprecated value", () => {
    expect(scanContent("opts.includeContext = 'none'", "x.ts")).toHaveLength(0);
    expect(scanContent("const region = 'thisServer'", "x.ts")).toHaveLength(0);
    // wildcard-bridge and prefixed-identifier false positives must stay clean
    expect(scanContent('{ includeContext: "none", serverType: "thisServer" }', "x.ts")).toHaveLength(0);
    expect(scanContent('includeContextField = "thisServer"', "x.ts")).toHaveLength(0);
    expect(scanContent('xincludeContext = "thisServer"', "x.ts")).toHaveLength(0);
    expect(scanContent('includeContext: "thisServer"', "x.ts")[0]!.ruleId).toBe(
      "mcp-2596-include-context",
    );
    expect(scanContent('"includeContext": "allServers"', "x.ts")[0]!.ruleId).toBe(
      "mcp-2596-include-context",
    );
  });

  it("anchors slash-delimited method names", () => {
    expect(scanContent('"tasks/listStatus"', "x.ts")).toHaveLength(0);
    expect(scanContent('"resources/subscriber"', "x.ts")).toHaveLength(0);
    expect(scanContent('"tasks/list"', "x.ts")[0]!.ruleId).toBe("mcp-2663-tasks-list");
  });

  it("no longer mislabels deprecated roots/list as a removal error", () => {
    expect(scanContent('"roots/list"', "x.ts")).toHaveLength(0);
    const changed = scanContent('"notifications/roots/list_changed"', "x.ts");
    expect(changed).toHaveLength(1);
    expect(changed[0]!.ruleId).toBe("mcp-2575-roots-list-changed");
  });

  it("anchors elicitationId on both sides", () => {
    expect(scanContent("obj.elicitationIdType = 1", "x.ts")).toHaveLength(0);
    expect(scanContent("const _elicitationId = 1", "x.ts")).toHaveLength(0);
    expect(scanContent('"elicitationId"', "x.ts")[0]!.ruleId).toBe("mcp-2322-elicitation-complete");
  });

  it("does not fire on invented sub-paths of tasks methods", () => {
    expect(scanContent('"tasks/list/summary"', "x.ts")).toHaveLength(0);
    expect(scanContent('"tasks/result/data"', "x.ts")).toHaveLength(0);
  });

  it("does not fire on dot-suffixed (filename-like) method strings", () => {
    expect(scanContent('"see logging/setLevel.yaml"', "x.ts")).toHaveLength(0);
    expect(scanContent('"notifications/roots/list_changed.md"', "x.ts")).toHaveLength(0);
    expect(scanContent('"resources/subscribe.ts"', "x.ts")).toHaveLength(0);
  });

  it("does not fire on URL query/fragment suffixes", () => {
    expect(scanContent('"/tasks/list?status=open"', "x.ts")).toHaveLength(0);
    expect(scanContent('fetch("/resources/subscribe#section")', "x.ts")).toHaveLength(0);
  });

  it("flags the removed -32042 URL-elicitation error code", () => {
    expect(scanContent("return error(-32042)", "x.ts")[0]!.ruleId).toBe("mcp-2322-error-32042");
  });

  it("detects ping only via the SDK schema symbol, not raw method strings", () => {
    expect(scanContent("PingRequestSchema", "x.ts")[0]!.ruleId).toBe("mcp-2575-ping");
    expect(scanContent('client.request({ method: "ping" })', "x.ts")).toHaveLength(0);
    expect(scanContent('router.route({ method: "ping" })', "x.ts")).toHaveLength(0);
  });

  it("does not fire on x-prefixed header variants", () => {
    expect(scanContent("req.headers['x-last-event-id']", "x.ts")).toHaveLength(0);
    expect(scanContent("req.headers['x-mcp-session-id']", "x.ts")).toHaveLength(0);
    expect(scanContent('headers["Last-Event-ID"]', "x.ts")[0]!.ruleId).toBe("mcp-2575-last-event-id");
  });

  it("anchors SDK schema symbols and transports to whole identifiers", () => {
    expect(scanContent("class SSEServerTransportWrapper {}", "x.ts")).toHaveLength(0);
    expect(scanContent("new SSEServerTransport()", "x.ts")[0]!.ruleId).toBe("mcp-2596-http-sse-transport");
    expect(scanContent("ElicitationCompleteNotificationSchema", "x.ts")[0]!.ruleId).toBe(
      "mcp-2322-elicitation-complete",
    );
    expect(scanContent("ListTasksRequestSchema", "x.ts")[0]!.ruleId).toBe("mcp-2663-tasks-list");
    expect(scanContent("xInitializeRequestSchema", "x.ts")).toHaveLength(0);
    expect(scanContent("import { InitializeRequestSchema } from 'sdk'", "x.ts")[0]!.ruleId).toBe(
      "mcp-2575-initialize",
    );
  });

  it("matches includeContext deprecated value in a template literal", () => {
    expect(scanContent('includeContext: `thisServer`', "x.ts")[0]!.ruleId).toBe("mcp-2596-include-context");
  });

  it("summarize returns zeros for empty input", () => {
    expect(summarize([])).toEqual({ errors: 0, warnings: 0, total: 0, filesWithFindings: 0 });
  });

  it("strips multi-line block comments across lines", () => {
    const jsdoc = ["/**", " * we removed logging/setLevel here", " * and Mcp-Session-Id", " */", "const x = 1;"].join(
      "\n",
    );
    expect(scanContent(jsdoc, "x.ts")).toHaveLength(0);
    expect(scanContent("/* uses tasks/list */ doThing();", "x.ts")).toHaveLength(0);
  });

  it("reports the leftmost match column when a rule has several patterns", () => {
    const f = scanContent("SetLevelRequestSchema && logging/setLevel", "x.ts");
    expect(f).toHaveLength(1);
    expect(f[0]!.ruleId).toBe("mcp-2575-logging-setlevel");
    expect(f[0]!.column).toBe(1);
  });
});
