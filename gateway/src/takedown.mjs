// Operator only: hides a public report for good.  node src/takedown.mjs <report id>
import { removeReport } from "./reports.mjs";

const n = removeReport(process.argv[2] || "");
console.log(n ? "removed" : "no such report");
process.exitCode = n ? 0 : 1;
