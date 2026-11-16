/**
 * 3D 에셋 목록 — 출처는 `docs/operations/asset-provenance.md`(Kenney Furniture Kit 2.0·
 * Mini Characters 2.0, CC0). three를 import하지 않는다. 모든 URL은 Vite `?url` import라
 * 빌드에서 같은 출처 파일(`/assets/…`)로 나간다(`vite.config.ts`가 data: URL로 넣지 않게 함).
 * 앱 CSP(`default-src 'self'`) 안에서 읽혀야 하므로 박힌 이미지·외부 URI는 없다
 * (`asset-files.test.ts`가 검사).
 */

import bookcaseClosedWideUrl from "../../assets/office-3d/furniture/bookcase-closed-wide.glb?url";
import bookcaseOpenUrl from "../../assets/office-3d/furniture/bookcase-open.glb?url";
import booksUrl from "../../assets/office-3d/furniture/books.glb?url";
import cardboardBoxClosedUrl from "../../assets/office-3d/furniture/cardboard-box-closed.glb?url";
import cardboardBoxOpenUrl from "../../assets/office-3d/furniture/cardboard-box-open.glb?url";
import chairCushionUrl from "../../assets/office-3d/furniture/chair-cushion.glb?url";
import chairDeskUrl from "../../assets/office-3d/furniture/chair-desk.glb?url";
import coatRackStandingUrl from "../../assets/office-3d/furniture/coat-rack-standing.glb?url";
import computerKeyboardUrl from "../../assets/office-3d/furniture/computer-keyboard.glb?url";
import computerScreenUrl from "../../assets/office-3d/furniture/computer-screen.glb?url";
import deskUrl from "../../assets/office-3d/furniture/desk.glb?url";
import kitchenBarUrl from "../../assets/office-3d/furniture/kitchen-bar.glb?url";
import kitchenCabinetUrl from "../../assets/office-3d/furniture/kitchen-cabinet.glb?url";
import kitchenCoffeeMachineUrl from "../../assets/office-3d/furniture/kitchen-coffee-machine.glb?url";
import lampRoundFloorUrl from "../../assets/office-3d/furniture/lamp-round-floor.glb?url";
import lampSquareTableUrl from "../../assets/office-3d/furniture/lamp-square-table.glb?url";
import laptopUrl from "../../assets/office-3d/furniture/laptop.glb?url";
import loungeChairUrl from "../../assets/office-3d/furniture/lounge-chair.glb?url";
import loungeSofaUrl from "../../assets/office-3d/furniture/lounge-sofa.glb?url";
import plantSmall1Url from "../../assets/office-3d/furniture/plant-small-1.glb?url";
import plantSmall2Url from "../../assets/office-3d/furniture/plant-small-2.glb?url";
import pottedPlantUrl from "../../assets/office-3d/furniture/potted-plant.glb?url";
import rugRectangleUrl from "../../assets/office-3d/furniture/rug-rectangle.glb?url";
import rugRoundUrl from "../../assets/office-3d/furniture/rug-round.glb?url";
import sideTableUrl from "../../assets/office-3d/furniture/side-table.glb?url";
import tableCoffeeUrl from "../../assets/office-3d/furniture/table-coffee.glb?url";
import tableUrl from "../../assets/office-3d/furniture/table.glb?url";
import trashcanUrl from "../../assets/office-3d/furniture/trashcan.glb?url";
import wallDoorwayUrl from "../../assets/office-3d/furniture/wall-doorway.glb?url";
import wallWindowUrl from "../../assets/office-3d/furniture/wall-window.glb?url";
import wallUrl from "../../assets/office-3d/furniture/wall.glb?url";
import femaleAUrl from "../../assets/office-3d/characters/character-female-a.glb?url";
import femaleBUrl from "../../assets/office-3d/characters/character-female-b.glb?url";
import femaleCUrl from "../../assets/office-3d/characters/character-female-c.glb?url";
import femaleDUrl from "../../assets/office-3d/characters/character-female-d.glb?url";
import femaleEUrl from "../../assets/office-3d/characters/character-female-e.glb?url";
import femaleFUrl from "../../assets/office-3d/characters/character-female-f.glb?url";
import maleAUrl from "../../assets/office-3d/characters/character-male-a.glb?url";
import maleBUrl from "../../assets/office-3d/characters/character-male-b.glb?url";
import maleCUrl from "../../assets/office-3d/characters/character-male-c.glb?url";
import maleDUrl from "../../assets/office-3d/characters/character-male-d.glb?url";
import maleEUrl from "../../assets/office-3d/characters/character-male-e.glb?url";
import maleFUrl from "../../assets/office-3d/characters/character-male-f.glb?url";
import maleGUrl from "../../assets/office-3d/characters/character-male-g.glb?url";
import colormapUrl from "../../assets/office-3d/characters/colormap.png?url";

/** 외형 하나 — `model`은 캐릭터 GLB URL, `recolor`는 재질 이름 → hex(없으면 `{}`). */
export interface CharacterLookSpec {
  readonly model: string;
  readonly recolor: Readonly<Record<string, string>>;
}

/**
 * 가구 — 시제품(`spike-main.js.txt`의 `place(...)`)이 쓴 모델 + 카운터에 가장 가까운
 * `kitchen-bar`. 파쇄기·우편함·화이트보드·시계·게시판은 키트에 가까운 모델이 없다(코드 도형).
 */
export type FurnitureModel =
  | "bookcase-closed-wide"
  | "bookcase-open"
  | "books"
  | "cardboard-box-closed"
  | "cardboard-box-open"
  | "chair-cushion"
  | "chair-desk"
  | "coat-rack-standing"
  | "computer-keyboard"
  | "computer-screen"
  | "desk"
  | "kitchen-bar"
  | "kitchen-cabinet"
  | "kitchen-coffee-machine"
  | "lamp-round-floor"
  | "lamp-square-table"
  | "laptop"
  | "lounge-chair"
  | "lounge-sofa"
  | "plant-small-1"
  | "plant-small-2"
  | "potted-plant"
  | "rug-rectangle"
  | "rug-round"
  | "side-table"
  | "table-coffee"
  | "table"
  | "trashcan"
  | "wall-doorway"
  | "wall-window"
  | "wall";

export const FURNITURE_URLS: Readonly<Record<FurnitureModel, string>> = {
  "bookcase-closed-wide": bookcaseClosedWideUrl,
  "bookcase-open": bookcaseOpenUrl,
  books: booksUrl,
  "cardboard-box-closed": cardboardBoxClosedUrl,
  "cardboard-box-open": cardboardBoxOpenUrl,
  "chair-cushion": chairCushionUrl,
  "chair-desk": chairDeskUrl,
  "coat-rack-standing": coatRackStandingUrl,
  "computer-keyboard": computerKeyboardUrl,
  "computer-screen": computerScreenUrl,
  desk: deskUrl,
  "kitchen-bar": kitchenBarUrl,
  "kitchen-cabinet": kitchenCabinetUrl,
  "kitchen-coffee-machine": kitchenCoffeeMachineUrl,
  "lamp-round-floor": lampRoundFloorUrl,
  "lamp-square-table": lampSquareTableUrl,
  laptop: laptopUrl,
  "lounge-chair": loungeChairUrl,
  "lounge-sofa": loungeSofaUrl,
  "plant-small-1": plantSmall1Url,
  "plant-small-2": plantSmall2Url,
  "potted-plant": pottedPlantUrl,
  "rug-rectangle": rugRectangleUrl,
  "rug-round": rugRoundUrl,
  "side-table": sideTableUrl,
  "table-coffee": tableCoffeeUrl,
  table: tableUrl,
  trashcan: trashcanUrl,
  "wall-doorway": wallDoorwayUrl,
  "wall-window": wallWindowUrl,
  wall: wallUrl,
};

export const CHARACTER_LOOKS: readonly CharacterLookSpec[] = [
  { model: femaleAUrl, recolor: {} },
  { model: femaleBUrl, recolor: {} },
  { model: femaleCUrl, recolor: {} },
  { model: femaleDUrl, recolor: {} },
  { model: femaleEUrl, recolor: {} },
  { model: femaleFUrl, recolor: {} },
  { model: maleAUrl, recolor: {} },
  { model: maleBUrl, recolor: {} },
  { model: maleCUrl, recolor: {} },
  { model: maleDUrl, recolor: {} },
  { model: maleEUrl, recolor: {} },
  { model: maleFUrl, recolor: {} },
  { model: maleGUrl, recolor: {} },
];

/** 클립만 든 파일 — Mini Characters는 모델마다 같은 골격의 클립 32개가 들어 있어 비어 있다. */
export const ANIMATION_URLS: readonly string[] = [];

/** glTF `images[].uri`의 파일 이름 → URL(로더의 `setURLModifier`가 바꿔 끼운다). */
export const TEXTURE_URLS: Readonly<Record<string, string>> = {
  "colormap.png": colormapUrl,
};

/**
 * 몸짓 표(Task 6)가 고르는 클립 — 모두 캐릭터 GLB에 실제로 있다. 길이(초)·반복:
 * idle 1.33·walk 0.67·emote-yes 0.67·emote-no 0.67·interact-right 0.67 반복,
 * sit·drive·holding-right·holding-left 0.17 한 자세를 반복(정지 자세), attack-melee-left 0.42.
 */
export const CHARACTER_CLIPS: readonly string[] = [
  "idle", // 서기·대기
  "walk", // 걷기
  "sit", // 앉은 대기·소파
  "drive", // 앉아 두 팔을 앞으로 — 타이핑에 가장 가까움
  "emote-yes", // 끄덕임 — 끝남(기쁨)
  "emote-no", // 고개 젓기 — 막힘
  "interact-right", // 오른손을 앞으로 뻗어 만지기 — 책장·우편함·파쇄기·손짓
  "holding-right", // 오른팔을 앞으로 든 자세 — 손짓 대체
  "holding-left", // 왼팔을 앞으로 든 자세 — 손 들기 대체
  "attack-melee-left", // 0.19초에 멈추면 왼손을 머리 위로 든 자세 — 손 들기
];

/** 에셋 폴더 합계 예산(설계 §4). */
export const ASSET_BUDGET_BYTES = 5 * 1024 * 1024;
