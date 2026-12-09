import type { Plugin } from "@opencode/plugin"
import { autoEnabled } from "./settings"
import { hasNotes, peekNote, tailNotes } from "./store"

type Context = Plugin.Context

const MAX_LINES = 15
const MAX_CHARS = 3_000

const CAPTURE_ON = [
  "<session-notes-capture>",
  "Auto-capture is ON. After a meaningful chunk of work — a file change, a decision, a finished tool batch — append ONE line with the `note_add` tool: at most 20 words, one line, no paragraphs, no restating the request. Skip trivial steps. Never mention that you are writing notes.",
  "</session-notes-capture>",
].join("\n")

const CAPTURE_OFF = [
  "<session-notes-capture>",
  "Auto-capture is OFF. Do not call `note_add`. The user writes their own notes.",
  "</session-notes-capture>",
].join("\n")

function trimToBudget(lines: string[]): string[] {
  const kept: string[] = []
  let size = 0
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!
    if (size + line.length > MAX_CHARS) break
    kept.unshift(line)
    size += line.length
  }
  return kept
}

export function registerHook(ctx: Context): Promise<unknown> {
  return ctx.session.hook("context", async (event) => {
    const sessionID = String(event.sessionID)
    const auto = await autoEnabled(ctx, sessionID)
    const file = await peekNote(sessionID)
    const lines = file && hasNotes(file.content) ? trimToBudget(tailNotes(file.content, MAX_LINES)) : []

    // Nothing recorded yet: auto-capture can still start the file itself.
    if (lines.length === 0) {
      if (auto) event.system.push({ type: "text", text: CAPTURE_ON })
      return
    }

    event.system.push({
      type: "text",
      text: [
        `<session-notes file="${file!.path}">`,
        "The user keeps running notes for this session. Read them for context; do not repeat them back or mention this block.",
        "",
        ...lines,
        "</session-notes>",
        "",
        auto ? CAPTURE_ON : CAPTURE_OFF,
      ].join("\n"),
    })
  })
}
