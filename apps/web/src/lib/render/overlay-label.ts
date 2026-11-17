/**
 * 이름표·역할 아이콘 쓰기 — `overlay.ts`에서 나눔(250줄 제한). 겹침 배치와
 * 무관해(`overlay-bubble.ts`와 달리 겹침을 안 본다) 캐릭터 한 명분을 바로
 * 쓴다. 선택 테두리(설계 §3.3)는 `labelClassOf`가 끝에 더해 `write()`의 바뀐
 * 값 비교 하나로 간다 — `classList`를 따로 건드리는 두 번째 쓰기 경로를 안 둔다.
 */

import type { Status } from "@agent-office/shared/screen";
import type { CharacterFrame } from "./director.ts";
import { writeRoleIcon, type IconStamp } from "./overlay-icon.ts";
import type { LabelFitResult, LabelFitter } from "./overlay-label-fit.ts";
import type { Entry } from "./overlay-tag.ts";
import { write } from "./overlay-tag.ts";
import { zoneOfDesk } from "./team-colors.ts";
import type { ScreenPoint, ViewFit } from "./view-fit.ts";
import styles from "./overlay.module.css";

/** 발 점에서 이름표 위끝까지 논리 px(× `logicalScale`). */
const LABEL_GAP = 1;
/** 이름표 최대 폭(논리 px, 설계 §3.2) — `logicalScale`을 곱해서 쓴다. 이름표는 늘
 * 왼쪽 정렬이라 가장자리 고리가 필요 없다. */
export const LABEL_MAX_LOGICAL = 28;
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

/** 이름표(작은 창이면 글자 숨김)와 그 왼쪽 역할 아이콘(작은 창에서도 보임, 눌러도 같은 key).
 * 결과의 `fellBack`·`fallbackText`는 구역별 두 번째 단계(`overlay.ts`)가 같은 구역
 * 리드 이름표를 통일할 때 재측정 없이 읽는다(설계 §3.1). */
export function writeLabel(
  f: CharacterFrame,
  entry: Entry,
  foot: ScreenPoint,
  fit: ViewFit,
  zIndex: string,
  selectedKey: string | null,
  labelFitter: LabelFitter,
  stamp: IconStamp,
): LabelFitResult {
  const scale = fit.logicalScale;
  const at: ScreenPoint = {
    x: Math.round(foot.x - 2 * scale),
    y: Math.round(foot.y + LABEL_GAP * scale),
  };
  const maxLogical =
    f.labelFallback !== null
      ? LEAD_BRANCH_LABEL_MAX_LOGICAL
      : LABEL_MAX_LOGICAL;
  const boxWidthPx = Math.round(maxLogical * scale);
  const fitResult = labelFitter.fit(
    f.key,
    f.label,
    boxWidthPx,
    f.status,
    f.labelFallback,
  );
  write(entry.label, {
    text: fitResult.text,
    transform: `translate(${at.x}px, ${at.y}px)`,
    className: labelClassOf(f.status, f.deskId, f.key === selectedKey),
    hidden: !f.visible || f.label === "" || fit.small,
    zIndex,
    maxWidth: boxWidthPx,
    ariaLabel: `${f.label} · ${f.folder}`,
  });
  writeRoleIcon(f, entry.role, at, zIndex, stamp);
  return fitResult;
}

/** 구역에 떨어진(fellBack) 리드가 하나라도 있으면, 그 구역 나머지 리드 이름표도
 * 같은 칸에 미리 잰 `fallbackText`로 강제한다(설계 §3.1) — 재측정 없이 `write()`를
 * 한 번 더 부르는 것만(`overlay.ts`의 `setSelected`와 같은 방식, 이미 같은 글이면
 * 건드리지 않음). */
export function forceLabelFallback(entry: Entry, fallbackText: string): void {
  const label = entry.label;
  if (label.text === fallbackText) return;
  write(label, {
    text: fallbackText,
    transform: label.transform,
    className: label.className,
    hidden: label.hidden ?? true,
    zIndex: label.zIndex,
    maxWidth: label.maxWidth,
    ariaLabel: label.ariaLabel,
  });
}
