import { createHash } from "node:crypto"
import { chmod, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { clockStamp, dateStamp, notesDir, shortID } from "./paths"

/** One note file per session, discovered by the id suffix in its name. */
const resolved = new Map<string, string>()

export interface NoteMeta {
  /** Session title, when known. Only used when the file is created. */
  title?: string
  /** Session workspace directory, when known. Only used when the file is created. */
  directory?: string
}

export interface NoteFile {
  readonly path: string
  readonly content: string
  /** Content hash; used for optimistic concurrency on save. */
  readonly revision: string
}

const NOTES_HEADING = "## Notes"

/** Notes may hold anything the user types, so keep them private. */
const DIR_MODE = 0o700
const FILE_MODE = 0o600

function revisionOf(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16)
}

/** Values in frontmatter are one line each; keep them from breaking the block. */
function clean(value: string | undefined): string {
  return (value ?? "").replace(/[\r\n]+/g, " ").trim()
}

function header(sessionID: string, meta: NoteMeta, now: Date): string {
  const title = clean(meta.title) || "Session"
  return [
    "---",
    `session: ${sessionID}`,
    `title: ${title}`,
    `directory: ${clean(meta.directory)}`,
    `created: ${now.toISOString()}`,
    "---",
    "",
    `# Session — ${title}`,
    "",
    NOTES_HEADING,
    "",
    "",
  ].join("\n")
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function secure(path: string): Promise<void> {
  await chmod(path, FILE_MODE).catch(() => {})
}

async function ensureDir(): Promise<string> {
  const dir = notesDir()
  await mkdir(dir, { recursive: true, mode: DIR_MODE })
  await chmod(dir, DIR_MODE).catch(() => {})
  return dir
}

async function findExisting(sessionID: string): Promise<string | undefined> {
  const cached = resolved.get(sessionID)
  if (cached && (await exists(cached))) return cached

  const suffix = `-${shortID(sessionID)}.md`
  try {
    const entries = await readdir(notesDir())
    const hit = entries.find((entry) => entry.endsWith(suffix))
    if (hit) {
      const path = join(notesDir(), hit)
      resolved.set(sessionID, path)
      return path
    }
  } catch {
    // Directory does not exist yet.
  }
  return undefined
}

/** Create the note file if this session has none, then return its path. */
export async function ensureNote(sessionID: string, meta: NoteMeta = {}): Promise<string> {
  await ensureDir()

  const existing = await findExisting(sessionID)
  if (existing) {
    await secure(existing)
    return existing
  }

  const path = join(notesDir(), `${dateStamp()}-${shortID(sessionID)}.md`)

  try {
    await writeFile(path, header(sessionID, meta, new Date()), { flag: "wx", mode: FILE_MODE })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
    // Another caller won the race; its name may differ if the date changed.
    const other = await findExisting(sessionID)
    if (!other) throw error
    return other
  }

  resolved.set(sessionID, path)
  return path
}

export async function readNote(sessionID: string, meta: NoteMeta = {}): Promise<NoteFile> {
  const path = await ensureNote(sessionID, meta)
  const content = await readFile(path, "utf8").catch(() => "")
  return { path, content, revision: revisionOf(content) }
}

/** Read without creating a file. Returns undefined when the session has no notes yet. */
export async function peekNote(sessionID: string): Promise<NoteFile | undefined> {
  const path = await findExisting(sessionID)
  if (!path) return undefined
  const content = await readFile(path, "utf8").catch(() => undefined)
  if (content === undefined) return undefined
  return { path, content, revision: revisionOf(content) }
}

/** Append one pointer line. Newlines collapse so a pointer stays one line. */
export async function appendNote(
  sessionID: string,
  text: string,
  by: string,
  meta: NoteMeta = {},
): Promise<NoteFile> {
  const file = await readNote(sessionID, meta)
  const line = `- ${clockStamp()} (${by}) ${text.replace(/\s*[\r\n]+\s*/g, " ").trim()}\n`
  const content = file.content.endsWith("\n") || file.content === "" ? file.content + line : `${file.content}\n${line}`
  await writeFile(file.path, content, { encoding: "utf8", mode: FILE_MODE })
  return { path: file.path, content, revision: revisionOf(content) }
}

/** Replace the whole file. Caller is responsible for checking `revision` first. */
export async function writeNote(sessionID: string, content: string, meta: NoteMeta = {}): Promise<NoteFile> {
  const path = await ensureNote(sessionID, meta)
  const next = content.endsWith("\n") ? content : `${content}\n`
  await writeFile(path, next, { encoding: "utf8", mode: FILE_MODE })
  return { path, content: next, revision: revisionOf(next) }
}

/** Reset to a fresh header, keeping the session identity. */
export async function resetNote(sessionID: string, meta: NoteMeta = {}): Promise<NoteFile> {
  const path = await ensureNote(sessionID, meta)
  const content = header(sessionID, meta, new Date())
  await writeFile(path, content, { encoding: "utf8", mode: FILE_MODE })
  return { path, content, revision: revisionOf(content) }
}

/** The last `limit` pointer lines, ignoring the header and blank space. */
export function tailNotes(content: string, limit: number): string[] {
  const lines = content.split("\n")
  const notes: string[] = []
  for (const line of lines) {
    if (/^-\s/.test(line.trim())) notes.push(line.trimEnd())
  }
  return notes.slice(-limit)
}

export function hasNotes(content: string): boolean {
  return /^\s*-\s+\S/m.test(content)
}
