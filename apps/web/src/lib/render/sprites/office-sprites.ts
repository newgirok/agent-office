/**
 * 사무실 그림 모음 — 설계 §3.2·§4. 그림 데이터는 `office/` 아래 종류별 파일에
 * 있고, 여기서 한 이름표(`OFFICE_SPRITES`)로 모은다. 배치는 `../office-layout.ts`.
 */

import type { SpriteDef } from "./sprite.ts";
import { DESK_SPRITES } from "./office/desks.ts";
import { FLOOR_WALL_SPRITES } from "./office/floor-wall.ts";
import { LOUNGE_SPRITES } from "./office/lounge.ts";
import { MEETING_SPRITES } from "./office/meeting.ts";
import { MISC_SPRITES } from "./office/misc.ts";
import { SHELF_SPRITES } from "./office/shelves.ts";
import { TEAM_SIGN_SPRITES } from "./office/team-signs.ts";

export type { MonitorScreen } from "./office/monitor-screens.ts";
export { MONITOR_SCREENS } from "./office/monitor-screens.ts";

export const OFFICE_SPRITES: Readonly<Record<string, SpriteDef>> = {
  ...FLOOR_WALL_SPRITES,
  ...DESK_SPRITES,
  ...SHELF_SPRITES,
  ...MEETING_SPRITES,
  ...LOUNGE_SPRITES,
  ...MISC_SPRITES,
  ...TEAM_SIGN_SPRITES,
};
