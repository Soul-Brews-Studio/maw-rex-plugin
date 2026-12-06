#!/usr/bin/env bun
// maw rex <verb> — Rex (Superlogical's terminal multiplexer) as a maw backend.
import { RexUnreachable } from "./src/rex.mjs";
import { ls } from "./src/ls.mjs";
import { resolveVerb } from "./src/resolve.mjs";
import { hey } from "./src/hey.mjs";
import { peek } from "./src/peek.mjs";

const VERBS = { ls, list: ls, resolve: resolveVerb, hey, peek };

const HELP = `maw rex <verb> [args] — Rex blocks as a maw backend

  ls [--json]                      every block of every Rex session
  resolve <target> [--json]        which block a target names; never acts
  hey [--dry-run] <target> <text...>
                                   type text into the block, then Enter
  peek <target> [--lines N]        read a block's screen (default 40 lines)

target: block:<id>, session/block, block label, or session label
(a session with several blocks means its focused block). Ambiguous: refused.

Never starts a Rex server (--autostart=false). rex binary: MAW_REX_BIN,
else rex on PATH, else the copy inside /Applications/Rex.app.`;

const args = process.argv.slice(2);
const verb = args[0] ?? "";
if (!verb || ["--help", "-h", "help"].includes(verb)) {
  console.log(HELP);
  process.exit(0);
}
const handler = VERBS[verb];
if (!handler) {
  console.error(`maw rex: unknown verb "${verb}"`);
  console.error("  maw rex --help");
  process.exit(2);
}
try {
  process.exit(handler(args.slice(1)) ?? 0);
} catch (error) {
  if (error instanceof RexUnreachable) {
    console.error(`rex unreachable: ${error.message}`);
    console.error("  open the Rex app, or: rex server run");
    process.exit(1);
  }
  throw error;
}
