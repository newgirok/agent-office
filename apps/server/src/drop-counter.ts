/**
 * 버려지는 이벤트 수 — 설계 §3.4.
 *
 * `/events`가 요청을 버린 이유별 횟수만 메모리에 센다. 요청 본문·헤더 값·토큰은
 * 담지 않는다(S4) — 타입이 이유 문자열만 받게 해서 보장한다.
 */

export type DropReason =
  | "origin"
  | "host"
  | "content-type"
  | "token"
  | "body-limit"
  | "json"
  | "schema";

export interface DropCounter {
  count(reason: DropReason): void;
  /** 지금까지 센 것을 돌려주고 0으로 비운다. */
  take(): Partial<Record<DropReason, number>>;
}

export function createDropCounter(): DropCounter {
  let counts: Partial<Record<DropReason, number>> = {};
  return {
    count(reason) {
      counts[reason] = (counts[reason] ?? 0) + 1;
    },
    take() {
      const taken = counts;
      counts = {};
      return taken;
    },
  };
}

/** 비었으면 `null`, 아니면 처음 센 순서로 0이 아닌 것만 한 줄로. */
export function formatDropLine(
  counts: Partial<Record<DropReason, number>>,
): string | null {
  const parts = (Object.keys(counts) as DropReason[])
    .filter((reason) => (counts[reason] ?? 0) > 0)
    .map((reason) => `${reason} ${counts[reason]}`);
  if (parts.length === 0) {
    return null;
  }
  return `버린 이벤트(지난 1분): ${parts.join(", ")}`;
}
