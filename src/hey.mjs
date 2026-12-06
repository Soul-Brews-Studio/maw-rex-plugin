import { rex, clean } from "./rex.mjs";
import { locate } from "./resolve.mjs";

// `maw rex hey [--dry-run] <target> <text...>`: type text into a Rex block, then
// Enter. The text goes to `rex send` on stdin, so it is never read as a flag or
// re-parsed by a shell. The block is addressed by its id, after locate() found
// exactly one: a label could name another block by the time we send.

const USAGE = `usage: maw rex hey [--dry-run] <target> <text...>
  target: block:<id>, session/block, block label, or session label`;

export function hey(argv) {
  const args = [...argv];
  let dry = false;
  if (args[0] === "--dry-run" || args[0] === "--dry") { dry = true; args.shift(); }
  const [target, ...words] = args;
  if (!target || target.startsWith("-") || words.length === 0) {
    console.error("maw rex hey: a target and some text are required");
    console.error(USAGE);
    return 2;
  }
  const text = words.join(" ");
  const hit = locate(target);
  if (hit.ambiguous) {
    console.error(`maw rex hey: "${clean(target)}" matches ${hit.candidates.length} blocks, so nothing was sent`);
    for (const c of hit.candidates.slice(0, 10)) console.error(`  maw rex hey ${c.id} …   (${c.session}/${c.name})`);
    return 1;
  }
  if (!hit.found) {
    console.error(`maw rex hey: "${clean(target)}" matches no Rex block, so nothing was sent`);
    console.error("  maw rex ls");
    return 1;
  }
  const { id, session, name, source } = hit.match;
  if (dry) {
    console.log(`dry run: would type ${text.length} chars + Enter → ${id} (${session}/${name}); nothing was sent`);
    return 0;
  }
  rex(["send", "-b", id], { input: text });
  rex(["send-key", "-b", id, "enter"]);
  console.log(`▸ typed ${text.length} chars + Enter → ${id} (${session}/${name}) [${source}]`);
  return 0;
}
