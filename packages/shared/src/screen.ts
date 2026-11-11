export const STATUSES = [
  "working",
  "waiting",
  "done",
  "idle",
  "failed",
] as const;
export type Status = (typeof STATUSES)[number];

export const ACTIVITIES = [
  "think",
  "read",
  "search",
  "fetch",
  "edit",
  "delete",
  "execute",
  "send",
  "delegate",
  "other",
] as const;
export type Activity = (typeof ACTIVITIES)[number];

export type WaitingReason = "permission" | "question";

export interface AgentView {
  key: string;
  sessionId: string;
  agentId: string | null;
  agentType: string | null;
  folder: string;
  branch: string | null;
  status: Status;
  waitingReason: WaitingReason | null;
  activity: Activity | null;
  bubble: string;
  updatedAt: number;
  latencyMs: number | null;
}

export type ScreenMessage =
  | { type: "snapshot"; agents: AgentView[] }
  | { type: "upsert"; agent: AgentView }
  | { type: "remove"; key: string };
