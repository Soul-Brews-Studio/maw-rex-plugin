#!/usr/bin/env bun
// A stand-in for the rex CLI, for the smoke test only. It answers the commands
// the plugin uses, with the JSON shapes rex 1.0.0-preview.1 printed on a real Mac
// (2026-12-06), from a state file: FAKE_REX_STATE. Sends are appended to
// FAKE_REX_LOG instead of being typed anywhere. FAKE_REX_DOWN=1 = no server.
import { readFileSync, appendFileSync } from "node:fs";

const argv = process.argv.slice(2);
const log = process.env.FAKE_REX_LOG;
if (log) appendFileSync(log, `argv ${JSON.stringify(argv)}\n`);
const globals = [];
while (argv[0]?.startsWith("--")) {
  const flag = argv.shift();
  globals.push(flag);
  if (flag === "--color" || flag === "--timeout") globals.push(argv.shift());
}
if (!globals.includes("--autostart=false")) { console.error("fake rex: refusing, --autostart=false missing"); process.exit(9); }
if (process.env.FAKE_REX_DOWN === "1") { console.error("Error: no server is running (autostart disabled)"); process.exit(1); }

const state = JSON.parse(readFileSync(process.env.FAKE_REX_STATE, "utf8"));
const flag = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const findBlock = id => {
  for (const s of state.sessions) for (const w of s.windows) for (const b of w.blocks) if (b.block_id === id || b.label === id) return { s, w, b };
  return undefined;
};

const [cmd, sub] = argv;
if (cmd === "ls" && argv.includes("--json")) {
  console.log(JSON.stringify({ sessions: state.sessions.map(s => ({ session_id: s.session_id, label: s.label })) }));
} else if (cmd === "window" && sub === "ls") {
  const sid = flag("-s");
  if (!sid) { console.error("Error: rex window ls --json requires one session. Pass -s SESSION"); process.exit(2); }
  const s = state.sessions.find(x => x.session_id === sid || x.label === sid);
  if (!s) { console.error(`Error: no session "${sid}"`); process.exit(1); }
  console.log(JSON.stringify({
    revision: 1, session_id: s.session_id, label: s.label, active_window_id: s.windows[0].window_id,
    windows: s.windows.map(w => ({
      window_id: w.window_id, label: w.label, focused_block_id: w.focused ?? w.blocks[0].block_id,
      layers: [{ layer_id: `layer:${w.window_id}`, kind: "tiled", bounds: [0, 0, 1, 1],
        layout: w.blocks.length === 1
          ? { rect: [0, 0, 1, 1], block_id: w.blocks[0].block_id }
          : { rect: [0, 0, 1, 1], split: { split_id: "split:1", direction: "horizontal", ratio: 0.5,
              before: { rect: [0, 0, 0.5, 1], block_id: w.blocks[0].block_id },
              after: { rect: [0.5, 0, 1, 1], block_id: w.blocks[1].block_id } } },
        blocks: w.blocks.map(b => ({ block_id: b.block_id, label: b.label, creator_name: "com.superlogical.terminal",
          flavor: "com.superlogical.terminal.shell", host_id: "host:local" })) }],
    })),
  }));
} else if (cmd === "send") {
  const hit = findBlock(flag("-b"));
  if (!hit) { console.error("Error: no block"); process.exit(1); }
  const text = readFileSync(0, "utf8");
  if (log) appendFileSync(log, `send ${hit.b.block_id} ${JSON.stringify(text)}\n`);
} else if (cmd === "send-key") {
  const hit = findBlock(flag("-b"));
  if (!hit) { console.error("Error: no block"); process.exit(1); }
  if (log) appendFileSync(log, `key ${hit.b.block_id} ${argv[argv.length - 1]}\n`);
} else if (cmd === "capture") {
  const hit = findBlock(flag("-b"));
  if (!hit) { console.error("Error: no block"); process.exit(1); }
  process.stdout.write(`${hit.b.screen ?? ""}\n`);
} else {
  console.error(`fake rex: unsupported ${JSON.stringify(argv)}`);
  process.exit(2);
}
