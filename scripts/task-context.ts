// D-PENDING-TASKCTXBUDGET: prints what Ducter itself adds to a task's starting context, per harness
// (chars, and estimated tokens in brackets), as the table design/focus-window.md carries.
//   bun scripts/task-context.ts
import { measure, table } from "../packages/partner/test/startup-context.ts";

const m = await measure();
console.log(table(m));
if (process.argv.includes("--json")) console.log(JSON.stringify(m, null, 1));
console.log("\nTask tools (name, JSON chars):\n" + m.toolSizes.join("\n"));
process.exit(0);
