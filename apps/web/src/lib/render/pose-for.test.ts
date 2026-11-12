import { describe, expect, it } from "vitest";
import type { Activity, Status } from "@agent-office/shared/screen";
import type { Place, PoseSpec } from "./pose-for.ts";
import { poseFor } from "./pose-for.ts";

const SEAT: Place = { kind: "seat" };

interface Row {
  readonly status: Status;
  readonly activity: Activity | null;
  readonly place: Place;
  readonly pose: PoseSpec["pose"];
  readonly icon: PoseSpec["icon"];
  readonly monitor: PoseSpec["monitor"];
}

/** 설계 §5.1 표 14줄 그대로. */
const ROWS: readonly Row[] = [
  {
    status: "waiting",
    activity: null,
    place: SEAT,
    pose: "sit-raise-hand",
    icon: "alert",
    monitor: "alert",
  },
  {
    status: "done",
    activity: null,
    place: SEAT,
    pose: "sit-lean-mug",
    icon: "check",
    monitor: "check",
  },
  {
    status: "idle",
    activity: null,
    place: SEAT,
    pose: "sit-lean",
    icon: null,
    monitor: "off",
  },
  {
    status: "failed",
    activity: null,
    place: SEAT,
    pose: "sit-slump",
    icon: "cross",
    monitor: "error",
  },
  {
    status: "working",
    activity: "think",
    place: SEAT,
    pose: "sit-think",
    icon: "thought",
    monitor: "on",
  },
  {
    status: "working",
    activity: "read",
    place: SEAT,
    pose: "sit-read",
    icon: null,
    monitor: "on",
  },
  {
    status: "working",
    activity: "edit",
    place: SEAT,
    pose: "sit-type",
    icon: null,
    monitor: "text",
  },
  {
    status: "working",
    activity: "execute",
    place: SEAT,
    pose: "sit-watch",
    icon: "hourglass",
    monitor: "progress",
  },
  {
    status: "working",
    activity: "search",
    place: { kind: "zone", zone: "library" },
    pose: "stand-shelf",
    icon: "magnifier",
    monitor: "on",
  },
  {
    status: "working",
    activity: "fetch",
    place: { kind: "zone", zone: "window" },
    pose: "stand-window",
    icon: null,
    monitor: "on",
  },
  {
    status: "working",
    activity: "delete",
    place: { kind: "zone", zone: "shredder" },
    pose: "stand-shred",
    icon: null,
    monitor: "on",
  },
  {
    status: "working",
    activity: "send",
    place: { kind: "zone", zone: "mailbox" },
    pose: "stand-mail",
    icon: null,
    monitor: "on",
  },
  {
    status: "working",
    activity: "delegate",
    place: { kind: "zone", zone: "meeting" },
    pose: "stand-gesture",
    icon: null,
    monitor: "on",
  },
  {
    status: "working",
    activity: "other",
    place: SEAT,
    pose: "sit-type",
    icon: null,
    monitor: "on",
  },
];

describe("poseFor — 설계 §5.1 표", () => {
  it.each(ROWS)(
    "$status/$activity → $pose",
    ({ status, activity, place, pose, icon, monitor }) => {
      const spec = poseFor({ status, activity });
      expect(spec.place).toEqual(place);
      expect(spec.pose).toBe(pose);
      expect(spec.icon).toBe(icon);
      expect(spec.monitor).toBe(monitor);
    },
  );

  it("working인데 activity가 null이면 think로 본다", () => {
    const spec = poseFor({ status: "working", activity: null });
    expect(spec.place).toEqual(SEAT);
    expect(spec.pose).toBe("sit-think");
    expect(spec.icon).toBe("thought");
    expect(spec.monitor).toBe("on");
  });
});
