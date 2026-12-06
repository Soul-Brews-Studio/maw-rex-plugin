import { rex, clean } from "./rex.mjs";
import { locate } from "./resolve.mjs";

// `maw rex peek <target> [--lines N]`: read a block's screen without attaching.
// Output is cleaned of escape and bidi characters before it reaches the terminal.

const USAGE = "usage: maw rex peek <target> [--lines N]";

export function peek(argv) {
  let lines = 40;
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--lines") {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) { console.error("maw rex peek: --lines needs a whole number above 0"); return 2; }
      lines = n;
    } else rest.push(argv[i]);
  }
  const [target, ...extra] = rest;
  if (!target || target.startsWith("-") || extra.length) {
    console.error("maw rex peek: exactly one target is required");
    console.error(USAGE);
    return 2;
  }
  const hit = locate(target);
  if (hit.ambiguous) {
    console.error(`maw rex peek: "${clean(target)}" matches ${hit.candidates.length} blocks`);
    for (const c of hit.candidates.slice(0, 10)) console.error(`  maw rex peek ${c.id}   (${c.session}/${c.name})`);
    return 1;
  }
  if (!hit.found) {
    console.error(`maw rex peek: "${clean(target)}" matches no Rex block`);
    console.error("  maw rex ls");
    return 1;
  }
  const screen = rex(["capture", "-b", hit.match.id, "--trim"]).replace(/\n$/, "").split("\n");
  console.log(`── ${hit.match.session}/${hit.match.name}  ${hit.match.id}`);
  for (const line of screen.slice(-lines)) console.log(clean(line));
  return 0;
}
