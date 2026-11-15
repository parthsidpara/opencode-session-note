import { Command, MenuItem, Panel, Plugin, type PanelTab } from "@opencode/plugin/gui"
import type { Command as CommandItem, MenuItem as MenuItemValue } from "@opencode/plugin/gui"
import { NotesPanel } from "./gui/panel"

const TAB_ID = "notes"

export default Plugin.define({
  i18n: {
    en: {
      "panel.title": "Notes",
      "command.open": "Open session notes",
      "menu.open": "Session notes",
    },
  },

  setup(ctx) {
    const key = `${ctx.id}:${TAB_ID}`

    const tab: PanelTab = {
      id: TAB_ID,
      get title() {
        return ctx.t("panel.title")
      },
      closable: "compact",
      fallback: true,
    }

    ctx.add(MenuItem, (): MenuItemValue => {
      const session = ctx.sessions.current()
      return {
        menu: "session.panel",
        id: TAB_ID,
        title: ctx.t("menu.open"),
        icon: "code-lines",
        description: "Session note",
        opened: !!session && ctx.layout.state(key, session) !== "closed",
        run: () => {
          const current = ctx.sessions.current()
          if (current) ctx.layout.open(key, current)
        },
      }
    })

    ctx.add(Command, (): CommandItem => ({
      id: "open",
      title: ctx.t("command.open"),
      description: "Show this session's note beside the conversation",
      group: "Session",
      section: "session",
      bind: "mod+shift+n",
      slash: { name: "notes" },
      run: () => {
        const session = ctx.sessions.current()
        if (session) ctx.layout.open(key, session)
      },
    }))

    ctx.add(Panel, {
      id: TAB_ID,
      region: "side",
      mobile: {
        get title() {
          return ctx.t("panel.title")
        },
        order: 40,
        kind: "menu",
        icon: "code-lines",
      },
      list: (input) => (input.open.includes(TAB_ID) ? [tab] : []),
      render: (props) => <NotesPanel session={props.session} />,
    })
  },
})
