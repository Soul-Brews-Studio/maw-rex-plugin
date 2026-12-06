import { listBlocks, RexUnreachable } from "./rex.mjs";
import { row } from "./resolve.mjs";

// `maw rex ls [--json]`: every block of every Rex session.
// With MAW_BACKEND_CONTRACT=1 and --json it prints the backend contract shape:
// a list of {id, name, ...}. Without it, --json prints {sessions: [...]}.

export function ls(argv) {
  const json = argv.includes("--json");
  const contract = process.env.MAW_BACKEND_CONTRACT === "1";
  let blocks;
  try { blocks = listBlocks(); } catch (error) {
    if (!(error instanceof RexUnreachable)) throw error;
    // In contract mode "no Rex server here" is an empty list, not a failure,
    // so one machine without Rex does not block `maw ls` for every backend.
    if (json && contract) { process.stdout.write("[]\n"); return 0; }
    throw error;
  }
  if (json && contract) {
    process.stdout.write(`${JSON.stringify(blocks.map(b => { const r = row(b); delete r.source; return r; }))}\n`);
    return 0;
  }
  const sessions = [];
  for (const b of blocks) {
    let s = sessions.find(x => x.id === b.sessionId);
    if (!s) sessions.push(s = { id: b.sessionId, label: b.session, blocks: [] });
    s.blocks.push({ id: b.id, label: b.label, window: b.window, focused: b.focused, kind: b.flavor });
  }
  if (json) {
    process.stdout.write(`${JSON.stringify({ sessions })}\n`);
    return 0;
  }
  if (!sessions.length) {
    console.log("no Rex sessions");
    return 0;
  }
  for (const s of sessions) {
    console.log(`● ${s.label}  ${s.blocks.length} block${s.blocks.length === 1 ? "" : "s"}`);
    for (const b of s.blocks) {
      console.log(`    ${b.focused ? "▸" : " "} ${b.label || "(no label)"}  ${b.window}  ${b.id}`);
    }
  }
  return 0;
}
