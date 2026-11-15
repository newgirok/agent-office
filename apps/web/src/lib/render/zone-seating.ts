/**
 * 구역 안 자리 배정 — 설계 §3.6 "구역 안". 자리 0(머리)은 그 팀에서 먼저 온
 * 리드만 쓰고, 리드가 없으면 비운다. 머리가 비면 남은 리드 중 먼저 온 사람이
 * 옮긴다(멤버 자리였으면 그 자리가 빈다). 빈 멤버 자리(1~5)는 안 앉은 사람을
 * `order` 순으로 채운다. 그다음 숨은 waiting을 `waitingOrder` 순으로, 앉은
 * 멤버(머리 제외) 중 waiting·failed가 아니고 가장 오래 조용한 사람과
 * 바꾼다 — 같으면 `order`가 큰(늦게 온) 사람을 내보낸다. 그런 사람이 없으면
 * 숨김 그대로. 한 번 앉은 자리는 위 규칙에 걸리지 않으면 유지한다(순수).
 */

import type { Status } from "@agent-office/shared/screen";

const HEAD_SEAT = 0;
const MEMBER_SEATS = [1, 2, 3, 4, 5] as const;

export interface ZoneMember {
  readonly key: string;
  readonly lead: boolean;
  readonly status: Status;
  readonly updatedAt: number;
  readonly order: number;
  readonly waitingOrder: number;
}

function seatIndexOf(
  occupant: readonly (string | null)[],
  key: string,
): number {
  return occupant.indexOf(key);
}

function firstFreeMemberSeat(occupant: readonly (string | null)[]): number {
  return MEMBER_SEATS.find((seat) => occupant[seat] === null) ?? -1;
}

/** 머리 자리가 비면 남은 리드 중 먼저 온 사람을 옮긴다. */
function resolveHead(
  occupant: (string | null)[],
  members: readonly ZoneMember[],
): void {
  if (occupant[HEAD_SEAT] !== null) return;
  const leads = members.filter((member) => member.lead);
  if (leads.length === 0) return;
  const earliestLead = leads.reduce((a, b) => (a.order < b.order ? a : b));
  const previousSeat = seatIndexOf(occupant, earliestLead.key);
  if (previousSeat !== -1) occupant[previousSeat] = null;
  occupant[HEAD_SEAT] = earliestLead.key;
}

/** 빈 멤버 자리를 아직 안 앉은 사람 중 먼저 온(order) 순으로 채운다. */
function fillEmptyMemberSeats(
  occupant: (string | null)[],
  members: readonly ZoneMember[],
  seated: Set<string>,
): void {
  const unseated = members
    .filter((member) => !seated.has(member.key))
    .sort((a, b) => a.order - b.order);
  for (const member of unseated) {
    const freeSeat = firstFreeMemberSeat(occupant);
    if (freeSeat === -1) break;
    occupant[freeSeat] = member.key;
    seated.add(member.key);
  }
}

/** 멤버 자리(머리 제외) 중 waiting·failed가 아니고 가장 오래 조용한 사람의
 * 자리를 찾는다 — 같으면 order가 큰(늦게 온) 사람. 없으면 -1. */
function findEvictionSeat(
  occupant: readonly (string | null)[],
  byKey: ReadonlyMap<string, ZoneMember>,
): number {
  let bestSeat = -1;
  let best: ZoneMember | undefined;
  for (const seat of MEMBER_SEATS) {
    const key = occupant[seat];
    if (key === null || key === undefined) continue;
    const member = byKey.get(key);
    if (member === undefined) continue;
    if (member.status === "waiting" || member.status === "failed") continue;
    if (
      best === undefined ||
      member.updatedAt < best.updatedAt ||
      (member.updatedAt === best.updatedAt && member.order > best.order)
    ) {
      best = member;
      bestSeat = seat;
    }
  }
  return bestSeat;
}

/** 숨은 waiting을, 먼저 기다린(waitingOrder) 순으로 자리를 바꿔 들인다. */
function swapInHiddenWaiting(
  occupant: (string | null)[],
  members: readonly ZoneMember[],
  byKey: ReadonlyMap<string, ZoneMember>,
  seated: Set<string>,
): void {
  const hiddenWaiting = members
    .filter((member) => !seated.has(member.key) && member.status === "waiting")
    .sort((a, b) => a.waitingOrder - b.waitingOrder);
  for (const member of hiddenWaiting) {
    const evictSeat = findEvictionSeat(occupant, byKey);
    if (evictSeat === -1) continue;
    const evicted = occupant[evictSeat];
    if (evicted !== null && evicted !== undefined) seated.delete(evicted);
    occupant[evictSeat] = member.key;
    seated.add(member.key);
  }
}

export function seatZone(
  members: readonly ZoneMember[],
  prev: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> {
  const byKey = new Map(members.map((member) => [member.key, member]));
  const occupant: (string | null)[] = [null, null, null, null, null, null];

  for (const [key, seat] of prev) {
    const member = byKey.get(key);
    if (member === undefined) continue;
    if (seat === HEAD_SEAT && !member.lead) continue;
    occupant[seat] = key;
  }

  resolveHead(occupant, members);

  const seated = new Set<string>(
    occupant.filter((key): key is string => key !== null),
  );
  fillEmptyMemberSeats(occupant, members, seated);
  swapInHiddenWaiting(occupant, members, byKey, seated);

  const result = new Map<string, number>();
  occupant.forEach((key, seat) => {
    if (key !== null) result.set(key, seat);
  });
  return result;
}
