# opencode-session-note

A per-session notebook for [OpenCode](https://opencode.ai). Jot down what you did,
what you decided, and anything else — in plain Markdown, in a file outside every
project directory — and see it in a Desktop side panel while you work.

Optionally, the agent appends one-line pointers as the session moves along.

```
~/.local/share/opencode/session-notes/2026-11-15-oackfo6n.md
```

<!-- TODO: add a screenshot of the side panel at docs/screenshot.png -->

## Features

- **One Markdown file per session**, stored outside your repositories.
- **The file is the source of truth** — open and edit it in any editor; the plugin
  picks up your changes.
- **Freeform.** Headings, prose, todos, links. The plugin only ever appends
  `- HH:MM (you|agent) text` lines; it never rewrites what you wrote.
- **Desktop side panel** beside the conversation, per session, with a rendered
  view and an inline editor.
- **Optional auto-capture**: when enabled, the agent appends a one-line pointer
  after each meaningful chunk of work. When disabled, `note_add` refuses to
  write — only you can add notes, and only through `/note`. No extra model calls,
  and a one-click toggle.
- **Optimistic concurrency** on save: if the file changed underneath you (an
  agent append, or your editor), you get reload/overwrite instead of a silent
  clobber.

## Requirements

- OpenCode **2.3.0 or newer**.
- The side panel needs **OpenCode Desktop**. In the TUI and web clients you get
  the same notes through `/notes` and the editor workaround below.
- Node 20.19+ if you build from source.

The Desktop GUI plugin API is currently marked **experimental** upstream, so a
future OpenCode release may require an update to this plugin.

## Install

### From GitHub

```sh
opencode plugin add github:parthsidpara/opencode-session-note
```

Pin a tag if you prefer:

```sh
opencode plugin add github:parthsidpara/opencode-session-note#v0.1.0
```

`plugin add` writes to your **global** `opencode.json(c)`, which is what Desktop
requires to load the panel. Then open **Settings → Extensions → Plugins** and
press **Reload**, or restart the app.

### From a local clone

```sh
git clone https://github.com/parthsidpara/opencode-session-note.git
cd opencode-session-note
npm install   # installs dependencies and builds dist/gui-experimental.cjs
```

Add the directory to your global `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-session-note"]
}
```

A plugin entry must be a directory. Relative paths resolve from the config file
that contains them.

## Use

| Command | Effect |
|---|---|
| `/note <text>` | Append a note |
| `/notes` | Show the running list |
| `/note auto` | Toggle agent auto-capture for this session |
| `/note path` | Show the note file path |
| `/note clear confirm` | Reset the file to a fresh header |

The model also gets two tools: `note_add` and `note_list`.

### Desktop panel

Open it from the side panel's **`+`** menu → **Session notes**, or press
`mod+shift+n`, or type `/notes`.

- **Edit** switches to a textarea; `Cmd/Ctrl+Enter` saves.
- **Open file** opens the Markdown file in your default editor.
- The **auto on/off** badge toggles agent auto-capture for the session.

### Everywhere else

`/notes` renders the list into the conversation, and `/note <text>` appends.

To edit by hand, run `/note path` and open that file — it is yours, and edits are
picked up immediately.

## How it works

- Files live in `$XDG_DATA_HOME/opencode/session-notes/` (default
  `~/.local/share/opencode/session-notes/`), named `YYYY-MM-DD-<session tail>.md`
  with `0700` directory and `0600` file permissions.
- Each file starts with frontmatter recording the session id, title, workspace
  directory, and creation time.
- When notes exist, a small block is added to the model request: the most recent
  lines (capped at 15 lines / 3000 characters) plus the capture state. With
  auto-capture on, the agent is told to append one line per meaningful chunk of
  work; with it off, it is told not to write and `note_add` refuses the call.
- Off is enforced in the tool, not just the prompt: with auto-capture off the
  only writer is you (`/note`, the panel, or your editor).
- Notes are **not** deleted when a session is deleted. The directory is an
  archive; remove files yourself when you no longer want them.

## Configuration

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/opencode-session-note",
      "options": { "auto": false }
    }
  ]
}
```

| Option | Type | Default | Meaning |
|---|---|---|---|
| `auto` | boolean | `false` | Auto-capture for sessions with no per-session toggle yet |

The per-session toggle (`/note auto` or the panel badge) overrides the default.

## Development

```sh
npm install
npm run dev        # rebuilds the GUI on save
npm run typecheck
npm run check:hook # hook behavior against a fake context, no live plugin
```

- The server part reloads when configuration changes; touch
  `~/.config/opencode/opencode.jsonc` to force it.
- Rebuilding the GUI reloads the panel in every window without restarting the
  server part.
- OpenCode Desktop runs its own bundled CLI, whose stdout is `/dev/null` — a
  `console.log` in the plugin won't appear anywhere. Probe with a temporary file
  write instead.
- The committed `dist/gui-experimental.cjs` is what `github:` installs load; CI
  fails if it doesn't match a fresh build.

## License

MIT
