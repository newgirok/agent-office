import type { Activity } from "./screen.ts";

const BUILTIN_ACTIVITY: Record<string, Activity> = {
  Read: "read",
  Grep: "search",
  Glob: "search",
  LSP: "search",
  WebSearch: "fetch",
  WebFetch: "fetch",
  Edit: "edit",
  Write: "edit",
  NotebookEdit: "edit",
  Bash: "execute",
  PowerShell: "execute",
  Agent: "delegate",
  Task: "delegate",
  SendMessage: "delegate",
  TodoWrite: "think",
  EnterPlanMode: "think",
  ExitPlanMode: "think",
};

const MCP_VERB_ACTIVITY: Record<string, Activity> = {
  send: "send",
  post: "send",
  reply: "send",
  publish: "send",
  invite: "send",
  pay: "send",
  delete: "delete",
  remove: "delete",
  create: "edit",
  update: "edit",
  write: "edit",
  edit: "edit",
  search: "search",
  find: "search",
  query: "search",
  get: "read",
  list: "read",
  read: "read",
};

function mcpWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .split(/[_-]+/)
    .filter((word) => word.length > 0)
    .map((word) => word.toLowerCase());
}

function mcpToolName(toolName: string): string | null {
  const parts = toolName.split("__");
  if (parts.length < 3 || parts[0] !== "mcp") {
    return null;
  }
  return parts.slice(2).join("__");
}

export function classifyTool(toolName: string): Activity {
  const builtin = BUILTIN_ACTIVITY[toolName];
  if (builtin) {
    return builtin;
  }

  const mcpTool = mcpToolName(toolName);
  if (mcpTool !== null) {
    for (const word of mcpWords(mcpTool)) {
      const activity = MCP_VERB_ACTIVITY[word];
      if (activity !== undefined) {
        return activity;
      }
    }
    return "other";
  }

  return "other";
}
