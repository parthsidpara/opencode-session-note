// Exercises the context hook against a fake plugin context, outside the
// running plugin. No probe code ships in src/ for this.
import { build } from "esbuild"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

const root = await mkdtemp(join(tmpdir(), "session-note-hook-"))
process.env.XDG_DATA_HOME = root

const bundle = join(root, "hook.mjs")
await build({
  entryPoints: ["src/hook.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: bundle,
  logLevel: "silent",
})

const { registerHook } = await import(bundle)

const notesDir = join(root, "opencode", "session-notes")
await mkdir(notesDir, { recursive: true })

function shortID(sessionID) {
  return sessionID
    .replace(/^ses[_-]?/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .slice(-8)
}

async function noteFile(sessionID) {
  const path = join(notesDir, `2026-01-01-${shortID(sessionID)}.md`)
  await writeFile(
    path,
    [
      "---",
      `session: ${sessionID}`,
      "title: Test",
      "directory: /tmp",
      "created: 2026-01-01T00:00:00.000Z",
      "---",
      "",
      "# Session — Test",
      "",
      "## Notes",
      "",
      "- 10:00 (you) first pointer",
      "- 10:05 (build) second pointer",
      "",
    ].join("\n"),
  )
}

async function capture(auto, sessionID, withNotes) {
  const storage = new Map()
  if (auto !== undefined) storage.set(`auto/${sessionID}`, auto)
  if (withNotes) await noteFile(sessionID)

  let handler
  const ctx = {
    options: {},
    location: { directory: "/tmp" },
    storage: {
      get: async (key) => storage.get(key),
      set: async (key, value) => void storage.set(key, value),
    },
    session: {
      hook: async (_name, callback) => {
        handler = callback
        return { dispose: async () => {} }
      },
    },
  }

  await registerHook(ctx)
  const event = { sessionID, agent: "build", system: [], messages: [], options: {} }
  await handler(event)
  return event.system.map((part) => part.text).join("\n\n")
}

const checks = []
function check(name, ok, detail) {
  checks.push({ name, ok, detail })
}

const offNotes = await capture(false, "ses_testoffnotes0000000a", true)
check("off + notes injects the notes", offNotes.includes("<session-notes file="), offNotes.slice(0, 80))
check("off + notes says capture is OFF", offNotes.includes("Auto-capture is OFF"), "")
check("off + notes never says ON", !offNotes.includes("Auto-capture is ON"), "")

const onNotes = await capture(true, "ses_testonnotes00000000b", true)
check("on + notes injects the notes", onNotes.includes("<session-notes file="), "")
check("on + notes says capture is ON", onNotes.includes("Auto-capture is ON"), "")
check("on + notes never says OFF", !onNotes.includes("Auto-capture is OFF"), "")

const onEmpty = await capture(true, "ses_testonempty00000000c", false)
check("on + no notes still instructs capture", onEmpty.includes("Auto-capture is ON"), onEmpty.slice(0, 80))
check("on + no notes has no note block", !onEmpty.includes("<session-notes file="), "")

const offEmpty = await capture(false, "ses_testoffempty0000000d", false)
check("off + no notes injects nothing", offEmpty === "", offEmpty.slice(0, 80))

const defaultOff = await capture(undefined, "ses_testdefault0000000e", true)
check("unset flag falls back to off", defaultOff.includes("Auto-capture is OFF"), "")

let failed = 0
for (const { name, ok, detail } of checks) {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`)
  if (!ok) failed++
}

await rm(root, { recursive: true, force: true })

if (failed > 0) {
  console.error(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log(`\n${checks.length} checks passed`)
