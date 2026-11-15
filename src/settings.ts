import type { Plugin } from "@opencode/plugin"

type Context = Plugin.Context

const PREFIX = "auto/"

/** Auto-capture is off unless the plugin option or a per-session toggle turns it on. */
export async function autoEnabled(ctx: Context, sessionID: string): Promise<boolean> {
  const stored = await ctx.storage.get(`${PREFIX}${sessionID}`).catch(() => undefined)
  if (typeof stored === "boolean") return stored
  return ctx.options.auto === true
}

export async function setAuto(ctx: Context, sessionID: string, enabled: boolean): Promise<boolean> {
  await ctx.storage.set(`${PREFIX}${sessionID}`, enabled)
  return enabled
}

export async function toggleAuto(ctx: Context, sessionID: string, wanted?: boolean): Promise<boolean> {
  if (wanted !== undefined) return setAuto(ctx, sessionID, wanted)
  return setAuto(ctx, sessionID, !(await autoEnabled(ctx, sessionID)))
}
