/**
 * 머리 위 아이콘·역할 아이콘 DOM 칸 — 그림(`head-icon-art.ts`·`role-icon-art.ts`)을 SVG로
 * 그린다. S5: `createElementNS`·`setAttribute`로만 만든다(`innerHTML` 금지). 그림마다 SVG를
 * 한 번 만들고 `cloneNode(true)`로 찍으며, 칸의 그림이 바뀔 때만 자식을 바꾼다.
 * 위치·숨김·z-index는 다른 칸처럼 `overlay-tag.ts`의 `write`로(바뀐 값만 DOM에).
 */

import type { CharacterFrame } from "./director.ts";
import { HEAD_ICON_ART, type IconArt } from "./head-icon-art.ts";
import type { IconCell, TagState } from "./overlay-tag.ts";
import { makeTag, write } from "./overlay-tag.ts";
import type { ScreenPoint } from "./view-fit.ts";
import { ROLE_ICON_ART } from "./role-icon-art.ts";
import styles from "./overlay.module.css";

/** 그림 1칸 = 2 CSS px — 작은 창에서도 같다(놓치면 안 되는 표시라 줄이지 않음). */
export const ICON_CSS_PIXEL = 2;
/** 역할 아이콘(7칸)과 이름표 사이 CSS px. */
const ROLE_GAP_PX = 2;

const SVG_NS = "http://www.w3.org/2000/svg";

function cls(name: string): string {
  return styles[name] ?? "";
}

const HEAD_CLASS = cls("icon");
const ROLE_CLASS = cls("role");

/** 같은 색이 가로로 이어진 칸을 `rect` 하나로 — 칸마다 `rect`를 만들지 않게. */
export function iconSvg(
  doc: Document,
  art: IconArt,
  cssPixel: number,
): SVGSVGElement {
  const width = Math.max(0, ...art.rows.map((row) => row.length));
  const height = art.rows.length;
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", String(width * cssPixel));
  svg.setAttribute("height", String(height * cssPixel));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("aria-hidden", "true");
  art.rows.forEach((row, y) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const color = art.colors[run[0][0] ?? ""];
      if (color === undefined) continue;
      const rect = doc.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", String(run.index));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(run[0].length));
      rect.setAttribute("height", "1");
      rect.setAttribute("fill", color);
      svg.appendChild(rect);
    }
  });
  return svg;
}

/** 그림마다 SVG를 한 번 만들어 두고 복제해 주는 도장. */
export type IconStamp = (art: IconArt) => Node;

export function createIconStamp(doc: Document): IconStamp {
  const made = new Map<IconArt, SVGSVGElement>();
  return (art) => {
    let svg = made.get(art);
    if (svg === undefined) {
      svg = iconSvg(doc, art, ICON_CSS_PIXEL);
      made.set(art, svg);
    }
    return svg.cloneNode(true);
  };
}

/** `pickable`이면 누르기 판정이 찾는 `data-agent-key`를 심는다(역할 아이콘만 — 설계 §3.2). */
export function makeIconCell(
  container: HTMLElement,
  key: string,
  part: string,
  pickable = false,
): IconCell {
  return { tag: makeTag(container, key, part, "div", pickable), art: null };
}

type BoxState = Omit<TagState, "text" | "maxWidth">;

/** 칸을 쓴다 — 글은 늘 비우고(자식은 SVG 하나), 그림이 바뀔 때만 자식을 바꾼다. */
function writeIcon(
  cell: IconCell,
  art: IconArt | null,
  box: BoxState,
  stamp: IconStamp,
): void {
  const hidden = box.hidden || art === null;
  write(cell.tag, { ...box, hidden, text: "", maxWidth: null });
  if (hidden || art === cell.art) return;
  cell.tag.el.replaceChildren(stamp(art));
  cell.art = art;
}

/**
 * 머리 위 아이콘 — 머리 위 점 가운데 아래끝, `iconLift`(그림 칸)만큼 위. 아이콘 크기가 창과
 * 무관하게 고정(칸 = `ICON_CSS_PIXEL`)이라 튐도 칸 단위 — 창 배율을 곱하면 큰 창에서 꼬리와 겹친다.
 * z-index는 주지 않아 모든 말풍선·이름표 아래(4단계 캔버스 아이콘과 같음) — 기다림 아이콘이
 * 이웃 말풍선 글을 덮지 않게.
 */
export function writeHeadIcon(
  f: CharacterFrame,
  cell: IconCell,
  head: ScreenPoint,
  stamp: IconStamp,
): void {
  const y = head.y - Math.round(f.iconLift * ICON_CSS_PIXEL);
  writeIcon(
    cell,
    f.icon === null ? null : HEAD_ICON_ART[f.icon],
    {
      transform: `translate(${head.x}px, ${y}px)`,
      className: HEAD_CLASS,
      hidden: !f.visible,
      zIndex: "",
    },
    stamp,
  );
}

/** 역할 아이콘 — 이름표 왼쪽 위(`labelAt`)에서 아이콘 폭 + 틈만큼 왼쪽. 작은 창에서도 보인다. */
export function writeRoleIcon(
  f: CharacterFrame,
  cell: IconCell,
  labelAt: ScreenPoint,
  zIndex: string,
  stamp: IconStamp,
): void {
  const art = ROLE_ICON_ART[f.roleIcon];
  const width = Math.max(0, ...art.rows.map((row) => row.length));
  const x = labelAt.x - width * ICON_CSS_PIXEL - ROLE_GAP_PX;
  writeIcon(
    cell,
    art,
    {
      transform: `translate(${x}px, ${labelAt.y}px)`,
      className: ROLE_CLASS,
      hidden: !f.visible,
      zIndex,
    },
    stamp,
  );
}
