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
import { ZONE_COUNT } from "./office-layout.ts";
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
  type IconStamp,
} from "./overlay-icon.ts";
import {
  forceLabelFallback,
  withSelectedClass,
  writeLabel,
} from "./overlay-label.ts";
import { footPoint, headPoint } from "./overlay-points.ts";
import type { Entry } from "./overlay-tag.ts";
import { makeTag, write } from "./overlay-tag.ts";
import type { ViewFit } from "./view-fit.ts";
import {
  createLabelMeasurer,
  createTextMeasurer,
  offscreenLabelMeasure,
  offscreenMeasure,
} from "./text-measure.ts";

export interface Overlay {
  update(frames: readonly CharacterFrame[], fit: ViewFit): void;
  destroy(): void;
  /** 이름표에 선택 테두리(설계 §3.3) — `null`이면 모두 지운다. `this`를 안 써서
   * `office-scene.ts`가 메서드 참조를 그대로 돌려줘도 안전(`this: void`). */
  setSelected(this: void, key: string | null): void;
}

/**
 * 말풍선 최대 폭(CSS px) — 요소에 직접 넣어 이 값 하나만 쓴다. 가장자리에서는
 * 정렬 기준을 바꿔(`overlay-anchor.ts`) 사무실 밖으로 나가지 않게 한다(왼쪽은
 * 잘리고, 오른쪽은 스크롤바를 만들어 배율이 오르내리는 고리를 막음).
 */
export const BUBBLE_MAX_WIDTH = 192;
export {
  LABEL_MAX_LOGICAL,
  LEAD_BRANCH_LABEL_MAX_LOGICAL,
} from "./overlay-label.ts";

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
  // 구역별 브랜치 꼬리 리드 묶음(설계 §3.1 두 번째 단계) — 구역 수가 고정이라
  // 틱마다 새로 만들지 않고 비웠다 채운다(S5 성능 제약: 매 틱 새 배열·Map 금지).
  const zoneLeads: { key: string; fallbackText: string | null }[][] =
    Array.from({ length: ZONE_COUNT }, () => []);
  const zoneFellBack = new Array<boolean>(ZONE_COUNT).fill(false);

  function entryFor(key: string): Entry {
    let entry = entries.get(key);
    if (entry === undefined) {
      entry = {
        bubble: makeTag(container, key, "bubble"),
        tail: makeTag(container, key, "tail"),
        label: makeTag(container, key, "label", "button"),
        icon: makeIconCell(container, key, "icon"),
        // 이름표 바로 왼쪽 역할 아이콘도 같은 key를 누를 수 있게(Minor 5 리뷰).
        role: makeIconCell(container, key, "role", true),
      };
      entries.set(key, entry);
    }
    return entry;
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
        const labelFit = writeLabel(
          f,
          entry,
          footPoint(f, fit),
          fit,
          zIndex,
          selectedKey,
          labelFitter,
          stamp,
        );
        // 리드 브랜치 꼬리만 구역 묶음에 넣는다(설계 §3.1) — 역할 표 밖 서브
        // 이름(§3.2)의 labelFallback은 구역 통일과 무관하다. f.zone은 책상이
        // 없어도(걸어 나가는 중 등) 팀이 같으면 같은 구역이다(director.ts의
        // zoneOf) — deskId 기반 zoneOfDesk를 쓰면 퇴장 중 리드가 빠진다.
        if (f.lead && f.labelFallback !== null) {
          const zone = f.zone;
          if (zone !== null) {
            zoneLeads[zone]?.push({
              key: f.key,
              fallbackText: labelFit.fallbackText,
            });
            if (labelFit.fellBack) zoneFellBack[zone] = true;
          }
        }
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

      // 구역 두 번째 단계(설계 §3.1) — 캐시된 fit 결과만 읽어(재측정 없음) 한
      // 구역에서 하나라도 떨어졌으면(fellBack) 나머지도 같은 칸에 맞춘 fallback으로.
      for (let zone = 0; zone < ZONE_COUNT; zone += 1) {
        const members = zoneLeads[zone];
        if (members === undefined) continue;
        if (zoneFellBack[zone]) {
          for (const { key, fallbackText } of members) {
            if (fallbackText === null) continue;
            const entry = entries.get(key);
            if (entry !== undefined) forceLabelFallback(entry, fallbackText);
          }
        }
        members.length = 0;
        zoneFellBack[zone] = false;
      }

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
      // 다음 update(틱)를 안 기다리고 바로 반영 — write()를 한 번 더 불러서
      // (클래스 계산은 같은 길, `Tag` 캐시도 같이 갱신돼 다음 틱과 어긋나지 않는다).
      for (const [k, selected] of [
        [prev, false],
        [key, true],
      ] as const) {
        if (k === null) continue;
        const label = entries.get(k)?.label;
        if (label === undefined) continue;
        write(label, {
          text: label.text ?? "",
          transform: label.transform,
          className: withSelectedClass(label.className, selected),
          hidden: label.hidden ?? true,
          zIndex: label.zIndex,
          maxWidth: label.maxWidth,
          ariaLabel: label.ariaLabel,
        });
      }
    },
    destroy() {
      for (const entry of entries.values()) removeEntry(entry);
      entries.clear();
    },
  };
}
