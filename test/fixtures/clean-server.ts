// A minimal, RC-compliant MCP server fixture. Contains none of the deprecated
// or removed protocol markers — scanning it should produce zero findings.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "clean", version: "1.0.0" });

server.registerTool(
  "echo",
  {
    title: "Echo",
    description: "Return the input unchanged.",
    inputSchema: { value: z.string() },
  },
  async ({ value }) => ({ content: [{ type: "text", text: value }] }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
