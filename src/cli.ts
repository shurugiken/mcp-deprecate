#!/usr/bin/env node
import process from "node:process";
import { createRequire } from "node:module";
import { scanPath, summarize } from "./scanner.js";
import { render, type ReportFormat } from "./report.js";
import { SPEC_TARGET, rules } from "./rules.js";

const VERSION: string = (createRequire(import.meta.url)("../package.json") as { version: string })
  .version;

interface Options {
  path: string;
  format: ReportFormat;
  failOn: "error" | "warning" | "none";
  advisories: boolean;
}

const HELP = `mcp-deprecate v${VERSION}

Scan an MCP server for protocol features deprecated or removed by the
${SPEC_TARGET} specification release candidate, and emit a migration checklist.

USAGE
  mcp-deprecate [path] [options]

ARGUMENTS
  path                 File or directory to scan (default: ".")

OPTIONS
  -f, --format <fmt>   Output format: text | md | json   (default: text)
      --fail-on <lvl>  Exit non-zero on: error | warning | none  (default: error)
      --no-advisories  Hide the manual-review checklist
      --list-rules     Print the full rule table and exit
  -v, --version        Print version and exit
  -h, --help           Print this help and exit

EXIT CODES
  0  no findings at or above the --fail-on level
  1  findings at or above the --fail-on level
  2  usage error or scan failure

EXAMPLES
  mcp-deprecate ./src
  mcp-deprecate . --format md > MIGRATION.md
  mcp-deprecate . --fail-on warning      # strict CI gate
`;

function renderRuleList(): string {
  const lines = [`mcp-deprecate rules — target MCP ${SPEC_TARGET}`, ""];
  for (const r of rules) {
    const tag = r.severity === "error" ? "ERROR  " : "WARNING";
    lines.push(`  ${tag} ${r.id}  [${r.sep}]  ${r.feature}`);
  }
  return lines.join("\n");
}

function parseArgs(argv: string[]): Options | { exit: number; message?: string } {
  const opts: Options = { path: ".", format: "text", failOn: "error", advisories: true };
  let pathSet = false;

  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i] ?? "";
    let inlineValue: string | undefined;
    const eq = arg.indexOf("=");
    if (arg.startsWith("--") && eq !== -1) {
      inlineValue = arg.slice(eq + 1);
      arg = arg.slice(0, eq);
    }
    const takeValue = (): string | undefined => {
      if (inlineValue !== undefined) return inlineValue;
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("-")) return undefined;
      i++;
      return next;
    };

    switch (arg) {
      case "-h":
      case "--help":
        return { exit: 0, message: HELP };
      case "-v":
      case "--version":
        return { exit: 0, message: VERSION };
      case "-f":
      case "--format": {
        const v = takeValue();
        if (v !== "text" && v !== "md" && v !== "json")
          return {
            exit: 2,
            message: `--format expects text|md|json (got "${v ?? ""}"). If that is your path, put it before the flags.`,
          };
        opts.format = v;
        break;
      }
      case "--fail-on": {
        const v = takeValue();
        if (v !== "error" && v !== "warning" && v !== "none")
          return {
            exit: 2,
            message: `--fail-on expects error|warning|none (got "${v ?? ""}"). If that is your path, put it before the flags.`,
          };
        opts.failOn = v;
        break;
      }
      case "--no-advisories":
        opts.advisories = false;
        break;
      case "--list-rules":
        return { exit: 0, message: renderRuleList() };
      default:
        if (arg.startsWith("-")) return { exit: 2, message: `Unknown option: ${arg}` };
        if (pathSet) return { exit: 2, message: `Unexpected argument: ${arg}` };
        opts.path = arg;
        pathSet = true;
    }
  }
  return opts;
}

async function main(): Promise<number> {
  const parsed = parseArgs(process.argv.slice(2));
  if ("exit" in parsed) {
    if (parsed.message) (parsed.exit === 0 ? process.stdout : process.stderr).write(parsed.message + "\n");
    return parsed.exit;
  }

  let findings;
  try {
    findings = await scanPath(parsed.path);
  } catch (err) {
    process.stderr.write(`mcp-deprecate: cannot scan "${parsed.path}": ${(err as Error).message}\n`);
    return 2;
  }

  const out = render(findings, {
    format: parsed.format,
    showAdvisories: parsed.advisories,
    target: parsed.path,
  });
  process.stdout.write(out.replace(/\n+$/, "") + "\n");

  const { errors, warnings } = summarize(findings);
  if (parsed.failOn === "error" && errors > 0) return 1;
  if (parsed.failOn === "warning" && errors + warnings > 0) return 1;
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`mcp-deprecate: ${(err as Error).stack ?? err}\n`);
    process.exit(2);
  },
);
