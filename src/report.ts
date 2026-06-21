import { advisories, SPEC_TARGET, DEPRECATION_WINDOW_MONTHS } from "./rules.js";
import { summarize, type Finding } from "./scanner.js";

export type ReportFormat = "text" | "md" | "json";

export interface ReportOptions {
  format?: ReportFormat;
  /** Include the non-statically-detectable advisory checklist. */
  showAdvisories?: boolean;
  /** Label for the scanned target (path). */
  target?: string;
}

export function render(findings: Finding[], opts: ReportOptions = {}): string {
  const format = opts.format ?? "text";
  const showAdvisories = opts.showAdvisories ?? true;
  if (format === "json") return renderJson(findings, showAdvisories);
  if (format === "md") return renderMarkdown(findings, opts.target, showAdvisories);
  return renderText(findings, opts.target, showAdvisories);
}

function renderJson(findings: Finding[], showAdvisories: boolean): string {
  return JSON.stringify(
    {
      specTarget: SPEC_TARGET,
      summary: summarize(findings),
      findings,
      advisories: showAdvisories ? advisories : [],
    },
    null,
    2,
  );
}

const ERROR_TAG = "ERROR  ";
const WARN_TAG = "WARNING";

function renderText(findings: Finding[], target: string | undefined, showAdvisories: boolean): string {
  const s = summarize(findings);
  const lines: string[] = [];
  lines.push(`mcp-deprecate — MCP ${SPEC_TARGET} migration scan`);
  if (target) lines.push(`target: ${target}`);
  lines.push("");

  if (findings.length === 0) {
    lines.push("No deprecated or removed protocol features detected.");
    lines.push("(Signature-based scan — absence of markers is not a proof of compatibility.)");
  } else {
    let currentFile = "";
    for (const f of findings) {
      if (f.file !== currentFile) {
        currentFile = f.file;
        lines.push(`${f.file}`);
      }
      const tag = f.severity === "error" ? ERROR_TAG : WARN_TAG;
      lines.push(`  ${tag} ${f.line}:${f.column}  ${f.feature}  [${f.ruleId} · ${f.sep}]`);
      lines.push(`          ${f.summary}`);
      lines.push(`          → ${f.replacement}`);
    }
  }

  lines.push("");
  lines.push(
    `Summary: ${s.errors} error(s), ${s.warnings} warning(s) across ${s.filesWithFindings} file(s).`,
  );
  lines.push(
    `  error   = removed in ${SPEC_TARGET} (breaking against a final-spec server).`,
  );
  lines.push(
    `  warning = deprecated; still works. Earliest removal varies by feature — at least ${DEPRECATION_WINDOW_MONTHS} months for most, shorter for some (e.g. HTTP+SSE); see the linked SEP.`,
  );

  if (showAdvisories) {
    lines.push("");
    lines.push("Manual review — changes with no reliable static signature:");
    for (const a of advisories) {
      lines.push(`  • ${a.title} [${a.sep}]`);
      lines.push(`      ${a.detail}`);
    }
  }

  return lines.join("\n");
}

function renderMarkdown(
  findings: Finding[],
  target: string | undefined,
  showAdvisories: boolean,
): string {
  const s = summarize(findings);
  const md: string[] = [];
  md.push(`# MCP ${SPEC_TARGET} migration checklist`);
  md.push("");
  if (target) md.push(`**Target:** \`${target}\`  `);
  md.push(
    `**Result:** ${s.errors} error(s) · ${s.warnings} warning(s) · ${s.filesWithFindings} file(s)`,
  );
  md.push("");
  md.push(
    `- **error** — removed in ${SPEC_TARGET}; breaking against a final-spec server.`,
  );
  md.push(
    `- **warning** — deprecated; still works. Earliest removal varies by feature — at least ${DEPRECATION_WINDOW_MONTHS} months for most, shorter for some (e.g. HTTP+SSE); see the linked SEP.`,
  );
  md.push("");

  if (findings.length === 0) {
    md.push("✅ No deprecated or removed protocol features detected.");
    md.push("");
    md.push("> Signature-based scan — absence of markers is not a proof of compatibility.");
    md.push("");
  } else {
    md.push("## Findings");
    md.push("");
    md.push("| | Location | Feature | Rule | SEP |");
    md.push("|---|---|---|---|---|");
    for (const f of findings) {
      const icon = f.severity === "error" ? "🔴" : "🟡";
      const loc = `${f.file}:${f.line}`.replace(/`/g, "\\`").replace(/\|/g, "\\|");
      md.push(`| ${icon} | \`${loc}\` | ${f.feature} | \`${f.ruleId}\` | ${f.sep} |`);
    }
    md.push("");
    md.push("## How to fix");
    md.push("");
    const seen = new Set<string>();
    for (const f of findings) {
      if (seen.has(f.ruleId)) continue;
      seen.add(f.ruleId);
      md.push(`### ${f.severity === "error" ? "🔴" : "🟡"} ${f.feature} \`${f.ruleId}\``);
      md.push("");
      md.push(`${f.summary} ([${f.sep}](${f.docs}))`);
      md.push("");
      md.push(`**Migrate:** ${f.replacement}`);
      md.push("");
    }
  }

  if (showAdvisories) {
    md.push("## Manual review (no reliable static signature)");
    md.push("");
    for (const a of advisories) {
      md.push(`- [ ] **${a.title}** (${a.sep}) — ${a.detail}`);
    }
    md.push("");
  }

  return md.join("\n");
}
