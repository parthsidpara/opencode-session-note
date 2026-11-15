import type { Plugin } from "@opencode/plugin"
import { peekNote, type NoteMeta } from "./store"

type Context = Plugin.Context

/**
 * Frontmatter values are only used when a note file is created, so look the
 * session up only when it has no file yet.
 */
export async function metaFor(ctx: Context, sessionID: string): Promise<NoteMeta> {
  if (await peekNote(sessionID)) return {}
  const info = await ctx.session.get({ sessionID }).catch(() => undefined)
  return {
    title: info?.title,
    directory: info?.location.directory ?? ctx.location.directory,
  }
}
