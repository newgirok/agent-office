/**
 * 리드 이름표 — 같은 구역에 리드가 둘 이상이면 브랜치 꼬리로 구분한다(설계 §3.2).
 *
 * `branchTail`은 브랜치 이름의 마지막 `/` 뒤(세션 cwd의 git 브랜치, 서버가 그대로
 * 보낸다 — S5: DOM에는 `textContent`로만 올라간다)를 그대로 돌려준다 — 줄이지
 * 않는다. 감독은 렌더러·글 폭 재기를 모른다(렌더러 경계): 실제 칸 폭에 맞춰
 * 가운데를 줄이는 일은 `overlay-label-fit.ts`(오버레이 쪽)가 맡는다. `labelLeads`는
 * 보이는 리드를 **팀 구역**(`zoneOf` — 책상 자리가 없어도, 걸어 나가는 중이어도
 * 팀이 같으면 같은 구역)별로 묶어, 둘 이상이고 모든 꼬리가 서로 다르면 꼬리를,
 * 아니면 "리드 1"·"리드 2"…(프레임 순서)를 이름표 글로 쓴다. 꼬리를 쓴 프레임은
 * `labelFallback`에 그 순번을 같이 담아(오버레이가 칸이 좁으면 대신 쓴다) 둔다.
 * 안 바뀌는 프레임은 같은 객체를 그대로 돌려줘(Review Focus 6) 가만히 있는
 * 장면에서 DOM 쓰기가 생기지 않는다.
 */

import type { CharacterFrame } from "./director-frame.ts";

interface LeadLabel {
  readonly label: string;
  /** 꼬리를 쓴 프레임만(순번은 이미 꼬리 자리라 null). */
  readonly labelFallback: string | null;
}

/** 브랜치 이름의 마지막 `/` 뒤. 끝이 `/`(꼬리 없음)·빈 글·null이면 null. */
export function branchTail(branch: string | null): string | null {
  if (branch === null || branch === "") return null;
  const i = branch.lastIndexOf("/");
  const tail = i === -1 ? branch : branch.slice(i + 1);
  return tail === "" ? null : tail;
}

function labelsFor(
  leads: readonly CharacterFrame[],
  branchOf: (key: string) => string | null,
): ReadonlyMap<string, LeadLabel> {
  const tails = leads.map((f) => branchTail(branchOf(f.key)));
  const distinct =
    tails.every((t) => t !== null) && new Set(tails).size === tails.length;
  const labels = new Map<string, LeadLabel>();
  leads.forEach((f, i) => {
    const fallback = `리드 ${i + 1}`;
    labels.set(
      f.key,
      distinct
        ? { label: tails[i] as string, labelFallback: fallback }
        : { label: fallback, labelFallback: null },
    );
  });
  return labels;
}

/** 구역별 리드 프레임(보이는 것만, 온 순서) — 책상 자리가 없어도(걸어 나가는 중
 * 등) 팀이 같은 구역이면 함께 묶는다. */
function leadsByZone(
  frames: readonly CharacterFrame[],
  zoneOf: (key: string) => number | null,
): ReadonlyMap<number, CharacterFrame[]> {
  const byZone = new Map<number, CharacterFrame[]>();
  for (const f of frames) {
    if (!f.lead || !f.visible) continue;
    const zone = zoneOf(f.key);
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
  zoneOf: (key: string) => number | null,
): readonly CharacterFrame[] {
  const overrides = new Map<string, LeadLabel>();
  for (const leads of leadsByZone(frames, zoneOf).values()) {
    if (leads.length < 2) continue;
    for (const [key, label] of labelsFor(leads, branchOf)) {
      overrides.set(key, label);
    }
  }

  if (overrides.size === 0) return frames;

  return frames.map((f) => {
    const override = overrides.get(f.key);
    return override === undefined ? f : { ...f, ...override };
  });
}
