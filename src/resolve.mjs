import { listBlocks, clean, RexUnreachable } from "./rex.mjs";

// `maw rex resolve <target> [--json]`: which Rex block a target names. Never acts.
//
// A target is, in order (the first tier with any hit wins):
//   1. a full block id                     block:01a2...
//   2. session/block labels                rex-tour/hello
//   3. a block label                       hello
//   4. a session label: that session's block when it has exactly one,
//      else the focused block of its active window (what rex itself picks
//      when -b is left out)
// Labels compare case-insensitively. Two or more hits in a tier: ambiguous,
// listed, never guessed.

const USAGE = `usage: maw rex resolve <target> [--json]
  target: block:<id>, session/block, block label, or session label`;

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export function row(b, source) {
  return {
    id: b.id,
    // Rex labels every new block "shell", so a bare label names nothing:
    // the session label carries the name. session/label is also a valid target.
    name: b.label ? `${b.session}/${b.label}` : b.session,
    session: b.session,
    window: b.window,
    kind: b.flavor,
    focused: b.focused,
    source,
  };
}

// -> {found, match} | {ambiguous, candidates} | {absent} ; throws RexUnreachable
export function locate(target, blocks = listBlocks()) {
  const tiers = [];
  if (target.startsWith("block:")) tiers.push(["id", blocks.filter(b => b.id === target)]);
  const slash = target.indexOf("/");
  if (slash > 0) {
    const s = target.slice(0, slash), l = target.slice(slash + 1);
    tiers.push(["session/block", blocks.filter(b => same(b.session, s) && same(b.label, l))]);
  }
  tiers.push(["block label", blocks.filter(b => b.label && same(b.label, target))]);
  const inSession = blocks.filter(b => same(b.session, target));
  const focused = inSession.length === 1 ? inSession : inSession.filter(b => b.activeWindow && b.focused);
  tiers.push(["session", focused]);
  for (const [source, hits] of tiers) {
    if (hits.length === 1) return { found: true, match: row(hits[0], source) };
    if (hits.length > 1) return { ambiguous: true, candidates: hits.map(b => row(b, "ambiguous")) };
  }
  return { absent: true };
}

export function resolveVerb(argv) {
  let json = false;
  const rest = [];
  for (const arg of argv) {
    if (arg === "--json") json = true;
    else rest.push(arg);
  }
  const [target, ...extra] = rest;
  if (!target || target.startsWith("-") || extra.length) {
    console.error(extra.length ? `maw rex resolve: unexpected extra argument "${clean(extra[0])}"` : "maw rex resolve: exactly one target is required");
    console.error(USAGE);
    return 2;
  }
  let hit;
  try { hit = locate(target); } catch (error) {
    if (!(error instanceof RexUnreachable)) throw error;
    // The contract wants an answer, not a crash: no server means nothing here.
    if (json) { process.stdout.write(`${JSON.stringify({ matches: [] })}\n`); return 0; }
    throw error;
  }
  const matches = hit.found ? [hit.match] : hit.ambiguous ? hit.candidates : [];
  if (json) {
    process.stdout.write(`${JSON.stringify({ matches })}\n`);
    return 0;
  }
  if (!matches.length) {
    console.error(`maw rex resolve: "${clean(target)}" matches no Rex block`);
    console.error("  maw rex ls");
    return 1;
  }
  for (const m of matches) {
    console.log(hit.found
      ? `${m.name}  ${m.id}  [${m.source}]`
      : `${m.name}  ${m.id}  (ambiguous)`);
  }
  return 0;
}
