/**
 * 말풍선·이름표 오버레이 — 설계 §3.2·§3.3·§3.8·§5.6·§5.7.
 *
 * 캔버스 위 DOM 요소에 글을 **`textContent`로만** 적는다(S5 — `innerHTML` 금지).
 * key마다 말풍선·꼬리·이름표·머리 위 아이콘·역할 아이콘 칸을 하나씩 만들어 재사용하고,
 * 위치는 3D 기준점(머리 위·발)을 투영한 정수 CSS px(`overlay-points.ts`)를 캔버스 왼쪽
 * 위 기준 `transform`으로 준다. 글자 크기는 배율과 상관없이 CSS에서 고정. 매 틱
 * 불리지만 바뀐 값만 DOM에 쓴다(같은 글·위치를 다시 쓰면 레이아웃이 쓸데없이 돈다).
 * 아이콘 SVG는 `overlay-icon.ts`에 있다.
 * 한 요소의 상태 보관(`Tag`)·DOM 쓰기(`write`)는 `overlay-tag.ts`에, 말풍선
 * 한 틀 준비·쓰기는 `overlay-bubble.ts`에, 겹침 배치(§3.8)는
 * `bubble-layout.ts`에 있다. 폭은 글이 바뀔 때만 재서 `text-measure.ts`의
 * 캐시로 매 틱 레이아웃 읽기를 피한다(S5 전역 제약). 이름표 글은 실제 칸 폭에
 * 맞춰 `overlay-label-fit.ts`가 가운데를 줄인다(CSS 끝 말줄임만으로는 브랜치
 * 꼬리 같은 구분 글이 뭉개진다).
 */

import type { Status } from "@agent-office/shared/screen";
import { layoutBubbles, type BubbleRequest } from "./bubble-layout.ts";
import type { CharacterFrame } from "./director.ts";
import {
  createLabelFitter,
  type LabelFitter,
  type LabelMeasure,
} from "./overlay-label-fit.ts";
import {
  prepareBubble,
  writeBubbleEntry,
  type Prepared,
} from "./overlay-bubble.ts";
import {
  createIconStamp,
  makeIconCell,
  writeHeadIcon,
  writeRoleIcon,
  type IconStamp,
} from "./overlay-icon.ts";
import { footPoint, headPoint } from "./overlay-points.ts";
import { zoneOfDesk } from "./team-colors.ts";
import type { Entry } from "./overlay-tag.ts";
import { makeTag, write } from "./overlay-tag.ts";
import type { ScreenPoint, ViewFit } from "./view-fit.ts";
import {
  createLabelMeasurer,
  createTextMeasurer,
  offscreenLabelMeasure,
  offscreenMeasure,
} from "./text-measure.ts";
import styles from "./overlay.module.css";

export interface Overlay {
  update(frames: readonly CharacterFrame[], fit: ViewFit): void;
  destroy(): void;
  /** 이름표에 선택 테두리(설계 §3.3) — `null`이면 모두 지운다. */
  setSelected(key: string | null): void;
}

/** 발 점에서 이름표 위끝까지 논리 px(× `logicalScale`). */
const LABEL_GAP = 1;
/**
 * 말풍선 최대 폭(CSS px) — 요소에 직접 넣어 이 값 하나만 쓴다. 가장자리에서는
 * 정렬 기준을 바꿔(`overlay-anchor.ts`) 사무실 밖으로 나가지 않게 한다(왼쪽은
 * 잘리고, 오른쪽은 스크롤바를 만들어 배율이 오르내리는 고리를 막음).
 */
export const BUBBLE_MAX_WIDTH = 192;
/** 이름표 최대 폭(논리 px, 설계 §3.2) — `logicalScale`을 곱해서 쓴다. 이름표는 늘
 * 왼쪽 정렬이라 가장자리 고리가 필요 없다. */
export const LABEL_MAX_LOGICAL = 28;

/** CSS Modules 이름 — 없는 이름이면 빈 글(타입상 `string | undefined`라 한 번 접는다). */
function cls(name: string): string {
  return styles[name] ?? "";
}

// 이름표는 늘 왼쪽 정렬(§3.2)이라 start 하나만 쓴다 — center·end는 안 만든다.
const LABEL_CLASSES = [
  cls("tag"),
  cls("label"),
  cls("oneLine"),
  cls("alignStart"),
];

const STATUS_CLASS: Partial<Record<Status, string>> = {
  waiting: cls("waiting"),
  failed: cls("failed"),
  done: cls("done"),
};

function classOf(base: readonly string[], status: Status): string {
  const extra = STATUS_CLASS[status];
  return (extra === undefined ? base : [...base, extra]).join(" ");
}

/** 이름표 왼쪽 띠 — 책상의 구역 색(`cls("team0")`~`cls("team3")`), 책상이 없으면 그대로(기본 진갈). */
function labelClassOf(status: Status, deskId: number | null): string {
  const zone = zoneOfDesk(deskId);
  const base = classOf(LABEL_CLASSES, status);
  return zone === null ? base : `${base} ${cls(`team${zone}`)}`.trim();
}

function removeEntry(entry: Entry): void {
  entry.bubble.el.remove();
  entry.tail.el.remove();
  entry.label.el.remove();
  entry.icon.tag.el.remove();
  entry.role.tag.el.remove();
}

export function createOverlay(
  container: HTMLElement,
  options?: {
    measure?: (text: string, status: Status) => number;
    labelMeasure?: LabelMeasure;
  },
): Overlay {
  const entries = new Map<string, Entry>();
  const measure = options?.measure ?? createTextMeasurer(offscreenMeasure());
  const labelFitter: LabelFitter = createLabelFitter(
    options?.labelMeasure ?? createLabelMeasurer(offscreenLabelMeasure()),
  );
  const stamp: IconStamp = createIconStamp(container.ownerDocument);
  // 지난 update에 자리를 받은 key — 같은 순위에서 깜빡임(좌우로 튐)을 막는다.
  let shownBefore = new Set<string>();
  // 기록 창이 열린 에이전트 — 그 이름표에만 선택 테두리(설계 §3.3).
  let selectedKey: string | null = null;

  function entryFor(key: string): Entry {
    let entry = entries.get(key);
    if (entry === undefined) {
      entry = {
        bubble: makeTag(container, key, "bubble"),
        tail: makeTag(container, key, "tail"),
        label: makeTag(container, key, "label", "button"),
        icon: makeIconCell(container, key, "icon"),
        role: makeIconCell(container, key, "role"),
      };
      entries.set(key, entry);
    }
    return entry;
  }

  /** 이름표(작은 창이면 글자 숨김)와 그 왼쪽 역할 아이콘(작은 창에서도 보임). */
  function writeLabel(
    f: CharacterFrame,
    entry: Entry,
    foot: ScreenPoint,
    fit: ViewFit,
    zIndex: string,
  ): void {
    const scale = fit.logicalScale;
    const at: ScreenPoint = {
      x: Math.round(foot.x - 2 * scale),
      y: Math.round(foot.y + LABEL_GAP * scale),
    };
    const boxWidthPx = Math.round(LABEL_MAX_LOGICAL * scale);
    write(entry.label, {
      text: labelFitter.fit(f.key, f.label, boxWidthPx, f.status),
      transform: `translate(${at.x}px, ${at.y}px)`,
      className: labelClassOf(f.status, f.deskId),
      hidden: !f.visible || f.label === "" || fit.small,
      zIndex,
      maxWidth: boxWidthPx,
      ariaLabel: `${f.label} · ${f.folder}`,
    });
    entry.label.el.classList.toggle(cls("selected"), f.key === selectedKey);
    writeRoleIcon(f, entry.role, at, zIndex, stamp);
  }

  return {
    update(frames, fit) {
      const officeWidth = fit.cssWidth;
      // 작은 창(폭 720일 때의 방 배율 미만 — fit.small, §3.7): 말풍선 최대 폭은 min(192, 사무실 CSS 폭 × 0.3).
      const maxWidth = fit.small
        ? Math.min(BUBBLE_MAX_WIDTH, officeWidth * 0.3)
        : BUBBLE_MAX_WIDTH;
      const seen = new Set<string>();
      const prepared: Prepared[] = [];
      const requests: BubbleRequest[] = [];

      for (const f of frames) {
        if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
        seen.add(f.key);
        const entry = entryFor(f.key);
        const head = headPoint(f, fit);
        const next = prepareBubble(
          f,
          entry,
          head,
          fit.small,
          maxWidth,
          measure,
        );
        prepared.push(next.prepared);
        if (next.request !== null) requests.push(next.request);
        const zIndex = next.prepared.zIndex;
        writeLabel(f, entry, footPoint(f, fit), fit, zIndex);
        writeHeadIcon(f, entry.icon, head, stamp);
      }

      const placements = layoutBubbles(requests, {
        officeWidth,
        maxWidth,
        shownBefore,
        // 작은 창에서 겹친 기다림 말풍선은 어차피 못 읽는다 — 뒤 순위는 뺀다(§2.6).
        forceWaiting: !fit.small,
      });
      for (const p of prepared) {
        writeBubbleEntry(p, placements.get(p.f.key), maxWidth);
      }
      shownBefore = new Set(placements.keys());

      for (const [key, entry] of entries) {
        if (seen.has(key)) continue;
        removeEntry(entry);
        entries.delete(key);
        labelFitter.release(key);
      }
    },
    setSelected(key) {
      if (key === selectedKey) return;
      const prev = selectedKey;
      selectedKey = key;
      if (prev !== null) {
        entries.get(prev)?.label.el.classList.remove(cls("selected"));
      }
      if (key !== null) {
        entries.get(key)?.label.el.classList.add(cls("selected"));
      }
    },
    destroy() {
      for (const entry of entries.values()) removeEntry(entry);
      entries.clear();
    },
  };
}
