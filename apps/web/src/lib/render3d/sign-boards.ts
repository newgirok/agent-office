/**
 * 구역 명판 넷(+ `+N` 카드) + 북쪽 벽 `+N팀` 판 — 9단계 설계 §2. 명판은 구역 앞 칸막이
 * (`FRONT_PARTITIONS`) 앞면, 윗단 띠 바로 아래에 붙은 90년대 각인 플라스틱 판(검정 몸 + 앞면
 * 글 텍스처, 그리기는 `sign-face.ts`)이고 밑에 팀 색 띠가 있다. `+N`·`!+N` 카드는 명판
 * 왼쪽 끝 앞에 꽂힌다(자리 이름표·앞 구역 가구를 피하는 자리 — 아래 `TAB_*`). 판 하나는
 * `sign-plate.ts`. 3D 판의 글이라
 * 깊이로 가려지고 DOM 오버레이(말풍선·아이콘)에 덮이지 않는다. 텍스처는 면 값이 바뀔 때만
 * 다시 그린다(매 프레임 캔버스 작업 0). 빈 구역 명판·숨은 멤버 0의 카드·숨은 팀 0의 `+N팀`
 * 판은 판째 숨긴다 — 보임이 바뀌면 `update`가 true를 돌려 부르는 쪽이 정적 그림자를 한 번
 * 다시 굽는다.
 */

import {
  type BufferGeometry,
  Group,
  type Material,
  Mesh,
  type Object3D,
} from "three";
import {
  SIGN_SIZE,
  TEAM_OVERFLOW,
  TEAM_OVERFLOW_SIZE,
  TILE,
} from "../render/office-layout.ts";
import type { OfficeBoard } from "../render/team-seating.ts";
import { TEAM_COLORS } from "../render/team-colors.ts";
import { worldOf } from "../render/view-fit.ts";
import { TEAM_PLAQUE_HEIGHT } from "../render/world-heights.ts";
import { WALL_FACE } from "./office-props.ts";
import { FRONT_PARTITIONS } from "./partition-layout.ts";
import {
  type CountFace,
  drawNameplate,
  drawTab,
  drawTeamPlaque,
  type NameFace,
  PLATE_COLORS,
  sameCountFace,
  sameNameFace,
  SIGN_TEXTURE_WIDTH,
} from "./sign-face.ts";
import {
  makeBoard,
  paint,
  PLATE_DEPTH,
  plastic,
  show,
  type SignPlateOptions,
} from "./sign-plate.ts";
import { slab } from "./signs.ts";

export { domSignCanvas, type MakeSignCanvas } from "./sign-plate.ts";

export interface SignBoards {
  readonly group: Group;
  /** 보드대로 판을 보이고 숨기고 바뀐 면만 다시 그린다. 어느 판이든 보임이 바뀌면 true. */
  update(board: OfficeBoard): boolean;
  /** 모든 면의 지난 값을 비운다 — 다음 `update`가 보이는 면을 다시 그린다(WebGL
   * 컨텍스트 복구 뒤 텍스처를 다시 올리려고). 보임은 건드리지 않는다. */
  invalidate(): void;
  dispose(): void;
}

function isMesh(
  object: Object3D,
): object is Mesh<BufferGeometry, Material | Material[]> {
  return object instanceof Mesh;
}

/** 칸막이 패널 앞면 — 칸막이 가운데에서 +z로 패널 깊이 0.1의 반(`retro-props.ts`). */
const PANEL_FACE = 0.05;
/** 명판 — 폭 84px·세로 12.5px(`SIGN_SIZE`), 위끝 0.94(칸막이 윗단 띠 0.98 바로 아래). */
const PLATE_WIDTH = SIGN_SIZE.width / TILE;
const PLATE_TALL = SIGN_SIZE.height / TILE;
const PLATE_Y = 0.94 - PLATE_TALL / 2;
/** 팀 색 띠 — 명판 밑에 붙는다. */
const STRIP_TALL = 0.06;
/**
 * 카드 — 명판 왼쪽 끝 앞에 꽂은 작은 판(명판 왼쪽 끝·세로 가운데). 카드는 멤버 다섯 자리가
 * 다 찼을 때만 보여 그 구역 자리 이름표(DOM, 3D 위에 그린다)가 늘 함께 있다 — 칸막이 윗단
 * 위(오른쪽 위)는 가까운 열 아래 자리 이름표에 반 넘게 덮이고, 명판 오른쪽 끝은 뒤 구역
 * (Z0·Z1)에서 앞 구역 먼 열 위 자리 CRT에 가린다. 왼쪽 끝은 둘 다 거의 비어 있다
 * (`sign-boards-place.test.ts`). 명판 글은 그동안 이 폭(+ 틈)을 비운다.
 */
const TAB_WIDTH = 18 / TILE;
const TAB_TALL = 0.56;
const TAB_X = TAB_WIDTH / 2 - PLATE_WIDTH / 2;
const TAB_Z = PLATE_DEPTH + 0.005;
const TAB_RESERVE = (TAB_WIDTH + 0.1) / PLATE_WIDTH;
/**
 * 카드 글 텍스처 폭 — 명판과 같은 px/월드 밀도(`SIGN_TEXTURE_WIDTH` / 명판 월드 폭)를 카드
 * 월드 폭에 맞춘다(9단계 최종 리뷰 Ruling 4). 카드는 1920 CSS 폭에서 화면 상 약 39px인데
 * 그리는 픽셀 예산(`pixel-budget.ts`)이 그 창 크기에서 기기 픽셀 비율을 약 1.07로 묶어
 * 기기 px로도 약 42px뿐이라, 219px면 과샘플 ~5배로 또렷하면서 명판 1024(과샘플 20배 넘음)
 * 보다 훨씬 작다.
 */
const TAB_TEXTURE_WIDTH = Math.round(
  (SIGN_TEXTURE_WIDTH * TAB_WIDTH) / PLATE_WIDTH,
);

export function createSignBoards(options: SignPlateOptions): SignBoards {
  const group = new Group();
  const black = plastic(PLATE_COLORS.black.base);
  const tabBody = plastic("#d9d4c6");
  const zones = FRONT_PARTITIONS.map(({ at }, z) => {
    const sign = new Group();
    sign.name = `zone-sign-${z}`;
    const p = worldOf(at);
    sign.position.set(p.x, 0, p.z + PANEL_FACE);
    group.add(sign);
    const strip = slab(
      [PLATE_WIDTH, STRIP_TALL, PLATE_DEPTH],
      plastic(TEAM_COLORS[z]?.accent ?? PLATE_COLORS.black.base),
      [0, PLATE_Y - PLATE_TALL / 2 - STRIP_TALL / 2, PLATE_DEPTH / 2],
    );
    strip.name = "nameplate-strip";
    strip.castShadow = false;
    sign.add(strip);
    const name = makeBoard<NameFace>(
      sign,
      {
        name: "nameplate",
        width: PLATE_WIDTH,
        tall: PLATE_TALL,
        x: 0,
        y: PLATE_Y,
      },
      black,
      PLATE_COLORS.black.base,
      options,
    );
    const tabGroup = new Group();
    tabGroup.name = `zone-tab-${z}`;
    tabGroup.position.z = TAB_Z;
    sign.add(tabGroup);
    const tab = makeBoard<CountFace>(
      tabGroup,
      {
        name: "tab",
        width: TAB_WIDTH,
        tall: TAB_TALL,
        x: TAB_X,
        y: PLATE_Y,
        textureWidth: TAB_TEXTURE_WIDTH,
      },
      tabBody,
      PLATE_COLORS.white.base,
      options,
    );
    return { name, tab };
  });

  // `+N팀` 판 — 북쪽 벽, 문 조각 바로 왼쪽 조각. 같은 검정 각인 판.
  const plaqueGroup = new Group();
  plaqueGroup.name = "team-plaque";
  const at = worldOf({
    x: TEAM_OVERFLOW.x + TEAM_OVERFLOW_SIZE.width / 2,
    y: 0,
  });
  plaqueGroup.position.set(at.x, TEAM_PLAQUE_HEIGHT, WALL_FACE);
  group.add(plaqueGroup);
  const plaque = makeBoard<CountFace>(
    plaqueGroup,
    {
      name: "plaque",
      width: TEAM_OVERFLOW_SIZE.width / TILE,
      tall: TEAM_OVERFLOW_SIZE.height / TILE,
      x: 0,
      y: 0,
    },
    black,
    PLATE_COLORS.black.base,
    options,
  );
  const boards = [...zones.flatMap((z) => [z.name, z.tab]), plaque];

  return {
    group,
    update(board) {
      let changed = false;
      zones.forEach(({ name, tab }, z) => {
        const sign = board.zones[z] ?? null;
        if (show(name, sign !== null)) changed = true;
        if (sign === null) return;
        const hidden = sign.hidden > 0;
        const reserve = hidden ? TAB_RESERVE : 0;
        paint(name, { name: sign.name, reserve }, sameNameFace, drawNameplate);
        if (show(tab, hidden)) changed = true;
        if (!hidden) return;
        const face = { count: sign.hidden, waiting: sign.hiddenWaiting };
        paint(tab, face, sameCountFace, drawTab);
      });
      const teams = board.hiddenTeams > 0;
      if (show(plaque, teams)) changed = true;
      if (teams) {
        const face = {
          count: board.hiddenTeams,
          waiting: board.hiddenTeamsWaiting,
        };
        paint(plaque, face, sameCountFace, drawTeamPlaque);
      }
      return changed;
    },
    invalidate() {
      for (const b of boards) b.face = null;
    },
    dispose() {
      const materials = new Set<Material>();
      group.traverse((object) => {
        if (!isMesh(object)) return;
        object.geometry.dispose();
        const list = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of list) materials.add(material);
      });
      for (const material of materials) material.dispose();
      for (const b of boards) b.texture?.dispose();
      group.clear();
    },
  };
}
