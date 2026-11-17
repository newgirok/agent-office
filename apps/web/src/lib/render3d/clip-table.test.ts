/**
 * 자세 → 클립 표·방향·앉기 높이 — three 없음. 클립이 일부만 있거나 없어도 가장 가까운
 * 클립, 그마저 없으면 null(바인드 포즈)로 던지지 않는다(Review Focus 5).
 */

import { describe, expect, it } from "vitest";
import { POSES, type Pose } from "../render/frame-kinds.ts";
import { DESKS, DOOR } from "../render/office-layout.ts";
import { DESK_SEAT_HEIGHT, SOFA_SEAT_HEIGHT } from "../render/world-heights.ts";
import { CHARACTER_CLIPS } from "./asset-manifest.ts";
import { POSE_CLIPS, poseYaw, resolveClip, rootHeight } from "./clip-table.ts";
import { facingYaw } from "./office-props.ts";

const SEAT = DESKS[0]?.seat ?? DOOR;

describe("POSE_CLIPS·resolveClip", () => {
  it("자세 19개가 모두 표에 있고, 표의 클립은 모두 CHARACTER_CLIPS 이름이다", () => {
    expect(POSES).toHaveLength(19);
    expect(Object.keys(POSE_CLIPS).sort()).toEqual([...POSES].sort());
    for (const pose of POSES) {
      expect(POSE_CLIPS[pose].length).toBeGreaterThan(0);
      for (const choice of POSE_CLIPS[pose]) {
        expect(CHARACTER_CLIPS).toContain(choice.clip);
      }
    }
  });

  it("CHARACTER_CLIPS가 다 있으면 모든 자세가 클립을 얻고, 표의 첫 줄을 고른다", () => {
    const all = new Set(CHARACTER_CLIPS);
    for (const pose of POSES) {
      expect(resolveClip(pose, all)).toEqual(POSE_CLIPS[pose][0]);
    }
  });

  it("대기 클립 하나만 있으면 모든 자세가 그 클립이다", () => {
    const only = new Set(["idle"]);
    for (const pose of POSES)
      expect(resolveClip(pose, only)?.clip).toBe("idle");
  });

  it("앉은 대기 + 대기만 있으면 앉은 자세는 앉은 대기, 선 자세는 대기", () => {
    const two = new Set(["sit", "idle"]);
    expect(resolveClip("sit-type", two)?.clip).toBe("sit");
    expect(resolveClip("sit-slump", two)?.clip).toBe("sit");
    expect(resolveClip("stand-shelf", two)?.clip).toBe("idle");
    expect(resolveClip("walk-left", two)?.clip).toBe("idle");
  });

  it("끝남 끄덕임은 한 번만(끝 자세에서 멈춤), 막힘 고개 젓기는 해결 전까지 반복", () => {
    expect(POSE_CLIPS["sit-lean-mug"][0]).toEqual({
      clip: "emote-yes",
      loop: false,
    });
    expect(POSE_CLIPS["sit-slump"][0]).toEqual({
      clip: "emote-no",
      loop: true,
    });
  });

  it("클립이 하나도 없거나 모르는 자세여도 던지지 않는다 — 없으면 null", () => {
    for (const pose of POSES) expect(resolveClip(pose, new Set())).toBeNull();
    const unknown = "dance" as Pose;
    expect(resolveClip(unknown, new Set(["idle"]))?.clip).toBe("idle");
    expect(resolveClip(unknown, new Set())).toBeNull();
  });
});

describe("poseYaw", () => {
  it("책상에 앉으면 화면 쪽(동쪽 — 카메라 쪽), 걷기는 걷는 쪽", () => {
    expect(poseYaw("sit-type", SEAT)).toBe(facingYaw("east"));
    expect(poseYaw("walk-up", SEAT)).toBe(Math.PI);
    expect(poseYaw("walk-down", SEAT)).toBe(0);
    expect(poseYaw("walk-left", SEAT)).toBe(facingYaw("west"));
    expect(poseYaw("walk-right", SEAT)).toBe(facingYaw("east"));
  });

  it("회의실 손짓은 탁자 쪽 — 뒤 칸(y < 90)은 남쪽, 앞 칸은 북쪽", () => {
    expect(poseYaw("stand-gesture", { x: 404, y: 72 })).toBe(0);
    expect(poseYaw("stand-gesture", { x: 404, y: 108 })).toBe(Math.PI);
  });

  it("벽·책장 쪽 자세는 북쪽, 파쇄기는 서쪽, 소파는 남쪽, 서기는 카메라 쪽", () => {
    expect(poseYaw("stand-shelf", SEAT)).toBe(Math.PI);
    expect(poseYaw("stand-window", SEAT)).toBe(Math.PI);
    expect(poseYaw("stand-mail", SEAT)).toBe(Math.PI);
    expect(poseYaw("stand-shred", SEAT)).toBe(facingYaw("west"));
    expect(poseYaw("sofa-rest", SEAT)).toBe(0);
    expect(poseYaw("stand", SEAT)).toBe(Math.PI / 4);
  });

  it("모르는 자세는 던지지 않고 유한한 값", () => {
    expect(Number.isFinite(poseYaw("dance" as Pose, SEAT))).toBe(true);
  });
});

describe("rootHeight", () => {
  it("책상 앉기는 의자 높이, 소파는 소파 높이, 그 밖은 바닥", () => {
    expect(rootHeight("sit-type")).toBe(DESK_SEAT_HEIGHT);
    expect(rootHeight("sit-raise-hand")).toBe(DESK_SEAT_HEIGHT);
    expect(rootHeight("sofa-rest")).toBe(SOFA_SEAT_HEIGHT);
    expect(rootHeight("stand")).toBe(0);
    expect(rootHeight("walk-left")).toBe(0);
    expect(rootHeight("dance" as Pose)).toBe(0);
  });
});
