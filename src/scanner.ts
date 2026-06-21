import { promises as fs } from "node:fs";
import path from "node:path";
import { rules, type Rule, type Severity, type Kind } from "./rules.js";

export interface Finding {
  ruleId: string;
  feature: string;
  severity: Severity;
  kind: Kind;
  sep: string;
  file: string;
  line: number;
  column: number;
  match: string;
  summary: string;
  replacement: string;
  confidence: string;
  docs: string;
}

export interface ScanOptions {
  /** File extensions to scan (with leading dot). */
  exts?: string[];
  /** Directory names to skip. */
  ignoreDirs?: Set<string>;
}

const DEFAULT_EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".json"];
// Skip very large files during directory walks to avoid loading e.g. a bundled
// asset or huge generated .json into memory. An explicitly-passed file that is
// oversized or not a regular file raises an error instead of silently scanning.
const MAX_FILE_BYTES = 2_000_000;
// Guard against pathologically deep trees (a malicious MCP client could point the
// server at thousands of nested dirs and overflow the async call stack).
const MAX_DEPTH = 200;
// Cap total files accumulated so a scan of a huge tree (e.g. an MCP client passing
// "/") can't accumulate unbounded entries in memory.
const MAX_FILES = 10_000;
// Hidden directories (names starting with ".") are skipped unconditionally by
// walk(); this set covers the common non-hidden build/dependency directories.
const DEFAULT_IGNORE = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  "vendor",
  "__pycache__",
]);

// Pre-compile patterns once. A line matching ANY pattern flags the rule a single time.
interface CompiledRule {
  rule: Rule;
  regexes: RegExp[];
}
const compiled: CompiledRule[] = rules.map((rule) => ({
  rule,
  regexes: rule.patterns.map((p) => new RegExp(p, "g")),
}));

function extOf(file: string): string {
  const dot = file.lastIndexOf(".");
  return dot === -1 ? "" : file.slice(dot).toLowerCase();
}

/**
 * Strip comment text so a token mentioned only in a comment is not reported.
 * Tracks multi-line block comments across lines. Quote state is tracked solely to
 * avoid mistaking a `//` or `/*` inside a string literal for a comment delimiter —
 * string CONTENT is not suppressed and still matches rules. (Multi-line template
 * literals are not tracked.)
 */
function stripCommentsForContent(content: string, ext: string): string[] {
  const rawLines = content.split(/\r?\n/);
  if (ext === ".json") return rawLines;
  const py = ext === ".py";
  const out: string[] = [];
  let inBlock = false;

  for (const original of rawLines) {
    let line = original;

    // Continue a block comment opened on a previous line.
    if (!py && inBlock) {
      const end = line.indexOf("*/");
      if (end === -1) {
        out.push("");
        continue;
      }
      line = " ".repeat(end + 2) + line.slice(end + 2);
      inBlock = false;
    }

    let quote = "";
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quote) {
        if (c === "\\") {
          i++;
          continue;
        }
        if (c === quote) quote = "";
        continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        quote = c;
        continue;
      }
      if (py) {
        if (c === "#") {
          line = line.slice(0, i);
          break;
        }
      } else if (c === "/" && line[i + 1] === "/") {
        line = line.slice(0, i);
        break;
      } else if (c === "/" && line[i + 1] === "*") {
        const end = line.indexOf("*/", i + 2);
        if (end === -1) {
          line = line.slice(0, i);
          inBlock = true;
          break;
        }
        // Blank the block in place to preserve column positions.
        line = line.slice(0, i) + " ".repeat(end + 2 - i) + line.slice(end + 2);
        i = end + 1;
      }
    }
    out.push(line);
  }
  return out;
}

/** Scan a single source string. `file` is the label attached to findings. */
export function scanContent(content: string, file: string): Finding[] {
  const ext = extOf(file);
  const noBom = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  const lines = stripCommentsForContent(noBom, ext);
  const out: Finding[] = [];
  for (const { rule, regexes } of compiled) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      // Use the leftmost match across this rule's patterns so the reported
      // column points at the first offending token on the line.
      let hit: RegExpExecArray | null = null;
      for (const re of regexes) {
        re.lastIndex = 0;
        const m = re.exec(line);
        if (m && (hit === null || m.index < hit.index)) hit = m;
      }
      if (hit) {
        out.push({
          ruleId: rule.id,
          feature: rule.feature,
          severity: rule.severity,
          kind: rule.kind,
          sep: rule.sep,
          file,
          line: i + 1,
          column: hit.index + 1,
          match: (hit[0] ?? "").trim(),
          summary: rule.summary,
          replacement: rule.replacement,
          confidence: rule.confidence,
          docs: rule.docs,
        });
      }
    }
  }
  return out;
}

/** Scan a file or directory tree. Returns findings sorted by file then line. */
export async function scanPath(target: string, opts: ScanOptions = {}): Promise<Finding[]> {
  const exts = opts.exts ?? DEFAULT_EXTS;
  const ignore = opts.ignoreDirs ?? DEFAULT_IGNORE;

  const stat = await fs.stat(target);
  const files: string[] = [];
  let base: string;

  if (stat.isDirectory()) {
    base = target;
    await walk(target, files, exts, ignore);
  } else {
    // Label single-file findings relative to cwd so JSON output keeps directory context.
    base = process.cwd();
    // Guard against non-regular files (pipes, devices) and oversized files, but
    // surface it as an error rather than a misleading clean result.
    if (!stat.isFile()) throw new Error(`not a regular file: ${target}`);
    if (stat.size > MAX_FILE_BYTES) {
      throw new Error(`file too large (${(stat.size / 1e6).toFixed(1)} MB exceeds the 2 MB limit): ${target}`);
    }
    files.push(target);
  }

  const findings: Finding[] = [];
  for (const f of files) {
    const rel = path.relative(base, f) || path.basename(f);
    const label = rel.split(path.sep).join("/");
    let content: string;
    try {
      content = await fs.readFile(f, "utf8");
    } catch {
      continue;
    }
    findings.push(...scanContent(content, label));
  }

  findings.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)));
  return findings;
}

async function walk(
  dir: string,
  acc: string[],
  exts: string[],
  ignore: Set<string>,
  depth = 0,
): Promise<void> {
  if (depth > MAX_DEPTH || acc.length >= MAX_FILES) return;
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (ignore.has(e.name) || e.name.startsWith(".")) continue;
      await walk(full, acc, exts, ignore, depth + 1);
    } else if (e.isFile() && exts.includes(path.extname(e.name))) {
      try {
        const st = await fs.stat(full);
        if (st.size <= MAX_FILE_BYTES) acc.push(full);
      } catch {
        // unreadable file — skip
      }
    } else if (e.isSymbolicLink() && exts.includes(path.extname(e.name))) {
      // Follow symlinks that resolve to a regular file (common in monorepo /
      // workspace layouts). Symlinked directories are not recursed, so no cycles.
      try {
        const st = await fs.stat(full);
        if (st.isFile() && st.size <= MAX_FILE_BYTES) acc.push(full);
      } catch {
        // broken or out-of-tree symlink — skip
      }
    }
  }
}

export interface ScanSummary {
  errors: number;
  warnings: number;
  total: number;
  filesWithFindings: number;
}

export function summarize(findings: Finding[]): ScanSummary {
  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.filter((f) => f.severity === "warning").length;
  const filesWithFindings = new Set(findings.map((f) => f.file)).size;
  return { errors, warnings, total: findings.length, filesWithFindings };
}
