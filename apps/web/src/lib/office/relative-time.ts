/**
 * 기록 줄의 상대 시간 — 1분 미만 "방금", 1시간 미만 "N분 전", 그 위는 "N시간 전".
 * 미래 시각(`at > now`, 시계 오차 등)도 "방금"으로 본다.
 */

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;

export function relativeTime(at: number, now: number): string {
  const diff = now - at;
  if (diff < MINUTE_MS) return "방금";
  const minutes = Math.floor(diff / MINUTE_MS);
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(diff / HOUR_MS);
  return `${hours}시간 전`;
}
