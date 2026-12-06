import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

// Where the rex CLI lives. MAW_REX_BIN wins; then `rex` on PATH; then the copy
// inside the macOS app, which is not on PATH outside a Rex terminal.
const APP_BIN = "/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex";

export class RexUnreachable extends Error {}

function rexBin() {
  if (process.env.MAW_REX_BIN) return process.env.MAW_REX_BIN;
  for (const dir of (process.env.PATH ?? "").split(":")) {
    if (dir && existsSync(`${dir}/rex`)) return `${dir}/rex`;
  }
  if (existsSync(APP_BIN)) return APP_BIN;
  return undefined;
}

// Every call passes --autostart=false: asking "who is there?" must never start
// a Rex server as a side effect. --timeout bounds each request on Rex's side,
// and the spawn timeout bounds the process on ours.
export function rex(args, { input } = {}) {
  const bin = rexBin();
  if (!bin) throw new RexUnreachable("rex is not installed (set MAW_REX_BIN, or put rex on PATH)");
  const result = spawnSync(bin, ["--autostart=false", "--color", "never", "--timeout", "5s", ...args], {
    encoding: "utf8",
    input: input ?? "",
    timeout: 15000,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    throw new RexUnreachable(result.error.code === "ETIMEDOUT" ? "rex did not answer within 15 s"
      : result.error.code === "ENOENT" ? `rex not found at ${bin}` : result.error.message);
  }
  if (result.status !== 0) {
    throw new RexUnreachable((result.stderr || "").trim() || `rex exited with status ${result.status}`);
  }
  return result.stdout;
}

function json(text, what) {
  try { return JSON.parse(text); } catch { throw new RexUnreachable(`rex ${what} did not print JSON`); }
}

// Walks a window's layout tree and returns its block ids in screen order.
function layoutOrder(node, out = []) {
  if (!node || typeof node !== "object") return out;
  if (typeof node.block_id === "string") out.push(node.block_id);
  if (node.split) { layoutOrder(node.split.before, out); layoutOrder(node.split.after, out); }
  return out;
}

// Every block of every session: {id, label, session, sessionId, window, windowId, focused, flavor}.
// A server that cannot be reached throws; it never looks like "running and empty".
export function listBlocks() {
  const sessions = json(rex(["ls", "--json"]), "ls --json").sessions ?? [];
  const blocks = [];
  for (const s of sessions) {
    if (typeof s?.session_id !== "string") continue;
    const detail = json(rex(["window", "ls", "-s", s.session_id, "--json"]), "window ls --json");
    for (const w of detail.windows ?? []) {
      const seen = new Set();
      for (const layer of w.layers ?? []) {
        const order = layoutOrder(layer.layout);
        const byId = new Map((layer.blocks ?? []).map(b => [b.block_id, b]));
        for (const id of [...order, ...byId.keys()]) {
          const b = byId.get(id);
          if (!b || seen.has(id)) continue;
          seen.add(id);
          blocks.push({
            id,
            label: clean(b.label),
            session: clean(s.label),
            sessionId: s.session_id,
            window: clean(w.label),
            windowId: w.window_id,
            activeWindow: detail.active_window_id === w.window_id,
            focused: w.focused_block_id === id,
            flavor: clean(b.flavor),
          });
        }
      }
    }
  }
  return blocks;
}

// Labels and output come from the Rex server and are not trusted: strip C0, DEL,
// C1 and bidi / zero-width formatting characters before printing them.
export function clean(value) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "");
}
