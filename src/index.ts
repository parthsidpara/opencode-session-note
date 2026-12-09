import { Plugin } from "@opencode/plugin"
import { registerCommands } from "./commands"
import { registerHook } from "./hook"
import { metaFor } from "./meta"
import { Notes } from "./rpc"
import { notesDir } from "./paths"
import { autoEnabled, setAuto, toggleAuto } from "./settings"
import { appendNote, peekNote, readNote, writeNote } from "./store"
import { registerTools } from "./tools"

type Context = Plugin.Context

export default Plugin.define({
  id: "session-note",

  async setup(ctx) {
    let emit: (sessionID: string, revision: string, source: string) => Promise<void> = async () => {}

    const registration = await ctx.rpc.register(Notes, {
      async read(input) {
        const sessionID = String((input as { sessionID: unknown }).sessionID)
        const meta = await metaFor(ctx, sessionID)
        const file = await readNote(sessionID, meta)
        return {
          content: file.content,
          revision: file.revision,
          path: file.path,
          auto: await autoEnabled(ctx, sessionID),
        }
      },

      async save(input, call) {
        const { sessionID, content, revision } = input as {
          sessionID: string
          content: string
          revision: string
        }
        const current = await readNote(sessionID)

        if (current.revision !== revision) {
          return call.error("conflict", "The note file changed on disk since it was loaded.", {
            revision: current.revision,
          })
        }

        const file = await writeNote(sessionID, content)
        await emit(sessionID, file.revision, "panel")
        return { revision: file.revision }
      },

      async append(input) {
        const { sessionID, text, by } = input as { sessionID: string; text: string; by?: string }
        const meta = await metaFor(ctx, sessionID)
        const file = await appendNote(sessionID, text, by || "you", meta)
        await emit(sessionID, file.revision, "rpc")
        return { revision: file.revision, path: file.path }
      },

      async path(input) {
        const sessionID = String((input as { sessionID: unknown }).sessionID)
        const meta = await metaFor(ctx, sessionID)
        const file = await readNote(sessionID, meta)
        return { path: file.path }
      },

      async auto(input) {
        const { sessionID, enabled, toggle } = input as {
          sessionID: string
          enabled?: boolean
          toggle?: boolean
        }
        const value =
          toggle === true
            ? await toggleAuto(ctx, sessionID)
            : enabled === undefined
              ? await autoEnabled(ctx, sessionID)
              : await setAuto(ctx, sessionID, enabled)

        // A read (no toggle, no explicit value) must not announce a change.
        if (toggle === true || enabled !== undefined) {
          const file = await peekNote(sessionID)
          await emit(sessionID, file?.revision ?? "", "auto")
        }

        return { enabled: value }
      },
    })

    emit = (sessionID, revision, source) => registration.events.emit("updated", { sessionID, revision, source })

    await registerTools(ctx, emit)
    await registerCommands(ctx, emit)
    await registerHook(ctx)

    console.log(`[session-note] ready · notes in ${notesDir()}`)

    return async () => {
      await registration.dispose()
    }
  },
})
