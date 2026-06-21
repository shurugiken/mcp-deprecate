/**
 * Rule table for the MCP 2026-07-28 specification release candidate.
 *
 * Every rule is sourced from the official changelog
 * (https://modelcontextprotocol.io/specification/draft/changelog) and the RC
 * announcement (https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/).
 *
 * Two severities, and the distinction matters:
 *   - "removed"  -> severity "error":   breaking. The feature is gone in the RC;
 *                                       code using it fails against a 2026-07-28 server.
 *   - "deprecated" -> severity "warning": still works. Annotation-only under the
 *                                       feature lifecycle policy (SEP-2596); a feature
 *                                       must stay Deprecated >= 12 months before it is
 *                                       eligible for removal. Plan the migration, don't panic.
 *
 * Detection is signature-based (distinctive protocol method strings, headers,
 * error codes, and official TypeScript SDK schema symbols). This favors precision
 * over recall: a clean scan is not a proof of compatibility, only the absence of
 * known high-signal markers. AST-based call-site analysis is planned for v2.
 *
 * Scoping note: auth-layer deprecations (e.g. OAuth 2.0 Dynamic Client
 * Registration, PR #2858) are surfaced as advisories rather than rules — they
 * have no reliable SDK-symbol signature and overlap heavily with non-MCP OAuth
 * code, so a rule would be noisier than useful.
 */

export type Severity = "error" | "warning";
export type Kind = "removed" | "deprecated";
export type Confidence = "high" | "medium";

export interface Rule {
  /** Stable rule id, e.g. "mcp-2567-session-id". */
  id: string;
  /** Human-readable feature name. */
  feature: string;
  /** Lifecycle state in the 2026-07-28 RC. */
  kind: Kind;
  /** error = breaking now; warning = deprecated, still works. */
  severity: Severity;
  /** Originating Spec Enhancement Proposal. */
  sep: string;
  /** Spec revision this tool targets (always SPEC_TARGET). Earlier original-deprecation dates, if any, live in `summary`. */
  specVersion: string;
  /** One-line description of what changed. */
  summary: string;
  /** Migration guidance. */
  replacement: string;
  /** Confidence that a match is a true positive. */
  confidence: Confidence;
  /** Regex source strings; a line matching ANY pattern flags the rule once. */
  patterns: string[];
  /** Reference URL. */
  docs: string;
}

/** The spec revision this tool targets — the 2026-07-28 release candidate. */
export const SPEC_TARGET = "2026-07-28";

/**
 * Default minimum window (months) a feature stays Deprecated before removal (SEP-2596).
 * Some features differ from this floor via a transition provision — e.g. the HTTP+SSE
 * transport (deprecated 2025-03-26, before this policy) is removable three months after
 * SEP-2596 reaches Final (see mcp-2596-http-sse-transport).
 */
export const DEPRECATION_WINDOW_MONTHS = 12;

const CHANGELOG = "https://modelcontextprotocol.io/specification/draft/changelog";

export const rules: Rule[] = [
  // ---------------------------------------------------------------------------
  // REMOVED — breaking changes (severity: error)
  // ---------------------------------------------------------------------------
  {
    id: "mcp-2567-session-id",
    feature: "Mcp-Session-Id header / protocol-level sessions",
    kind: "removed",
    severity: "error",
    sep: "SEP-2567",
    specVersion: SPEC_TARGET,
    summary:
      "Protocol-level sessions and the Mcp-Session-Id header are removed from the Streamable HTTP transport.",
    replacement:
      "Use explicit, server-minted handles (e.g. a task handle or session token returned by a tool) passed back as ordinary tool arguments on later calls. Do not rely on per-connection server state.",
    confidence: "high",
    patterns: [
      "(?<![\\w-])Mcp-Session-Id(?![\\w-])",
      "(?<![\\w-])mcp-session-id(?![\\w-])",
      "(?<![\\w-])MCP-SESSION-ID(?![\\w-])",
    ],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2575-initialize",
    feature: "initialize / notifications/initialized handshake",
    kind: "removed",
    severity: "error",
    sep: "SEP-2575",
    specVersion: SPEC_TARGET,
    summary:
      "MCP is now stateless: the initialize / notifications/initialized handshake is removed.",
    replacement:
      "Carry protocol version, client identity, and capabilities in _meta on every request (io.modelcontextprotocol/protocolVersion, /clientInfo, /clientCapabilities). Servers MUST implement server/discover for capability negotiation (clients MAY call it); version mismatches return UnsupportedProtocolVersionError.",
    confidence: "high",
    patterns: [
      "\\bInitializeRequestSchema\\b",
      "\\bInitializedNotificationSchema\\b",
      "notifications/initialized(?![\\w/.#?-])",
    ],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2575-ping",
    feature: "ping method",
    kind: "removed",
    severity: "error",
    sep: "SEP-2575",
    specVersion: SPEC_TARGET,
    summary: "The ping method is removed.",
    replacement:
      "Drop ping-based liveness checks; rely on ordinary request/response and transport-level health. There is no protocol-level ping in the stateless model.",
    confidence: "high",
    patterns: ["\\bPingRequestSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2575-logging-setlevel",
    feature: "logging/setLevel",
    kind: "removed",
    severity: "error",
    sep: "SEP-2575",
    specVersion: SPEC_TARGET,
    summary:
      "logging/setLevel is removed. Log level is now set per-request via io.modelcontextprotocol/logLevel in _meta.",
    replacement:
      "Set log level per request in _meta (io.modelcontextprotocol/logLevel). Servers MUST NOT emit notifications/message for requests that did not include this field.",
    confidence: "high",
    patterns: ["logging/setLevel(?![\\w/.#?-])", "\\bSetLevelRequestSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2575-roots-list-changed",
    feature: "notifications/roots/list_changed",
    kind: "removed",
    severity: "error",
    sep: "SEP-2575",
    specVersion: SPEC_TARGET,
    summary: "The notifications/roots/list_changed notification is removed.",
    replacement:
      "This specific notification is REMOVED (breaking). The broader Roots feature is separately deprecated under SEP-2577 — still functional, but don't adopt it in new code. Pass directories/files as tool parameters, resource URIs, or server configuration instead of tracking a roots list.",
    confidence: "high",
    patterns: ["notifications/roots/list_changed(?![\\w/.#?-])", "\\bRootsListChangedNotificationSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2575-resource-subscribe",
    feature: "resources/subscribe & resources/unsubscribe",
    kind: "removed",
    severity: "error",
    sep: "SEP-2575",
    specVersion: SPEC_TARGET,
    summary:
      "The HTTP GET stream plus resources/subscribe and resources/unsubscribe are replaced by subscriptions/listen.",
    replacement:
      "Open a single long-lived POST-response stream via subscriptions/listen and opt in to notification types (toolsListChanged, promptsListChanged, resourcesListChanged, resourceSubscriptions).",
    confidence: "high",
    patterns: [
      "resources/subscribe(?![\\w/.#?-])",
      "resources/unsubscribe(?![\\w/.#?-])",
      "\\bSubscribeRequestSchema\\b",
      "\\bUnsubscribeRequestSchema\\b",
    ],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2575-last-event-id",
    feature: "SSE stream resumability (Last-Event-ID)",
    kind: "removed",
    severity: "error",
    sep: "SEP-2575",
    specVersion: SPEC_TARGET,
    summary:
      "SSE stream resumability and message redelivery (the Last-Event-ID header and SSE event IDs) are removed from Streamable HTTP.",
    replacement:
      "A broken response stream loses the in-flight request; re-issue it as a new request with a new request ID. Do not depend on Last-Event-ID resumption.",
    confidence: "high",
    patterns: [
      "(?<![\\w-])Last-Event-ID(?![\\w-])",
      "(?<![\\w-])last-event-id(?![\\w-])",
      "(?<![\\w-])LAST-EVENT-ID(?![\\w-])",
    ],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2322-elicitation-complete",
    feature: "notifications/elicitation/complete & elicitationId",
    kind: "removed",
    severity: "error",
    sep: "SEP-2322",
    specVersion: SPEC_TARGET,
    summary:
      "The notifications/elicitation/complete notification and the elicitationId field of URL-mode elicitation requests (both added in 2025-11-25) are removed under the Multi Round-Trip Requests (MRTR) pattern.",
    replacement:
      "Under MRTR the client learns an out-of-band outcome by retrying the original request. Encode any correlation identifier you need in requestState instead of elicitationId.",
    confidence: "high",
    patterns: [
      "notifications/elicitation/complete(?![\\w/.#?-])",
      "\\belicitationId\\b",
      "\\bElicitationCompleteNotificationSchema\\b",
    ],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2322-server-initiated",
    feature: "Server-initiated requests (sampling/createMessage, elicitation/create)",
    kind: "removed",
    severity: "error",
    sep: "SEP-2322",
    specVersion: SPEC_TARGET,
    summary:
      "Server-initiated requests are replaced by the Multi Round-Trip Requests (MRTR) pattern. Servers no longer push sampling/createMessage or elicitation/create at the client. (Server-initiated roots/list is likewise replaced; Roots usage is surfaced by the Roots deprecation rule rather than flagged here, since a bare roots/list string cannot be told apart from compliant deprecated-Roots usage.)",
    replacement:
      "Return an InputRequiredResult (resultType: \"input_required\") whose inputRequests carries what you need; the client replies with inputResponses on a retry of the original request.",
    confidence: "medium",
    patterns: ["sampling/createMessage(?![\\w/.#?-])", "elicitation/create(?![\\w/.#?-])"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2663-tasks-list",
    feature: "tasks/list",
    kind: "removed",
    severity: "error",
    sep: "SEP-2663",
    specVersion: SPEC_TARGET,
    summary:
      "tasks/list is removed from the redesigned Tasks extension (scoping issues without sessions).",
    replacement:
      "Track task handles you returned rather than listing them. Use tasks/get to poll, tasks/update for client-to-server input, and tasks/cancel.",
    confidence: "high",
    patterns: ["tasks/list(?![\\w/.#?-])", "\\bListTasksRequestSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2663-tasks-result",
    feature: "tasks/result (blocking)",
    kind: "removed",
    severity: "error",
    sep: "SEP-2663",
    specVersion: SPEC_TARGET,
    summary:
      "The blocking tasks/result method is replaced by polling. Experimental tasks moved out of core into the io.modelcontextprotocol/tasks extension.",
    replacement:
      "Poll with tasks/get instead of blocking on tasks/result. Use tasks/update for client-to-server input and tasks/cancel to abort in-flight tasks. Anyone who shipped against the 2025-11-25 experimental Tasks API must migrate.",
    confidence: "high",
    patterns: ["tasks/result(?![\\w/.#?-])"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2164-error-32002",
    feature: "Resource-not-found error code -32002",
    kind: "removed",
    severity: "error",
    sep: "SEP-2164",
    specVersion: SPEC_TARGET,
    summary:
      "The resource-not-found error code changes from the MCP-custom -32002 to the JSON-RPC standard -32602 (Invalid Params).",
    replacement:
      "Return -32602 (Invalid Params) for a missing resource, aligning with the JSON-RPC 2.0 specification. (The unrelated -32001/-32003/-32004 renumbering is covered separately under SEP-2575.)",
    confidence: "medium",
    patterns: ["(?<![\\w-])-32002(?![\\w.-])"],
    // Verified: PR #2164 is titled "SEP-2164: Standardize resource not found error
    // code (-32602)". The changelog prose omits the SEP number inline, so we link the PR.
    docs: "https://github.com/modelcontextprotocol/modelcontextprotocol/pull/2164",
  },
  {
    id: "mcp-2322-error-32042",
    feature: "URL-elicitation-required error code -32042",
    kind: "removed",
    severity: "error",
    sep: "SEP-2322",
    specVersion: SPEC_TARGET,
    summary:
      "The -32042 'URL elicitation required' error code (2025-11-25 experimental only) is removed; implementations MUST NOT emit it.",
    replacement:
      "Drop -32042. URL-mode elicitation is replaced by the Multi Round-Trip Requests (MRTR) pattern (SEP-2322).",
    confidence: "medium",
    patterns: ["(?<![\\w-])-32042(?![\\w.-])"],
    docs: CHANGELOG,
  },

  // ---------------------------------------------------------------------------
  // DEPRECATED — still works, plan migration (severity: warning)
  // ---------------------------------------------------------------------------
  {
    id: "mcp-2577-sampling",
    feature: "Sampling",
    kind: "deprecated",
    severity: "warning",
    sep: "SEP-2577",
    specVersion: SPEC_TARGET,
    summary:
      "The Sampling feature is deprecated (annotation-only, still functional). New implementations should not adopt it.",
    replacement:
      "Integrate directly with an LLM provider API instead of Sampling. Note: the server-initiated sampling/createMessage flow also moves to the MRTR pattern (SEP-2322).",
    confidence: "high",
    patterns: ["\\bCreateMessageRequestSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2577-roots",
    feature: "Roots",
    kind: "deprecated",
    severity: "warning",
    sep: "SEP-2577",
    specVersion: SPEC_TARGET,
    summary:
      "The Roots feature is deprecated (annotation-only, still functional). New implementations should not adopt it.",
    replacement:
      "Pass directories or files via tool parameters, resource URIs, or server configuration instead of Roots. Note: server-initiated roots/list (a server using ListRootsRequestSchema to call the client) is REMOVED under SEP-2322 — breaking, not merely deprecated; only client-side Roots support is deprecated-but-functional.",
    confidence: "high",
    patterns: ["\\bListRootsRequestSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2577-logging",
    feature: "Logging (protocol-level)",
    kind: "deprecated",
    severity: "warning",
    sep: "SEP-2577",
    specVersion: SPEC_TARGET,
    summary:
      "Protocol-level Logging is deprecated (annotation-only, still functional). New implementations should not adopt it.",
    replacement:
      "Log to stderr for stdio transports, or use OpenTelemetry for structured observability instead of protocol-level logging.",
    confidence: "high",
    patterns: ["\\bLoggingMessageNotificationSchema\\b"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2596-http-sse-transport",
    feature: "HTTP+SSE transport",
    kind: "deprecated",
    severity: "warning",
    sep: "SEP-2596",
    // Targets the RC; this transport was originally deprecated 2025-03-26 (see summary).
    specVersion: SPEC_TARGET,
    summary:
      "The HTTP+SSE transport (deprecated since 2025-03-26) is reclassified as Deprecated under the feature lifecycle policy.",
    replacement:
      "Migrate to the Streamable HTTP transport. Earliest removal: three months after SEP-2596 reaches Final — sooner than the standard 12-month window. The deprecated features registry (modelcontextprotocol.io/specification/draft/deprecated) is the authoritative source for the exact date.",
    confidence: "high",
    patterns: ["(?<![\\w])SSEServerTransport(?![\\w])", "(?<![\\w])SSEClientTransport(?![\\w])"],
    docs: CHANGELOG,
  },
  {
    id: "mcp-2596-include-context",
    feature: 'includeContext "thisServer" / "allServers"',
    kind: "deprecated",
    severity: "warning",
    sep: "SEP-2596",
    // Targets the RC; originally deprecated 2025-11-25 (see summary).
    specVersion: SPEC_TARGET,
    summary:
      'The includeContext values "thisServer" and "allServers" (soft-deprecated since 2025-11-25) are now Deprecated. They will be removed no later than the Sampling feature.',
    replacement:
      'Omit includeContext or use "none".',
    confidence: "medium",
    patterns: ["(?<![\\w])[\"'`]?includeContext[\"'`]?\\s*[:=]\\s*[\"'`](thisServer|allServers)[\"'`]"],
    docs: CHANGELOG,
  },
];

export interface Advisory {
  title: string;
  sep: string;
  detail: string;
}

/**
 * Changes that matter for migration but have no reliable static signature.
 * Always surfaced in the report so the checklist is honest about its blind spots.
 */
export const advisories: Advisory[] = [
  {
    title: "All results must carry a resultType field",
    sep: "SEP-2322",
    detail:
      'Servers MUST include resultType ("complete" or "input_required") on every result. Clients MUST treat results from earlier-protocol servers that omit it as "complete".',
  },
  {
    title: "Servers MUST implement server/discover",
    sep: "SEP-2575",
    detail:
      "server/discover advertises supported protocol versions, capabilities, and identity. Clients may call it for up-front version selection or as a STDIO backward-compat probe.",
  },
  {
    title: "List/read results must carry ttlMs and cacheScope (CacheableResult)",
    sep: "SEP-2549",
    detail:
      "tools/list, prompts/list, resources/list, resources/read, and resources/templates/list must return ttlMs (freshness hint) and cacheScope (\"public\"|\"private\").",
  },
  {
    title: "Streamable HTTP POST requires Mcp-Method and Mcp-Name headers",
    sep: "SEP-2243",
    detail:
      "Add the standard Mcp-Method and Mcp-Name headers on Streamable HTTP POST requests; custom headers from tool parameters use x-mcp-header.",
  },
  {
    title: "Error code renumbering",
    sep: "2026-07-28 RC",
    detail:
      "HeaderMismatch -32001 -> -32020, MissingRequiredClientCapability -32003 -> -32021, UnsupportedProtocolVersion -32004 -> -32022. Range -32020..-32099 is now reserved for the MCP spec. (The -32002 resource-not-found code is separately changed to -32602 — see the mcp-2164-error-32002 rule.)",
  },
  {
    title: "OAuth 2.0 Dynamic Client Registration (RFC 7591) is deprecated",
    sep: "PR #2858",
    detail:
      "Prefer Client ID Metadata Documents for client registration. DCR remains for backward compatibility with authorization servers that do not support CIMD.",
  },
];
