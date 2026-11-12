/**
 * 상태·활동 → 모습 — 설계 §5.1 표.
 *
 * `working`인데 `activity`가 없으면(아직 활동을 못 받음) `think`로 본다.
 * 휴게 공간에 있을 때 앉는 자세를 서는 자세로 바꾸는 일은 캐릭터 감독
 * (Task 5)이 한다 — 이 함수는 상태·활동만 보고 정한다.
 */

import type { AgentView } from "@agent-office/shared/screen";
import type { ZoneName } from "./office-layout.ts";
import type { Icon, Pose } from "./sprites/character-sprites.ts";
import type { MonitorScreen } from "./sprites/office-sprites.ts";

export type Place =
  | { readonly kind: "seat" }
  | { readonly kind: "zone"; readonly zone: ZoneName };

export interface PoseSpec {
  readonly place: Place;
  readonly pose: Pose;
  readonly icon: Icon | null;
  readonly monitor: MonitorScreen;
}

const SEAT: Place = { kind: "seat" };

function zone(name: ZoneName): Place {
  return { kind: "zone", zone: name };
}

function poseForActivity(activity: AgentView["activity"]): PoseSpec {
  switch (activity) {
    case "read":
      return { place: SEAT, pose: "sit-read", icon: null, monitor: "on" };
    case "edit":
      return { place: SEAT, pose: "sit-type", icon: null, monitor: "text" };
    case "execute":
      return {
        place: SEAT,
        pose: "sit-watch",
        icon: "hourglass",
        monitor: "progress",
      };
    case "search":
      return {
        place: zone("library"),
        pose: "stand-shelf",
        icon: "magnifier",
        monitor: "on",
      };
    case "fetch":
      return {
        place: zone("window"),
        pose: "stand-window",
        icon: null,
        monitor: "on",
      };
    case "delete":
      return {
        place: zone("shredder"),
        pose: "stand-shred",
        icon: null,
        monitor: "on",
      };
    case "send":
      return {
        place: zone("mailbox"),
        pose: "stand-mail",
        icon: null,
        monitor: "on",
      };
    case "delegate":
      return {
        place: zone("meeting"),
        pose: "stand-gesture",
        icon: null,
        monitor: "on",
      };
    case "other":
      return { place: SEAT, pose: "sit-type", icon: null, monitor: "on" };
    case "think":
    case null:
    default:
      return {
        place: SEAT,
        pose: "sit-think",
        icon: "thought",
        monitor: "on",
      };
  }
}

export function poseFor(
  agent: Pick<AgentView, "status" | "activity">,
): PoseSpec {
  switch (agent.status) {
    case "waiting":
      return {
        place: SEAT,
        pose: "sit-raise-hand",
        icon: "alert",
        monitor: "alert",
      };
    case "done":
      return {
        place: SEAT,
        pose: "sit-lean-mug",
        icon: "check",
        monitor: "check",
      };
    case "idle":
      return { place: SEAT, pose: "sit-lean", icon: null, monitor: "off" };
    case "failed":
      return {
        place: SEAT,
        pose: "sit-slump",
        icon: "cross",
        monitor: "error",
      };
    case "working":
    default:
      return poseForActivity(agent.activity);
  }
}
