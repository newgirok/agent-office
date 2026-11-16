/**
 * 리드 이름표 — 같은 구역에 리드가 둘 이상이면 브랜치 꼬리로 구분한다(설계 §3.2).
 *
 * `branchTail`은 브랜치 이름의 마지막 `/` 뒤(세션 cwd의 git 브랜치, 서버가 그대로
 * 보낸다 — S5: DOM에는 `textContent`로만 올라간다)를 `middleEllipsis`로 8자까지
 * 줄인다. `labelLeads`는 보이는 리드를 구역별로 묶어, 둘 이상이고 모든 꼬리가
 * 서로 다르면 꼬리를, 아니면 "리드 1"·"리드 2"…(프레임 순서)를 이름표 글로 쓴다.
 * 안 바뀌는 프레임은 같은 객체를 그대로 돌려줘(Review Focus 6) 가만히 있는
 * 장면에서 DOM 쓰기가 생기지 않는다.
 */

import type { CharacterFrame } from "./director-frame.ts";
import { middleEllipsis } from "./middle-ellipsis.ts";
import { zoneOfDesk } from "./team-colors.ts";

export const BRANCH_TAIL_MAX = 8;

/** 브랜치 이름의 마지막 `/` 뒤를 8자까지 가운데 줄임. 없거나 빈 꼬리면 null. */
export function branchTail(branch: string | null): string | null {
  if (branch === null || branch === "") return null;
  const i = branch.lastIndexOf("/");
  const tail = i === -1 ? branch : branch.slice(i + 1);
  if (tail === "") return null;
  return middleEllipsis(tail, BRANCH_TAIL_MAX, (s) => Array.from(s).length);
}

function labelsFor(
  leads: readonly CharacterFrame[],
  branchOf: (key: string) => string | null,
): ReadonlyMap<string, string> {
  const tails = leads.map((f) => branchTail(branchOf(f.key)));
  const distinct =
    tails.every((t) => t !== null) && new Set(tails).size === tails.length;
  const labels = new Map<string, string>();
  leads.forEach((f, i) => {
    labels.set(f.key, distinct ? (tails[i] as string) : `리드 ${i + 1}`);
  });
  return labels;
}

/** 구역별 리드 프레임(보이는 것만, 온 순서)을 모은다. */
function leadsByZone(
  frames: readonly CharacterFrame[],
): ReadonlyMap<number, CharacterFrame[]> {
  const byZone = new Map<number, CharacterFrame[]>();
  for (const f of frames) {
    if (!f.lead || !f.visible) continue;
    const zone = zoneOfDesk(f.deskId);
    if (zone === null) continue;
    const list = byZone.get(zone);
    if (list === undefined) byZone.set(zone, [f]);
    else list.push(f);
  }
  return byZone;
}

export function labelLeads(
  frames: readonly CharacterFrame[],
  branchOf: (key: string) => string | null,
): readonly CharacterFrame[] {
  const overrides = new Map<string, string>();
  for (const leads of leadsByZone(frames).values()) {
    if (leads.length < 2) continue;
    for (const [key, label] of labelsFor(leads, branchOf)) {
      overrides.set(key, label);
    }
  }

  if (overrides.size === 0) return frames;

  return frames.map((f) => {
    const label = overrides.get(f.key);
    return label === undefined ? f : { ...f, label };
  });
}
