// @vitest-environment jsdom
// 오버레이가 3D 투영 기준점(overlay-points.ts)에 붙는지 — task-7-brief.md Step 1.
import { afterEach, beforeEach, expect, it } from "vitest";
import type { CharacterFrame } from "./director.ts";
import { HEAD_ICON_ART } from "./head-icon-art.ts";
import { DESKS, DOOR } from "./office-layout.ts";
import { createOverlay, type Overlay } from "./overlay.ts";
import { ICON_CSS_PIXEL } from "./overlay-icon.ts";
import { footPoint, headPoint } from "./overlay-points.ts";
import { fitView } from "./view-fit.ts";

let container: HTMLDivElement;
let overlay: Overlay;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  overlay = createOverlay(container, { measure: () => 80 });
});

afterEach(() => {
  overlay.destroy();
  container.remove();
});

function frame(over: Partial<CharacterFrame> = {}): CharacterFrame {
  return {
    key: "a",
    x: 100,
    y: 90,
    pose: "sit-type",
    icon: null,
    iconLift: 0,
    look: 0,
    deskId: 0,
    zone: 0,
    monitor: "text",
    bubble: "auth.ts 읽는 중",
    status: "working",
    label: "app",
    folder: "app",
    visible: true,
    roleIcon: "hammer",
    lead: false,
    leaving: false,
    labelFallback: null,
    updatedAt: 0,
    ...over,
  };
}

function part(name: string, key = "a"): HTMLElement {
  const el = container.querySelector<HTMLElement>(
    `[data-key="${key}"][data-part="${name}"]`,
  );
  if (el === null) throw new Error(`${key} ${name} 칸이 없다`);
  return el;
}

/** 첫 `translate(xpx, ypx)`의 두 값. */
function translateOf(el: HTMLElement): [number, number] {
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
    el.style.transform,
  );
  if (match === null) throw new Error(`transform 없음: ${el.style.transform}`);
  return [Number(match[1]), Number(match[2])];
}

const big = fitView(960, 576);
const small = fitView(700, 420);

it("960×576 — working 말풍선이 보이고 꼬리는 머리 위 x, 이름표는 발 점 기준", () => {
  const f = frame();
  overlay.update([f], big);

  const head = headPoint(f, big);
  const foot = footPoint(f, big);
  expect(part("bubble").hidden).toBe(false);
  expect(part("tail").style.transform).toContain(`${head.x}px`);
  expect(part("label").hidden).toBe(false);
  expect(translateOf(part("label"))).toEqual([
    Math.round(foot.x - 2 * big.logicalScale),
    Math.round(foot.y + big.logicalScale),
  ]);
  const [, bubbleBottom] = translateOf(part("bubble"));
  expect(bubbleBottom).toBeLessThan(head.y);
});

it("700×420(작은 창) — working 말풍선·이름표 글자는 숨고, waiting 말풍선·역할 칸은 보인다", () => {
  overlay.update(
    [
      frame({ key: "k", x: 60 }),
      frame({ key: "w", x: 300, status: "waiting", icon: "alert" }),
    ],
    small,
  );

  expect(part("bubble", "k").hidden).toBe(true);
  expect(part("bubble", "w").hidden).toBe(false);
  expect(part("label", "k").hidden).toBe(true);
  const role = part("role", "k");
  expect(role.hidden).toBe(false);
  expect(role.querySelector("svg")).not.toBeNull();
});

it("이름표 <i>x</i>는 글자 그대로, 자식 요소 없음(S5)", () => {
  overlay.update([frame({ label: "<i>x</i>" })], big);

  expect(part("label").textContent).toBe("<i>x</i>");
  expect(part("label").children).toHaveLength(0);
  expect(container.querySelector("i")).toBeNull();
});

// 튐은 아이콘 칸 단위 — 창이 커져도 꼬리(8px 네모를 45° 돌려 아래로 4√2 px)에 닿지 않는다.
it.each([
  [960, 576],
  [1920, 1009],
  [3840, 2100],
])("%i×%i waiting — svg, 튐 2칸, 꼬리에 안 닿음", (w, h) => {
  const fit = fitView(w, h);
  const waiting = frame({ status: "waiting", icon: "alert" });
  overlay.update([waiting], fit);
  const icon = part("icon");
  expect(icon.hidden).toBe(false);
  expect(icon.querySelectorAll("svg rect").length).toBeGreaterThan(0);
  const [, rest] = translateOf(icon);

  overlay.update([{ ...waiting, iconLift: 2 }], fit);
  const [, lifted] = translateOf(part("icon"));
  expect(rest - lifted).toBe(2 * ICON_CSS_PIXEL);
  const iconTop = lifted - HEAD_ICON_ART.alert.rows.length * ICON_CSS_PIXEL;
  const [, bubbleBottom] = translateOf(part("bubble"));
  expect(iconTop - (bubbleBottom + 4 * Math.SQRT2)).toBeGreaterThanOrEqual(1);
});

it("아이콘이 없으면 아이콘 칸은 숨는다", () => {
  overlay.update([frame({ icon: null })], big);
  expect(part("icon").hidden).toBe(true);
});

it("z-index — waiting은 1000, 그 밖은 x + y, 역할 칸은 이름표와 같고 머리 위 아이콘은 없음(말풍선 아래)", () => {
  overlay.update(
    [
      frame({ key: "w", x: 50, y: 40, status: "waiting", icon: "alert" }),
      frame({ key: "k", x: 300, y: 200 }),
    ],
    big,
  );

  expect(part("bubble", "w").style.zIndex).toBe("1000");
  expect(part("bubble", "k").style.zIndex).toBe(String(300 + 200));
  expect(part("label", "k").style.zIndex).toBe(String(300 + 200));
  expect(part("role", "k").style.zIndex).toBe(String(300 + 200));
  expect(part("icon", "w").style.zIndex).toBe("");
});

/** 보이는 24(책상마다) + 숨은 40(문 앞, visible: false). */
function crowd(): CharacterFrame[] {
  const shown = DESKS.map((desk, i) =>
    frame({
      key: `s${i}`,
      x: desk.seat.x,
      y: desk.seat.y,
      status: i % 5 === 0 ? "waiting" : "working",
      icon: i % 5 === 0 ? "alert" : null,
      bubble: `글 ${i}`,
    }),
  );
  const hidden = Array.from({ length: 40 }, (_, i) =>
    frame({ key: `h${i}`, x: DOOR.x, y: DOOR.y, visible: false }),
  );
  return [...shown, ...hidden];
}

function observe(): MutationObserver {
  const observer = new MutationObserver(() => {});
  observer.observe(container, {
    subtree: true,
    attributes: true,
    childList: true,
    characterData: true,
  });
  return observer;
}

it("같은 프레임·fit으로 두 번 update하면 DOM 쓰기 0 — 보이는 24 + 숨은 40에서도", () => {
  for (const frames of [[frame()], crowd()]) {
    overlay.update(frames, big);
    const observer = observe();
    overlay.update(frames, big);
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  }
});

it("한 캐릭터만 x + 16 움직이면 그 key의 칸만 다시 쓴다", () => {
  const frames = crowd().map((f) =>
    f.key === "s3" ? f : { ...f, bubble: "" },
  );
  overlay.update(frames, big);
  const observer = observe();

  overlay.update(
    frames.map((f) => (f.key === "s3" ? { ...f, x: f.x + 16 } : f)),
    big,
  );

  const records = observer.takeRecords();
  observer.disconnect();
  expect(records.length).toBeGreaterThan(0);
  for (const record of records) {
    const target =
      record.target instanceof Element
        ? record.target
        : record.target.parentElement;
    expect(target?.closest("[data-key]")?.getAttribute("data-key")).toBe("s3");
  }
});

// Review Focus 2 — 창 크기 극단(0×0은 숨김 중)에서도 모든 칸이 정수 px, NaN 없음.
// 0×0은 투영이 뭉개져 세 캐릭터가 같은 점에 겹친다 — Task B5 말풍선 최소 간격(4px)이
// 그 겹친 점의 말풍선 일부를 가려 다른 크기보다 적게 쓰인다(9 대신 7).
it.each([
  [480, 288, 9],
  [1920, 1009, 9],
  [3840, 600, 9],
  [300, 2000, 9],
  [0, 0, 7],
])(
  "%i×%i — 모든 칸의 위치는 정수 px translate, 최대 폭에 NaN 없음",
  (w, h, minWritten) => {
    overlay.update(
      [
        frame({ key: "k", x: 60, y: 270 }),
        frame({ key: "w", x: 470, y: 10, status: "waiting", icon: "alert" }),
        frame({ key: "f", x: 240, y: 144, status: "failed", icon: "cross" }),
      ],
      fitView(w, h),
    );
    const shown = [...container.querySelectorAll<HTMLElement>("[data-part]")];
    const written = shown.filter((el) => el.style.transform !== "");
    expect(written.length).toBeGreaterThanOrEqual(minWritten);
    for (const el of written) {
      expect(el.style.transform).not.toContain("NaN");
      expect(el.style.transform).toMatch(/^translate\(-?\d+px, -?\d+px\)/);
      expect(el.style.maxWidth).not.toContain("NaN");
    }
  },
);

it("작은 창은 폭 720일 때의 방 배율 미만(fit.small)에서 정확히 갈린다 — 719는 working 말풍선 숨김, 720은 보임", () => {
  overlay.update([frame()], fitView(719, 432));
  expect(part("bubble").hidden).toBe(true);
  expect(part("label").hidden).toBe(true);

  overlay.update([frame()], fitView(720, 432));
  expect(part("bubble").hidden).toBe(false);
  expect(part("label").hidden).toBe(false);
});
