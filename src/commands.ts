import type { Plugin } from "@opencode/plugin"
import { metaFor } from "./meta"
import { appendNote, peekNote, readNote, resetNote, tailNotes } from "./store"
import { autoEnabled, toggleAuto } from "./settings"
import type { Notify } from "./tools"

type Context = Plugin.Context

const USAGE = [
  "**Session note**",
  "",
  "- `/note <text>` — append a note",
  "- `/notes` — show the running list",
  "- `/note auto` — toggle agent auto-capture for this session",
  "- `/note path` — show the note file path",
  "- `/note clear confirm` — reset the file",
].join("\n")

async function say(ctx: Context, sessionID: string, text: string): Promise<void> {
  await ctx.session.synthetic({ sessionID, text })
}

async function showList(ctx: Context, sessionID: string): Promise<void> {
  const exists = (await peekNote(sessionID)) !== undefined
  if (!exists) {
    await say(ctx, sessionID, "_No notes for this session yet._ Add one with `/note <text>`.")
    return
  }
  const file = await readNote(sessionID)
  const lines = tailNotes(file.content, 50)
  await say(
    ctx,
    sessionID,
    [
      "**Session notes**",
      "",
      lines.length ? lines.join("\n") : "_No entries yet._",
      "",
      `\`${file.path}\``,
    ].join("\n"),
  )
}

export function registerCommands(ctx: Context, notify: Notify): Promise<unknown> {
  return ctx.command.transform((editor) => {
    editor.add({
      name: "note",
      description: "Append a note to this session, or manage the note file",
      async execute({ sessionID, prompt }) {
        const raw = (prompt.text ?? "").trim()
        const id = String(sessionID)
        const [head, ...rest] = raw.split(/\s+/)

        if (raw === "" || head === "list") {
          await showList(ctx, id)
          return
        }

        if (head === "path") {
          const file = await readNote(id, await metaFor(ctx, id))
          await say(ctx, id, `\`${file.path}\``)
          return
        }

        if (head === "auto") {
          const arg = (rest[0] ?? "").toLowerCase()
          const wanted = arg === "on" || arg === "true" ? true : arg === "off" || arg === "false" ? false : undefined
          const enabled = await toggleAuto(ctx, id, wanted)
          const file = await peekNote(id)
          await notify(id, file?.revision ?? "", "auto")
          await say(ctx, id, enabled ? "Note auto-capture is **on** for this session." : "Note auto-capture is **off**.")
          return
        }

        if (head === "clear") {
          if ((rest[0] ?? "").toLowerCase() !== "confirm") {
            await say(ctx, id, "Refusing to clear. Run `/note clear confirm` to reset this session's note file.")
            return
          }
          const file = await resetNote(id, await metaFor(ctx, id))
          await notify(id, file.revision, "command")
          await say(ctx, id, "Note file reset.")
          return
        }

        const meta = await metaFor(ctx, id)
        const wrote = await appendNote(id, raw, "you", meta)
        await notify(id, wrote.revision, "command")
        await say(ctx, id, `Noted: ${raw}`)
      },
    })

    editor.add({
      name: "notes",
      description: "Show this session's notes",
      async execute({ sessionID }) {
        await showList(ctx, String(sessionID))
      },
    })

    editor.add({
      name: "note-help",
      description: "Explain the session note commands",
      async execute({ sessionID }) {
        const id = String(sessionID)
        const auto = await autoEnabled(ctx, id)
        await say(ctx, id, `${USAGE}\n\nAuto-capture is currently **${auto ? "on" : "off"}**.`)
      },
    })
  })
}
