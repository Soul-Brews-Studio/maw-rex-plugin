#!/usr/bin/env bun
// Smoke: real processes of the plugin against test/fake-rex.mjs. Never touches a
// real Rex server: MAW_REX_BIN points at the fake, HOME is a temp dir.
//   bun test/smoke.mjs
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "maw-rex-smoke-"));
const bin = join(tmp, "rex");
writeFileSync(bin, `#!/bin/sh\nexec bun ${JSON.stringify(join(root, "test/fake-rex.mjs"))} "$@"\n`);
chmodSync(bin, 0o755);
const stateFile = join(tmp, "state.json");
const logFile = join(tmp, "rex.log");
writeFileSync(stateFile, JSON.stringify({ sessions: [
  { session_id: "session:0001", label: "work", windows: [
    { window_id: "window:0001", label: "main", focused: "block:00b2", blocks: [
      { block_id: "block:00b1", label: "editor", screen: "vim here" },
      { block_id: "block:00b2", label: "agent", screen: "line1\nline2\nclaude ready\x1b[31m!" } ] } ] },
  { session_id: "session:0002", label: "solo", windows: [
    { window_id: "window:0002", label: "w", blocks: [ { block_id: "block:00c1", label: "", screen: "solo screen" } ] } ] },
  { session_id: "session:0003", label: "twin", windows: [
    { window_id: "window:0003", label: "w", blocks: [ { block_id: "block:00d1", label: "agent", screen: "" } ] } ] },
] }));

const env = { ...process.env, HOME: tmp, MAW_REX_BIN: bin, FAKE_REX_STATE: stateFile, FAKE_REX_LOG: logFile, NO_COLOR: "1" };
delete env.MAW_BACKEND_CONTRACT;
const run = (args, extra = {}) => {
  const r = spawnSync("bun", [join(root, "index.mjs"), ...args], { encoding: "utf8", env: { ...env, ...extra } });
  return { out: r.stdout, err: r.stderr, code: r.status };
};
const json = t => { try { return JSON.parse(t); } catch { return undefined; } };
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { if (ok) pass++; else { fail++; console.log(`  FAIL ${name}${detail ? `  (${detail})` : ""}`); } };
const C = { MAW_BACKEND_CONTRACT: "1" };

// plugin.json declares the backend verbs
const meta = JSON.parse(readFileSync(join(root, "plugin.json"), "utf8"));
check("plugin.json declares ls resolve hey peek", JSON.stringify(meta.backend?.verbs) === '["ls","resolve","hey","peek"]');

// ls
let r = run(["ls"]);
check("ls exit 0", r.code === 0, r.err);
check("ls lists sessions", r.out.includes("● work  2 blocks") && r.out.includes("● solo  1 block"), r.out);
r = run(["ls", "--json"]);
check("ls --json (own shape) has sessions", Array.isArray(json(r.out)?.sessions), r.out);
r = run(["ls", "--json"], C);
let rows = json(r.out);
check("contract ls is a list", Array.isArray(rows) && rows.length === 4, r.out);
check("contract rows have id and name", rows?.every(x => typeof x.id === "string" && x.id && typeof x.name === "string"), r.out);
check("block without label is named by its session", rows?.find(x => x.id === "block:00c1")?.name === "solo", r.out);
check("contract name is session/label", rows?.find(x => x.id === "block:00b2")?.name === "work/agent", r.out);
check("every contract name resolves back to its row", rows?.every(x => json(run(["resolve", x.name, "--json"], C).out)?.matches?.[0]?.id === x.id), r.out);
check("layout order kept", rows?.[0]?.id === "block:00b1" && rows?.[1]?.id === "block:00b2", r.out);

// resolve
const res = (t) => json(run(["resolve", t, "--json"], C).out)?.matches;
check("resolve full id", res("block:00b1")?.[0]?.id === "block:00b1");
check("resolve session/block", res("work/agent")?.[0]?.id === "block:00b2");
check("resolve session/block is case-insensitive", res("WORK/Agent")?.[0]?.id === "block:00b2");
check("resolve unique block label", res("editor")?.[0]?.source === "block label");
check("resolve label on two blocks is ambiguous", res("agent")?.length === 2 && res("agent").every(m => m.source === "ambiguous"));
check("resolve one-block session", res("solo")?.[0]?.id === "block:00c1");
check("resolve multi-block session = focused block", res("work")?.[0]?.id === "block:00b2");
check("resolve absent = empty matches", JSON.stringify(res("nobody")) === "[]");
r = run(["resolve", "nobody"]);
check("resolve absent (text) exit 1", r.code === 1, r.err);
r = run(["resolve"]);
check("resolve no target exit 2", r.code === 2);
r = run(["resolve", "--x"]);
check("resolve flag as target exit 2", r.code === 2);
r = run(["resolve", "a", "b"]);
check("resolve extra arg exit 2", r.code === 2);

// server down
r = run(["resolve", "work", "--json"], { ...C, FAKE_REX_DOWN: "1" });
check("resolve --json with no server = empty matches", r.code === 0 && JSON.stringify(json(r.out)?.matches) === "[]", r.out + r.err);
r = run(["ls", "--json"], { ...C, FAKE_REX_DOWN: "1" });
check("contract ls with no server = []", r.code === 0 && r.out.trim() === "[]", r.out + r.err);
r = run(["ls"], { FAKE_REX_DOWN: "1" });
check("ls with no server: exit 1, says unreachable", r.code === 1 && r.err.includes("rex unreachable"), r.err);
r = run(["ls"], { MAW_REX_BIN: join(tmp, "missing-rex"), PATH: `${dirname(process.execPath)}:/usr/bin:/bin` });
check("missing binary: exit 1, names the path", r.code === 1 && r.err.includes("rex not found at"), r.err);

// hey
writeFileSync(logFile, "");
r = run(["hey", "--dry-run", "work/agent", "hi", "there"]);
check("hey --dry-run exit 0", r.code === 0 && r.out.includes("nothing was sent"), r.out + r.err);
check("hey --dry-run sends nothing", !readFileSync(logFile, "utf8").includes("send "));
const hostile = "-rf; echo 'not run' $(id)";
r = run(["hey", "work/agent", hostile]);
check("hey exit 0", r.code === 0, r.err);
const log = readFileSync(logFile, "utf8");
check("hey sends text by id on stdin, verbatim", log.includes(`send block:00b2 ${JSON.stringify(hostile)}`), log);
check("hey then presses enter", log.includes("key block:00b2 enter"), log);
check("every rex call has --autostart=false", log.includes("argv ") && log.split("\n").filter(l => l.startsWith("argv")).every(l => l.includes("--autostart=false")), log);
writeFileSync(logFile, "");
r = run(["hey", "agent", "x"]);
check("hey ambiguous exit 1, sends nothing", r.code === 1 && r.err.includes("matches 2 blocks") && !readFileSync(logFile, "utf8").includes("send "), r.err);
check("hey ambiguous lists the ids", r.err.includes("block:00b2") && r.err.includes("block:00d1"), r.err);
r = run(["hey", "nobody", "x"]);
check("hey absent exit 1", r.code === 1 && r.err.includes("matches no Rex block"));
r = run(["hey", "work"]);
check("hey no text exit 2", r.code === 2);

// peek
r = run(["peek", "work/agent", "--lines", "2"]);
check("peek exit 0", r.code === 0, r.err);
check("peek last 2 lines", r.out.includes("line2") && r.out.includes("claude ready") && !r.out.includes("line1"), r.out);
check("peek strips escapes", !r.out.includes("\x1b"), JSON.stringify(r.out));
r = run(["peek", "work", "--lines", "0"]);
check("peek bad --lines exit 2", r.code === 2);

// help and unknown verb
check("help exit 0", run(["--help"]).code === 0);
check("unknown verb exit 2", run(["teleport"]).code === 2);

console.log(fail ? `FAIL smoke (${pass} passed, ${fail} failed)` : `PASS smoke (${pass} checks)`);
process.exit(fail ? 1 : 0);
