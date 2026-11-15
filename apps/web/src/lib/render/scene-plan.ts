/**
 * 한 틱의 그리는 순서 — 설계 §3.1·§3.2·§5.3, Task 3 그리기 순서.
 *
 * 바닥·가구는 렌더러가 시작 때 한 번 그린다. 그 위에 그리는 것은 "책상 묶음"
 * (앉은 캐릭터 → 그 책상 모니터, 고정 순서)과 선·걷는 캐릭터이며, 이 둘을
 * y 기준(아래가 앞)으로 섞는다. 모니터 아래끝 y가 좌석 y와 같아 y 정렬만으로는
 * 순서가 갈리지 않으므로 묶음 안 순서는 고정하고, 같은 y면 책상 묶음이 먼저다.
 * 표시(`marks`)는 모든 캐릭터 위 — 역할 아이콘이 먼저, 그 뒤 머리 위 아이콘.
 * 순수 함수라 jsdom에서 테스트한다.
 */

import type { CharacterFrame } from "./director.ts";
import type { Point } from "./office-layout.ts";
import { DESKS } from "./office-layout.ts";
import type { Icon } from "./sprites/character-sprites.ts";
import {
  CHARACTER_FOOT,
  HAIR_STYLES,
  HEAD_OFFSETS,
  ICON_SPRITES,
  POSE_FRAMES,
} from "./sprites/character-sprites.ts";
import { HAIR_WIDTH } from "./sprites/character/frame.ts";
import type { MonitorScreen } from "./sprites/office-sprites.ts";
import { MONITOR_SCREENS } from "./sprites/office-sprites.ts";
import type { SpriteDef } from "./sprites/sprite.ts";

export type SceneItem =
  | { readonly kind: "character"; readonly frame: CharacterFrame }
  | {
      readonly kind: "monitor";
      readonly deskId: number;
      readonly screen: MonitorScreen;
    };

/** 역할 아이콘·머리 위 아이콘 한 장 — `sprite`는 `MARK_SPRITES`의 key. */
export interface Mark {
  readonly frame: CharacterFrame;
  readonly sprite: string;
  readonly at: Point;
}

export interface ScenePlan {
  /** 뒤에서 앞 순서. */
  readonly items: readonly SceneItem[];
  /** 역할 표시가 `items`의 캐릭터 순서로 먼저, 그 뒤 머리 위 아이콘 — 모든
   * 캐릭터 위에 그린다. */
  readonly marks: readonly Mark[];
}

interface Group {
  readonly y: number;
  readonly rank: number;
  readonly items: readonly SceneItem[];
}

const DESK_RANK = 0;
const FREE_RANK = 1;

/** 모르는 자세·프레임·머리 모양·아이콘이나 좌표가 숫자가 아니면 그리지 않는다. */
function drawable(f: CharacterFrame): boolean {
  if (!f.visible || !Number.isFinite(f.x) || !Number.isFinite(f.y)) {
    return false;
  }
  return (
    POSE_FRAMES[f.pose]?.[f.frame] !== undefined &&
    HEAD_OFFSETS[f.pose]?.[f.frame] !== undefined &&
    HAIR_STYLES[f.look.hairStyle] !== undefined &&
    (f.icon === null || ICON_SPRITES[f.icon] !== undefined)
  );
}

function isSeatedAt(f: CharacterFrame, deskId: number): boolean {
  const seat = DESKS[deskId]?.seat;
  return (
    f.deskId === deskId &&
    seat !== undefined &&
    f.x === seat.x &&
    f.y === seat.y &&
    f.pose.startsWith("sit-")
  );
}

function screenOf(frames: readonly CharacterFrame[], deskId: number) {
  const owner = frames.find((f) => f.deskId === deskId && f.monitor !== null);
  const screen = owner?.monitor ?? "off";
  return MONITOR_SCREENS[screen] === undefined ? "off" : screen;
}

export function planScene(frames: readonly CharacterFrame[]): ScenePlan {
  const shown = frames.filter(drawable);
  const seated = new Set<CharacterFrame>();
  const groups: Group[] = DESKS.map((desk) => {
    const sitter = shown.find((f) => isSeatedAt(f, desk.id));
    const monitor: SceneItem = {
      kind: "monitor",
      deskId: desk.id,
      screen: screenOf(frames, desk.id),
    };
    if (sitter === undefined) {
      return { y: desk.seat.y, rank: DESK_RANK, items: [monitor] };
    }
    seated.add(sitter);
    const body: SceneItem = { kind: "character", frame: sitter };
    return { y: desk.seat.y, rank: DESK_RANK, items: [body, monitor] };
  });
  for (const f of shown) {
    if (seated.has(f)) continue;
    const body: SceneItem = { kind: "character", frame: f };
    groups.push({ y: f.y, rank: FREE_RANK, items: [body] });
  }

  // Array.prototype.sort는 안정 정렬 — 같은 (y, rank)면 들어온 순서.
  groups.sort((a, b) => a.y - b.y || a.rank - b.rank);
  const items = groups.flatMap((group) => group.items);
  const characters = items.flatMap((item) =>
    item.kind === "character" ? [item.frame] : [],
  );
  const roleMarks = characters.map((f) => roleMarkOf(f));
  const iconMarks = characters.flatMap((f) =>
    f.icon === null ? [] : [iconMarkOf(f, f.icon)],
  );
  return { items, marks: [...roleMarks, ...iconMarks] };
}

/** 역할 아이콘 왼쪽 위 — 발 기준 (−10, +2), 앉아 있으면 책상 앞판(9px) 안. */
function roleIconOrigin(f: CharacterFrame): Point {
  return { x: f.x - 10, y: f.y + 2 };
}

function roleMarkOf(f: CharacterFrame): Mark {
  return { frame: f, sprite: `role-${f.roleIcon}`, at: roleIconOrigin(f) };
}

function iconMarkOf(f: CharacterFrame, icon: Icon): Mark {
  return { frame: f, sprite: icon, at: iconOrigin(f, ICON_SPRITES[icon]) };
}

/** 캐릭터 틀(20×26)의 왼쪽 위. */
export function characterOrigin(f: CharacterFrame): Point {
  return { x: f.x - CHARACTER_FOOT.x, y: f.y - CHARACTER_FOOT.y };
}

/** 아이콘 아래끝과 머리 위 사이 빈칸. */
const ICON_GAP = 1;

/**
 * 머리 위 가운데. 자세의 첫 프레임 머리 자리에 맞춰 흔들리지 않게 하고,
 * 감독이 정한 `iconLift`만큼만 위로 띄운다(기다림만 튐 — reducedMotion이면 0).
 */
export function iconOrigin(f: CharacterFrame, icon: SpriteDef): Point {
  const origin = characterOrigin(f);
  const head = HEAD_OFFSETS[f.pose]?.[0] ?? { x: 0, y: 0 };
  return {
    x:
      origin.x +
      head.x +
      Math.floor(HAIR_WIDTH / 2) -
      Math.floor(icon.width / 2),
    y: origin.y + head.y - ICON_GAP - icon.height - f.iconLift,
  };
}
