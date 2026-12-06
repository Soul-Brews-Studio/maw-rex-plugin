# maw-rex-plugin

Rex (the terminal multiplexer from Superlogical) as a maw backend: list Rex blocks, find one by name, type into it, read it.

## Install

```
maw plugin install Soul-Brews-Studio/maw-rex-plugin
maw rex --help
```

Update: `maw plugin update rex`

## Quick start

Rex must be running (the app, or `rex server run`). The plugin never starts a server.

```
maw rex ls                         # every block of every Rex session
maw rex resolve work/agent --json  # which block a name means; never acts
maw rex hey --dry-run agent hello  # show what would be typed
maw rex hey agent hello            # type "hello", then Enter
maw rex peek agent --lines 20      # read the block's screen
```

As a backend, next to herdr or tmux (maw-cli Bun port):

```
maw backend check rex
maw backend order herdr tmux rex
maw hey agent hello                # asks every backend; runs only if exactly one has "agent"
```

| Command | What it does |
|---|---|
| `ls [--json]` | sessions and their blocks; contract list with `MAW_BACKEND_CONTRACT=1` |
| `resolve <target> [--json]` | `{"matches": [...]}`, never acts |
| `hey [--dry-run] <target> <text...>` | text on stdin to `rex send`, then `rex send-key enter` |
| `peek <target> [--lines N]` | `rex capture --trim`, last N lines (default 40), escapes stripped |

A target is, first tier with a hit wins: a full id (`block:...`), `session/block` labels, a block label,
or a session label (its only block, else the focused block of its active window). Labels compare
case-insensitively. Two hits in a tier: refused and listed, never guessed.

## Configuration

| Variable | Meaning |
|---|---|
| `MAW_REX_BIN` | path of the `rex` CLI. Default: `rex` on PATH, else `/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex` |
| `MAW_BACKEND_CONTRACT` | set to `1` by the maw host when it asks; `ls --json` then prints the contract list |

## Safety

- Every `rex` call passes `--autostart=false`: asking never starts a Rex server.
- Blocks are addressed by id after exactly one match, never by a label that could move.
- Text goes to `rex send` on stdin: it is never read as a flag or by a shell.
- Labels and screen text from Rex are stripped of control, bidi and zero-width characters before printing.
- With the host asking (`MAW_BACKEND_CONTRACT=1`), no Rex server means an empty answer, so a machine without Rex does not block `maw ls` or `maw hey` for other backends.

## Notes

- Built against `rex 1.0.0-preview.1` (API revision 31). Rex is a preview; its JSON may change.
- `wake`, `kill` and `attach` are not declared yet.
- Rex is proprietary software from Superlogical; this plugin only calls its CLI.

## Development

```
git clone https://github.com/Soul-Brews-Studio/maw-rex-plugin
cd maw-rex-plugin
bun test/smoke.mjs     # real processes against test/fake-rex.mjs; never touches a real Rex server
```
