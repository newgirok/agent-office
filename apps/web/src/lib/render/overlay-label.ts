/**
 * 이름표·역할 아이콘 쓰기 — `overlay.ts`에서 나눔(250줄 제한). 겹침 배치와
 * 무관해(`overlay-bubble.ts`와 달리 겹침을 안 본다) 캐릭터 한 명분을 바로
 * 쓴다. 선택 테두리(설계 §3.3)는 `labelClassOf`가 끝에 더해 `write()`의 바뀐
 * 값 비교 하나로 간다 — `classList`를 따로 건드리는 두 번째 쓰기 경로를 안 둔다.
 */

import type { Status } from "@agent-office/shared/screen";
import type { CharacterFrame } from "./director.ts";
import { writeRoleIcon, type IconStamp } from "./overlay-icon.ts";
import { labelBoxHeight, type LabelFitter } from "./overlay-label-fit.ts";
import type { Entry } from "./overlay-tag.ts";
import { write } from "./overlay-tag.ts";
import { zoneOfDesk } from "./team-colors.ts";
import type { ScreenPoint, ViewFit } from "./view-fit.ts";
import styles from "./overlay.module.css";

/** 발 점에서 이름표 위끝까지 논리 px(× `logicalScale`). */
const LABEL_GAP = 1;
/** 이름표 최대 폭(논리 px, 설계 §4) — `logicalScale`을 곱해서 쓴다. 이름표는 늘
 * 왼쪽 정렬이라 가장자리 고리가 필요 없다. 28 → 40(설계 §4, "보안 담당"이 줄임
 * 없이 들어가게). */
export const LABEL_MAX_LOGICAL = 40;
/** 브랜치 꼬리 리드 이름표만 쓰는 넓은 칸(`f.labelFallback !== null`일 때,
 * 설계 §5 "리드 브랜치 꼬리") — 같은 구역에 리드가 둘 이상일 때만 생겨 이웃과
 * 겹칠 일이 적다. */
export const LEAD_BRANCH_LABEL_MAX_LOGICAL = 44;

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

/** 기록 창이 연 이름표만 받는 선택 표시 — `labelClassOf`가 끝에 더한다. */
const SELECTED_CLASS = cls("selected");

function classOf(base: readonly string[], status: Status): string {
  const extra = STATUS_CLASS[status];
  return (extra === undefined ? base : [...base, extra]).join(" ");
}

/** 이름표 왼쪽 띠 — 책상의 구역 색(`cls("team0")`~`cls("team3")`), 책상이 없으면 그대로(기본 진갈). */
function labelClassOf(
  status: Status,
  deskId: number | null,
  selected: boolean,
): string {
  const zone = zoneOfDesk(deskId);
  const base = classOf(LABEL_CLASSES, status);
  const withZone = zone === null ? base : `${base} ${cls(`team${zone}`)}`;
  return selected ? `${withZone} ${SELECTED_CLASS}` : withZone;
}

/** 캐시된 className에서 선택 표시만 토글 — `overlay.ts`의 `setSelected`가 다음
 * 틱을 안 기다리고 바로 `write()`를 한 번 더 불러 반영할 때 쓴다(상태·구역은
 * 그대로, 선택만 바뀐다). */
export function withSelectedClass(
  className: string,
  selected: boolean,
): string {
  const tokens = className
    .split(" ")
    .filter((token) => token !== "" && token !== SELECTED_CLASS);
  if (selected) tokens.push(SELECTED_CLASS);
  return tokens.join(" ");
}

/** 말풍선이 피할 이름표 상자(CSS px) — `overlay.ts`가 틱마다 같은 객체를 다시 채워 쓴다
 * (새 객체 없음). `bubble-layout.ts`의 `LabelObstacle`과 같은 모양. */
export interface LabelBox {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function labelBoxWidthPx(f: CharacterFrame, fit: ViewFit): number {
  const maxLogical =
    f.labelFallback !== null
      ? LEAD_BRANCH_LABEL_MAX_LOGICAL
      : LABEL_MAX_LOGICAL;
  return Math.round(maxLogical * fit.logicalScale);
}

/** 같은 구역 묶음에 드는 이름표인가 — 리드 브랜치 꼬리만(설계 §3.1). 역할 표 밖 서브
 * 이름(§3.2)의 labelFallback은 구역 통일과 무관하다. `f.zone`은 책상이 없어도(걸어 나가는
 * 중 등) 팀이 같으면 같은 구역이다(director.ts의 zoneOf). */
function zoneLeadOf(f: CharacterFrame): number | null {
  return f.lead && f.labelFallback !== null ? f.zone : null;
}

/** 구역 첫 단계(설계 §3.1) — 이름표를 쓰기 전에 구역마다 "리드 하나라도 대체 글로
 * 떨어졌나"를 `out`(구역 수 길이, 재사용)에 적는다. 맞춤은 키별 캐시라 아래 `writeLabel`이
 * 같은 값으로 다시 불러도 재측정이 없다 — 그래서 강제된 이름표도 틱마다 한 번만(값이
 * 바뀔 때만) 쓴다(최종 리뷰 I-B1). */
export function markZoneFallbacks(
  frames: readonly CharacterFrame[],
  fit: ViewFit,
  labelFitter: LabelFitter,
  out: boolean[],
): void {
  out.fill(false);
  for (const f of frames) {
    const zone = zoneLeadOf(f);
    if (zone === null || !Number.isFinite(f.x) || !Number.isFinite(f.y)) {
      continue;
    }
    const result = labelFitter.fit(
      f.key,
      f.label,
      labelBoxWidthPx(f, fit),
      f.status,
      f.labelFallback,
    );
    if (result.fellBack) out[zone] = true;
  }
}

/** 이름표(작은 창이면 글자 숨김)와 그 왼쪽 역할 아이콘(작은 창에서도 보임, 눌러도 같은 key).
 * 같은 구역 리드가 떨어졌으면(`zoneFellBack`, `markZoneFallbacks`) 미리 잰 대체 글로 쓴다.
 * 이름표가 보이면 `box`를 그 상자로 채우고 true(말풍선이 피할 장애물, Ruling 7). */
export function writeLabel(
  f: CharacterFrame,
  entry: Entry,
  foot: ScreenPoint,
  fit: ViewFit,
  zIndex: string,
  selectedKey: string | null,
  labelFitter: LabelFitter,
  stamp: IconStamp,
  zoneFellBack: readonly boolean[],
  box: LabelBox,
): boolean {
  const scale = fit.logicalScale;
  const at: ScreenPoint = {
    x: Math.round(foot.x - 2 * scale),
    y: Math.round(foot.y + LABEL_GAP * scale),
  };
  const boxWidthPx = labelBoxWidthPx(f, fit);
  const fitResult = labelFitter.fit(
    f.key,
    f.label,
    boxWidthPx,
    f.status,
    f.labelFallback,
  );
  const zone = zoneLeadOf(f);
  // 구역이 떨어졌으면 미리 잰 대체 글(같은 칸) — 아니면 null이라 맞춘 글 그대로.
  const forcedText =
    zone !== null && zoneFellBack[zone] === true
      ? fitResult.fallbackText
      : null;
  const hidden = !f.visible || f.label === "" || fit.small;
  write(entry.label, {
    text: forcedText ?? fitResult.text,
    transform: `translate(${at.x}px, ${at.y}px)`,
    className: labelClassOf(f.status, f.deskId, f.key === selectedKey),
    hidden,
    zIndex,
    maxWidth: boxWidthPx,
    ariaLabel: `${f.label} · ${f.folder}`,
  });
  writeRoleIcon(f, entry.role, at, zIndex, stamp, !fit.small);
  if (hidden) return false;
  box.key = f.key;
  box.x = at.x;
  box.y = at.y;
  box.width =
    forcedText !== null && fitResult.fallbackWidth !== null
      ? fitResult.fallbackWidth
      : fitResult.width;
  box.height = labelBoxHeight(f.status);
  return true;
}
