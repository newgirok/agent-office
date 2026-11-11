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

const MCP_VERB_ACTIVITY: Array<{ pattern: RegExp; activity: Activity }> = [
  { pattern: /send|post|reply|publish|invite|pay/i, activity: "send" },
  { pattern: /delete|remove/i, activity: "delete" },
  { pattern: /create|update|write|edit/i, activity: "edit" },
  { pattern: /search|find|query/i, activity: "search" },
  { pattern: /get|list|read/i, activity: "read" },
];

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
    const match = MCP_VERB_ACTIVITY.find(({ pattern }) =>
      pattern.test(mcpTool),
    );
    return match?.activity ?? "other";
  }

  return "other";
}
