/**
 * 캐릭터 누르기 — `office-scene.ts`의 click 리스너를 여기로 뗀다(250줄 관행).
 * 누른 `event.target`에서 `[data-agent-key]`(이름표 버튼·역할 아이콘)를 먼저 찾고,
 * 없으면 몸 판정(`pickCharacter`)을 화면 좌표(`offsetX`·`offsetY`)로 한다.
 * 기록 창(`[data-history-panel]`)도 `host` 안에 그려지므로, 창 안에서 난 누르기는 장면
 * 판정으로 보내지 않는다(창이 닫히거나 엉뚱한 캐릭터가 골라지지 않게 — 최종 리뷰 I-1).
 */

import { pickCharacter } from "../../lib/render/character-pick.ts";
import type { CharacterFrame } from "../../lib/render/director.ts";
import { headPoint } from "../../lib/render/overlay-points.ts";
import { zoneOfDesk } from "../../lib/render/team-colors.ts";
import type { ViewFit } from "../../lib/render/view-fit.ts";
import type { CharacterPick } from "./office-scene.ts";

export interface PickOptions {
  /** 캔버스를 붙인 곳 — 여기서 click을 듣는다(이름표·역할 아이콘은 이 안에 있다). */
  readonly host: HTMLElement;
  /** 판정에 쓸 지금 프레임 — 매 틱 바뀌니 호출마다 다시 읽는다. */
  readonly getFrames: () => readonly CharacterFrame[];
  /** 판정에 쓸 지금 화면 맞춤 — 창 크기가 바뀌면 같이 바뀐다. */
  readonly getFit: () => ViewFit;
  readonly onSelect?: ((pick: CharacterPick | null) => void) | undefined;
}

/** 누른 캐릭터를 찾는다 — 못 찾으면 `null`. */
function pickFrom(
  event: MouseEvent,
  frames: readonly CharacterFrame[],
  fit: ViewFit,
): CharacterPick | null {
  const target = event.target;
  const tag =
    target instanceof Element ? target.closest("[data-agent-key]") : null;
  const key =
    tag !== null
      ? tag.getAttribute("data-agent-key")
      : pickCharacter(frames, fit, event.offsetX, event.offsetY);
  const f = key === null ? undefined : frames.find((fr) => fr.key === key);
  if (f === undefined) return null;
  return { key: f.key, at: headPoint(f, fit), zone: zoneOfDesk(f.deskId) };
}

function inHistoryPanel(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest("[data-history-panel]") !== null
  );
}

/** `host`에 click 리스너를 붙이고, 떼는 함수를 돌려준다. */
export function attachPick(options: PickOptions): () => void {
  const { host, getFrames, getFit, onSelect } = options;
  // 창 안에서 눌러 끌다(글 고르기) 밖에서 놓으면 click은 공통 조상(host)에서 나 대상만으로는
  // 못 거른다 — 누르기 시작한 곳을 적어 둔다.
  let pressedInPanel = false;

  function handlePointerDown(event: PointerEvent): void {
    pressedInPanel = inHistoryPanel(event.target);
  }

  function handleClick(event: MouseEvent): void {
    // 키보드로 낸 click(detail 0 — 이름표 Enter·Space)은 포인터 누르기와 상관없다.
    const fromPanel =
      inHistoryPanel(event.target) || (pressedInPanel && event.detail > 0);
    pressedInPanel = false;
    if (fromPanel || onSelect === undefined) return;
    onSelect(pickFrom(event, getFrames(), getFit()));
  }

  host.addEventListener("pointerdown", handlePointerDown);
  host.addEventListener("click", handleClick);
  return () => {
    host.removeEventListener("pointerdown", handlePointerDown);
    host.removeEventListener("click", handleClick);
  };
}
