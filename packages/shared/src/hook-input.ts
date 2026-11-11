import { z } from "zod";

export const TOOL_INPUT_KEYS = [
  "file_path",
  "notebook_path",
  "path",
  "pattern",
  "command",
  "url",
  "query",
  "description",
  "subagent_type",
] as const;

export type ToolInputDigest = Partial<
  Record<(typeof TOOL_INPUT_KEYS)[number], string>
>;

function digestToolInput(raw: unknown): ToolInputDigest {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {};
  }
  const source = raw as Record<string, unknown>;
  const digest: ToolInputDigest = {};
  for (const key of TOOL_INPUT_KEYS) {
    const value = source[key];
    if (typeof value === "string") {
      digest[key] = value;
    }
  }
  return digest;
}

const toolInput = z.unknown().optional().transform(digestToolInput);

const common = {
  session_id: z.string(),
  cwd: z.string(),
  agent_id: z.string().optional(),
  agent_type: z.string().optional(),
};

const preToolUse = z.object({
  hook_event_name: z.literal("PreToolUse"),
  ...common,
  tool_name: z.string(),
  tool_use_id: z.string(),
  tool_input: toolInput,
});

const postToolUse = z.object({
  hook_event_name: z.literal("PostToolUse"),
  ...common,
  tool_name: z.string(),
  tool_use_id: z.string(),
});

const postToolUseFailure = z.object({
  hook_event_name: z.literal("PostToolUseFailure"),
  ...common,
  tool_name: z.string(),
  tool_use_id: z.string(),
});

const permissionRequest = z.object({
  hook_event_name: z.literal("PermissionRequest"),
  ...common,
  tool_name: z.string(),
  tool_input: toolInput,
});

const notification = z.object({
  hook_event_name: z.literal("Notification"),
  ...common,
  notification_type: z.string(),
});

const sessionStart = z.object({
  hook_event_name: z.literal("SessionStart"),
  ...common,
  source: z.string(),
});

const sessionEnd = z.object({
  hook_event_name: z.literal("SessionEnd"),
  ...common,
  reason: z.string(),
});

const subagentStart = z.object({
  hook_event_name: z.literal("SubagentStart"),
  ...common,
});

const subagentStop = z.object({
  hook_event_name: z.literal("SubagentStop"),
  ...common,
});

const userPromptSubmit = z.object({
  hook_event_name: z.literal("UserPromptSubmit"),
  ...common,
});

const stop = z.object({
  hook_event_name: z.literal("Stop"),
  ...common,
});

const stopFailure = z.object({
  hook_event_name: z.literal("StopFailure"),
  ...common,
  error: z.string(),
});

export const hookInputSchema = z.discriminatedUnion("hook_event_name", [
  preToolUse,
  postToolUse,
  postToolUseFailure,
  permissionRequest,
  notification,
  sessionStart,
  sessionEnd,
  subagentStart,
  subagentStop,
  userPromptSubmit,
  stop,
  stopFailure,
]);

export type HookInput = z.output<typeof hookInputSchema>;

export function parseHookInput(raw: unknown): HookInput | null {
  const result = hookInputSchema.safeParse(raw);
  return result.success ? result.data : null;
}
