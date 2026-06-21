// A deliberately out-of-date MCP server fixture. Every block below uses a
// feature the 2026-07-28 RC removed or deprecated. Used by the test suite to
// confirm the scanner fires. This file is scanned as text, not executed.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import {
  InitializeRequestSchema,
  CreateMessageRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const server = new Server({ name: "legacy", version: "0.1.0" });

// REMOVED: the initialize handshake.
server.setRequestHandler(InitializeRequestSchema, async () => ({ capabilities: {} }));

// REMOVED: protocol-level sessions / Mcp-Session-Id header.
const sessionHeader = req.headers["Mcp-Session-Id"];

// REMOVED: logging/setLevel.
await client.request({ method: "logging/setLevel", params: { level: "debug" } });

// REMOVED: resources/subscribe.
await client.request({ method: "resources/subscribe", params: { uri } });

// REMOVED: SSE resumability.
const lastId = req.headers["Last-Event-ID"];

// REMOVED: tasks/list.
await client.request({ method: "tasks/list", params: {} });

// REMOVED: custom error code -32002 for missing resources.
throw new McpError(-32002, "resource not found");

// REMOVED: server-initiated sampling request.
await server.request({ method: "sampling/createMessage", params: {} });

// DEPRECATED: Sampling capability schema.
server.setRequestHandler(CreateMessageRequestSchema, async () => ({}));

// DEPRECATED: HTTP+SSE transport.
const transport = new SSEServerTransport("/messages", res);

// DEPRECATED: includeContext values.
const samplingOpts = { includeContext: "thisServer" };
