import { Rpc } from "@opencode/plugin/rpc"

const sessionID = { type: "string" } as const
const text = { type: "string" } as const

/**
 * Contract between the server part (which owns the note files) and every
 * client that shows them: the Desktop side panel, and any other plugin.
 */
export const Notes = Rpc.define({
  id: "session-note",
  methods: {
    read: {
      input: {
        type: "object",
        properties: { sessionID },
        required: ["sessionID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: {
          content: text,
          revision: text,
          path: text,
          auto: { type: "boolean" },
        },
        required: ["content", "revision", "path", "auto"],
        additionalProperties: false,
      },
    },
    save: {
      input: {
        type: "object",
        properties: { sessionID, content: text, revision: text },
        required: ["sessionID", "content", "revision"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { revision: text },
        required: ["revision"],
        additionalProperties: false,
      },
      errors: {
        conflict: {
          type: "object",
          properties: { revision: text },
          required: ["revision"],
          additionalProperties: false,
        },
      },
    },
    append: {
      input: {
        type: "object",
        properties: { sessionID, text, by: text },
        required: ["sessionID", "text"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { revision: text, path: text },
        required: ["revision", "path"],
        additionalProperties: false,
      },
    },
    path: {
      input: {
        type: "object",
        properties: { sessionID },
        required: ["sessionID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { path: text },
        required: ["path"],
        additionalProperties: false,
      },
    },
    auto: {
      input: {
        type: "object",
        properties: { sessionID, enabled: { type: "boolean" }, toggle: { type: "boolean" } },
        required: ["sessionID"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { enabled: { type: "boolean" } },
        required: ["enabled"],
        additionalProperties: false,
      },
    },
  },
  events: {
    updated: {
      schema: {
        type: "object",
        properties: { sessionID, revision: text, source: text },
        required: ["sessionID", "revision", "source"],
        additionalProperties: false,
      },
    },
  },
})
