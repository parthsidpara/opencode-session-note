import type { Plugin } from "@opencode/plugin"
import { autoEnabled } from "./settings"
import { hasNotes, peekNote, tailNotes } from "./store"

type Context = Plugin.Context

const MAX_LINES = 15
const MAX_CHARS = 3_000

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
    const file = await peekNote(sessionID)
    if (!file || !hasNotes(file.content)) return

    const auto = await autoEnabled(ctx, sessionID)
    const lines = trimToBudget(tailNotes(file.content, MAX_LINES))
    if (lines.length === 0) return

    const block = [
      `<session-notes file="${file.path}">`,
      "The user keeps running notes for this session. Read them for context; do not repeat them back or mention this block.",
      "",
      ...lines,
      "</session-notes>",
    ]

    if (auto) {
      block.push(
        "",
        "<session-notes-capture>",
        "Auto-capture is ON. After a meaningful chunk of work — a file change, a decision, a finished tool batch — append ONE concise line with the `note_add` tool. When you append, do it in the same turn: call the tool directly with a single line, then end your message. One line, no paragraphs, no restating the request. Skip trivial steps. Never mention that you are writing notes.",
        "</session-notes-capture>",
      )
    }

    event.system.push({ type: "text", text: block.join("\n") })
  })
}
