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
  // 자기 키로만 찾는다 — 그냥 `[toolName]`은 프로토타입까지 찾아 `constructor`·`toString`·
  // `__proto__` 같은 이름에 함수·객체를 낸다.
  if (Object.hasOwn(BUILTIN_ACTIVITY, toolName)) {
    return BUILTIN_ACTIVITY[toolName] ?? "other";
  }

  const mcpTool = mcpToolName(toolName);
  if (mcpTool !== null) {
    for (const word of mcpWords(mcpTool)) {
      // 자기 키로만 찾는다(위 BUILTIN_ACTIVITY와 같은 이유 — `constructor_info`).
      if (Object.hasOwn(MCP_VERB_ACTIVITY, word)) {
        return MCP_VERB_ACTIVITY[word] ?? "other";
      }
    }
    return "other";
  }

  return "other";
}
