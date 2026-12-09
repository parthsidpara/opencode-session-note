import { usePlugin, type MountedSession } from "@opencode/plugin/gui"
import { createEffect, createSignal, on, onCleanup, onMount, Show } from "solid-js"
import { Notes } from "../rpc"

/** The panel remounts per routed session, but stays mounted across session switches. */
export function NotesPanel(props: { session: MountedSession }) {
  const ctx = usePlugin()

  const [content, setContent] = createSignal("")
  const [draft, setDraft] = createSignal("")
  const [saved, setSaved] = createSignal("")
  const [revision, setRevision] = createSignal("")
  const [filePath, setFilePath] = createSignal("")
  const [auto, setAuto] = createSignal(false)
  const [editing, setEditing] = createSignal(false)
  const [busy, setBusy] = createSignal(false)
  const [notice, setNotice] = createSignal<string>()
  /** The file changed underneath us while local edits exist. */
  const [stale, setStale] = createSignal(false)

  const sessionID = () => props.session.id
  const dirty = () => editing() && draft() !== saved()

  function client() {
    return ctx.client.rpc(Notes)
  }

  async function load(id: string) {
    if (!id) return
    setBusy(true)
    try {
      const result = await typed<NoteRead>(client().read({ sessionID: id }))
      setContent(result.content)
      setSaved(result.content)
      setDraft(result.content)
      setRevision(result.revision)
      setFilePath(result.path)
      setAuto(result.auto)
      setEditing(false)
      setStale(false)
      setNotice(undefined)
    } catch (error) {
      setNotice(`Could not read the note file: ${message(error)}`)
    } finally {
      setBusy(false)
    }
  }

  createEffect(
    on(sessionID, (id) => {
      void load(id)
    }),
  )

  onMount(() => {
    const off = client().events.on("updated", (event) => {
      const data = event.data as { sessionID: string; revision: string; source: string }
      if (data.sessionID !== sessionID()) return
      if (data.source === "auto") {
        void refreshAuto()
        return
      }
      if (dirty()) {
        setStale(true)
        return
      }
      if (editing()) return
      void load(sessionID())
    })
    onCleanup(() => {
      if (typeof off === "function") off()
    })
  })

  async function refreshAuto() {
    try {
      const result = await typed<NoteAuto>(client().auto({ sessionID: sessionID() }))
      setAuto(result.enabled)
    } catch {
      // Badge keeps its previous value; the next read corrects it.
    }
  }

  async function refreshRevision(): Promise<string> {
    const fresh = await typed<NoteRead>(client().read({ sessionID: sessionID() }))
    setRevision(fresh.revision)
    setContent(fresh.content)
    setStale(false)
    return fresh.revision
  }

  async function save(overwrite = false) {
    if (busy()) return
    setBusy(true)
    try {
      const base = overwrite || stale() ? await refreshRevision() : revision()
      const result = await typed<NoteSaved>(client().save({ sessionID: sessionID(), content: draft(), revision: base }))
      setRevision(result.revision)
      setSaved(draft())
      setContent(draft())
      setEditing(false)
      setStale(false)
      setNotice(undefined)
    } catch (error) {
      setStale(true)
      setNotice(`The note file changed on disk. Reload it, or overwrite with your version. (${message(error)})`)
    } finally {
      setBusy(false)
    }
  }

  async function toggleAuto() {
    try {
      const result = await typed<NoteAuto>(client().auto({ sessionID: sessionID(), toggle: true }))
      setAuto(result.enabled)
    } catch (error) {
      setNotice(`Could not change auto-capture: ${message(error)}`)
    }
  }

  function openFile() {
    try {
      ctx.system.openExternal(`file://${filePath()}`)
    } catch {
      void ctx.system.copy(filePath())
    }
  }

  return (
    <div style={column}>
      <div style={toolbar}>
        <div style={{ display: "flex", "align-items": "center", gap: "8px", "min-width": "0" }}>
          <span style={{ "font-weight": "600" }}>Notes</span>
          <button
            type="button"
            title={auto() ? "Auto-capture is on. Click to turn it off." : "Auto-capture is off. Click to turn it on."}
            onClick={() => void toggleAuto()}
            style={auto() ? badgeOn : badgeOff}
          >
            auto {auto() ? "on" : "off"}
          </button>
          <Show when={stale()}>
            <span style={badgeWarn}>file changed</span>
          </Show>
        </div>

        <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
          <Show
            when={editing()}
            fallback={
              <>
                <ctx.ui.Button size="small" variant="ghost" onClick={() => setEditing(true)}>
                  Edit
                </ctx.ui.Button>
                <ctx.ui.Button size="small" variant="ghost" onClick={openFile}>
                  Open file
                </ctx.ui.Button>
              </>
            }
          >
            <ctx.ui.Button size="small" variant="contrast" busy={busy()} onClick={() => void save()}>
              Save
            </ctx.ui.Button>
            <ctx.ui.Button
              size="small"
              variant="ghost"
              onClick={() => {
                setDraft(saved())
                setEditing(false)
                setStale(false)
                setNotice(undefined)
              }}
            >
              Cancel
            </ctx.ui.Button>
          </Show>
        </div>
      </div>

      <Show when={notice()}>
        <div style={noticeBar}>
          <span style={{ flex: "1", "min-width": "0" }}>{notice()}</span>
          <Show when={stale()}>
            <ctx.ui.Button size="small" variant="ghost" onClick={() => void load(sessionID())}>
              Reload
            </ctx.ui.Button>
            <ctx.ui.Button size="small" variant="danger" onClick={() => void save(true)}>
              Overwrite
            </ctx.ui.Button>
          </Show>
        </div>
      </Show>

      <div style={body}>
        <Show
          when={editing()}
          fallback={
            <Show
              when={content().trim()}
              fallback={
                <div style={empty}>
                  Nothing here yet. Add a line with <code>/note your text</code>, or press Edit.
                </div>
              }
            >
              <ctx.ui.Markdown text={content()} />
            </Show>
          }
        >
          <textarea
            value={draft()}
            spellcheck={false}
            onInput={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault()
                void save()
              }
            }}
            style={editor}
          />
        </Show>
      </div>

      <div style={footer}>
        <span style={pathText} title={filePath()}>
          {filePath()}
        </span>
        <ctx.ui.Button size="small" variant="ghost" onClick={() => void ctx.system.copy(filePath())}>
          Copy path
        </ctx.ui.Button>
      </div>
    </div>
  )
}

interface NoteRead {
  content: string
  revision: string
  path: string
  auto: boolean
}

interface NoteSaved {
  revision: string
}

interface NoteAuto {
  enabled: boolean
}

/** RPC methods typed by JSON Schema surface as unknown; the shapes are ours. */
async function typed<T>(result: Promise<unknown>): Promise<T> {
  return (await result) as T
}

function message(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String((error as { message: unknown }).message)
  return String(error)
}

const column = {
  display: "flex",
  "flex-direction": "column",
  height: "100%",
  "min-height": "0",
} as const

const toolbar = {
  display: "flex",
  "align-items": "center",
  "justify-content": "space-between",
  gap: "8px",
  padding: "8px 10px",
  "border-bottom": "1px solid color-mix(in srgb, currentColor 12%, transparent)",
} as const

const body = {
  flex: "1",
  "min-height": "0",
  overflow: "auto",
  padding: "10px",
} as const

const footer = {
  display: "flex",
  "align-items": "center",
  gap: "8px",
  padding: "6px 10px",
  "border-top": "1px solid color-mix(in srgb, currentColor 12%, transparent)",
} as const

const pathText = {
  flex: "1",
  "min-width": "0",
  overflow: "hidden",
  "text-overflow": "ellipsis",
  "white-space": "nowrap",
  opacity: "0.6",
  "font-size": "11px",
  "font-family": "var(--font-mono, ui-monospace, monospace)",
} as const

const editor = {
  width: "100%",
  height: "100%",
  "min-height": "240px",
  resize: "none",
  border: "1px solid color-mix(in srgb, currentColor 18%, transparent)",
  "border-radius": "8px",
  padding: "10px",
  background: "transparent",
  color: "inherit",
  font: "inherit",
  "font-family": "var(--font-mono, ui-monospace, monospace)",
  "font-size": "12px",
  "line-height": "1.6",
  outline: "none",
} as const

const empty = {
  opacity: "0.6",
  "font-size": "12px",
  "line-height": "1.6",
} as const

const noticeBar = {
  display: "flex",
  "align-items": "center",
  gap: "8px",
  padding: "8px 10px",
  "font-size": "12px",
  background: "color-mix(in srgb, #f5a524 12%, transparent)",
} as const

const badgeBase = {
  "font-size": "10px",
  "letter-spacing": "0.04em",
  "text-transform": "uppercase",
  padding: "2px 6px",
  "border-radius": "999px",
  border: "1px solid transparent",
  cursor: "pointer",
  background: "transparent",
  color: "inherit",
} as const

const badgeOn = {
  ...badgeBase,
  border: "1px solid color-mix(in srgb, #30a46c 55%, transparent)",
  color: "#30a46c",
} as const

const badgeOff = {
  ...badgeBase,
  border: "1px solid color-mix(in srgb, currentColor 20%, transparent)",
  opacity: "0.7",
} as const

const badgeWarn = {
  ...badgeBase,
  cursor: "default",
  border: "1px solid color-mix(in srgb, #f5a524 55%, transparent)",
  color: "#f5a524",
} as const
