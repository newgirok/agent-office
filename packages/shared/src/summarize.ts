import type { ToolInputDigest } from "./hook-input.ts";

function lastPathSegment(path: string): string {
  const segments = path.split(/[\\/]/);
  return segments[segments.length - 1] ?? path;
}

function firstLine(text: string): string {
  return text.split(/\r?\n/)[0] ?? text;
}

function mcpServerAndTool(
  toolName: string,
): { server: string; tool: string } | null {
  const parts = toolName.split("__");
  if (parts.length < 3 || parts[0] !== "mcp") {
    return null;
  }
  return { server: parts[1] ?? "", tool: parts.slice(2).join("__") };
}

export function summarizeTool(
  toolName: string,
  input: ToolInputDigest,
): string {
  if (toolName === "Read") {
    const path = input.file_path ?? input.notebook_path ?? input.path;
    if (path) {
      return `${lastPathSegment(path)} 읽는 중`;
    }
  }

  if (
    toolName === "Edit" ||
    toolName === "Write" ||
    toolName === "NotebookEdit"
  ) {
    const path = input.file_path ?? input.notebook_path ?? input.path;
    if (path) {
      return `${lastPathSegment(path)} 고치는 중`;
    }
  }

  if (toolName === "Grep" || toolName === "Glob") {
    if (input.pattern) {
      return `"${input.pattern}" 찾는 중`;
    }
  }

  if (toolName === "Bash" || toolName === "PowerShell") {
    const description = input.description
      ? firstLine(input.description).trim()
      : "";
    if (description) {
      return description;
    }
    if (input.command) {
      return `${firstLine(input.command)} 실행 중`;
    }
  }

  if (toolName === "WebSearch") {
    if (input.query) {
      return `웹 검색: ${input.query}`;
    }
  }

  if (toolName === "WebFetch") {
    if (input.url) {
      try {
        return `웹 읽기: ${new URL(input.url).host}`;
      } catch {
        return toolName;
      }
    }
  }

  if (toolName === "Agent" || toolName === "Task") {
    const label = input.subagent_type ?? input.description;
    if (label) {
      return `${label}에게 맡김`;
    }
  }

  const mcp = mcpServerAndTool(toolName);
  if (mcp) {
    return `${mcp.server} · ${mcp.tool}`;
  }

  return toolName;
}
