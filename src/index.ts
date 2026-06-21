export {
  rules,
  advisories,
  SPEC_TARGET,
  SPEC_FINAL_DATE,
  DEPRECATION_WINDOW_MONTHS,
  type Rule,
  type Advisory,
  type Severity,
  type Kind,
  type Confidence,
} from "./rules.js";

export {
  scanPath,
  scanContent,
  summarize,
  type Finding,
  type ScanOptions,
  type ScanSummary,
} from "./scanner.js";

export { render, type ReportFormat, type ReportOptions } from "./report.js";
