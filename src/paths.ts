import { homedir } from "node:os"
import { join } from "node:path"

/** `$XDG_DATA_HOME/opencode` or `~/.local/share/opencode`. */
export function dataRoot(): string {
  const xdg = process.env.XDG_DATA_HOME
  return xdg ? join(xdg, "opencode") : join(homedir(), ".local", "share", "opencode")
}

/** Where session notes live. Deliberately outside any project directory. */
export function notesDir(): string {
  return join(dataRoot(), "session-notes")
}

/** Stable, filesystem-safe tail of a session id, e.g. `ses_abc123def` -> `123def`. */
export function shortID(sessionID: string): string {
  const clean = sessionID
    .replace(/^ses[_-]?/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
  return clean.slice(-8) || "session"
}

/** `YYYY-MM-DD` in local time. */
export function dateStamp(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/** `HH:MM` in local time. */
export function clockStamp(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, "0")
  const m = String(date.getMinutes()).padStart(2, "0")
  return `${h}:${m}`
}
