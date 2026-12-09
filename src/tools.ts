import type { Plugin } from "@opencode/plugin"
import { metaFor } from "./meta"
import { autoEnabled } from "./settings"
import { appendNote, readNote, tailNotes } from "./store"

type Context = Plugin.Context

export type Notify = (sessionID: string, revision: string, source: string) => Promise<void>

const ADD_INPUT = {
  type: "object",
  properties: {
    text: {
      type: "string",
      description: "One concise line describing what was done or decided. No preamble, no paragraph.",
    },
  },
  required: ["text"],
  additionalProperties: false,
} as const

const LIST_INPUT = {
  type: "object",
  properties: {
    limit: {
      type: "integer",
      minimum: 1,
      maximum: 200,
      description: "How many recent pointers to return. Defaults to 20.",
    },
  },
  additionalProperties: false,
} as const

export function registerTools(ctx: Context, notify: Notify): Promise<unknown> {
  return ctx.tool.transform((editor) => {
    editor.namespace({
      name: "note",
      description: "The user's running notes for this session, kept in a Markdown file.",
    })

    editor.add({
      name: "add",
      description:
        "Append one concise pointer to the user's session notes. Only writes while note auto-capture is enabled for this session; otherwise the call is refused.",
      input: ADD_INPUT,
      options: { namespace: "note", codemode: true },
      async execute(input, context) {
        const text = String((input as { text?: unknown }).text ?? "").trim()
        if (!text) return { content: "Nothing to note: text was empty." }

        const sessionID = String(context.sessionID)
        if (!(await autoEnabled(ctx, sessionID))) {
          return { content: "Auto-capture is off for this session; nothing was written." }
        }

        const meta = await metaFor(ctx, sessionID)
        const wrote = await appendNote(sessionID, text, context.agent || "agent", meta)
        await notify(sessionID, wrote.revision, "tool")

        return {
          content: `Noted: ${text}`,
          metadata: { path: wrote.path },
        }
      },
    })

    editor.add({
      name: "list",
      description: "Read the most recent pointers from the user's session notes.",
      input: LIST_INPUT,
      options: { namespace: "note", codemode: true },
      async execute(input, context) {
        const limit = Number((input as { limit?: unknown }).limit ?? 20)
        const sessionID = String(context.sessionID)
        const file = await readNote(sessionID, await metaFor(ctx, sessionID))
        const lines = tailNotes(file.content, Number.isFinite(limit) ? limit : 20)
        return {
          content: lines.length ? lines.join("\n") : "No notes recorded for this session yet.",
          metadata: { path: file.path },
        }
      },
    })
  })
}
