#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createRequire } from "node:module";

import { scanPath, summarize } from "./scanner.js";
import { render } from "./report.js";
import { rules, advisories, SPEC_TARGET } from "./rules.js";

const VERSION: string = (createRequire(import.meta.url)("../package.json") as { version: string })
  .version;

const server = new McpServer({
  name: "mcp-deprecate",
  version: VERSION,
});

const formatEnum = z.enum(["text", "md", "json"]);

server.registerTool(
  "scan_source",
  {
    title: "Scan MCP source for deprecations",
    description:
      `Scan a file or directory for MCP protocol features deprecated or removed by the ${SPEC_TARGET} spec. Returns a formatted migration report. ⚠ SECURITY: reads any path provided — expose only to trusted clients.`,
    inputSchema: {
      path: z.string().describe("File or directory to scan."),
      format: formatEnum.optional().describe("Output format (default: md)."),
    },
  },
  async ({ path, format }) => {
    try {
      const findings = await scanPath(path);
      const text = render(findings, { format: format ?? "md", target: path });
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return {
        content: [{ type: "text", text: `Cannot scan "${path}": ${(e as Error).message}` }],
        isError: true,
      };
    }
  },
);

server.registerTool(
  "check_spec_compat",
  {
    title: "Check MCP spec compatibility",
    description:
      `Return a compact compatibility summary (counts of breaking errors and deprecation warnings) for the ${SPEC_TARGET} spec. ⚠ SECURITY: reads any path provided — expose only to trusted clients.`,
    inputSchema: {
      path: z.string().describe("File or directory to scan."),
    },
  },
  async ({ path }) => {
    try {
      const findings = await scanPath(path);
      const s = summarize(findings);
      const compatible = s.errors === 0;
      const payload = {
        specTarget: SPEC_TARGET,
        compatible,
        ...s,
        verdict: compatible
          ? s.warnings === 0
            ? "No known markers of removed or deprecated features."
            : "No breaking removals, but deprecated features are in use — plan migration."
          : "Uses features removed in the release candidate — breaking against a final-spec server.",
      };
      return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
    } catch (e) {
      return {
        content: [{ type: "text", text: `Cannot scan "${path}": ${(e as Error).message}` }],
        isError: true,
      };
    }
  },
);

server.registerTool(
  "list_rules",
  {
    title: "List deprecation rules",
    description:
      "List the rule table this scanner enforces (removed and deprecated features, with SEP references) plus the non-statically-detectable advisories.",
    inputSchema: {},
  },
  async () => {
    const payload = {
      specTarget: SPEC_TARGET,
      rules: rules.map((r) => ({
        id: r.id,
        feature: r.feature,
        kind: r.kind,
        severity: r.severity,
        sep: r.sep,
        summary: r.summary,
      })),
      advisories,
    };
    return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
  },
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`mcp-deprecate-server: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
