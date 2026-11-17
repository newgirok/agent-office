/**
 * 팻말 면 그리기(`sign-face.ts`) — 가짜 캔버스 문맥이 호출을 기록한다. 글 폭 = 글자 수 × 50.
 */

import { describe, expect, it } from "vitest";
import { ELLIPSIS } from "../render/middle-ellipsis.ts";
import { OVERLAY_FONT_FAMILY } from "../render/overlay-font.ts";
import { SIGN_FRAME } from "../render/world-heights.ts";
import {
  drawPlaqueFace,
  drawZoneFace,
  FACE_COLORS,
  faceSize,
  sameZoneFace,
  samePlaqueFace,
  type SignContext,
  type ZoneFace,
} from "./sign-face.ts";

interface Call {
  readonly op: "clearRect" | "fillRect" | "fillText";
  readonly args: readonly (string | number)[];
  readonly fillStyle: SignContext["fillStyle"];
  readonly font: string;
}

const CHAR_WIDTH = 50;

function fakeContext(): { ctx: SignContext; calls: Call[] } {
  const calls: Call[] = [];
  const ctx: SignContext = {
    font: "",
    fillStyle: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    clearRect: (...args) => record("clearRect", args),
    fillRect: (...args) => record("fillRect", args),
    fillText: (...args) => record("fillText", args),
    measureText: (s) => ({ width: Array.from(s).length * CHAR_WIDTH }),
  };
  function record(op: Call["op"], args: readonly (string | number)[]): void {
    calls.push({ op, args, fillStyle: ctx.fillStyle, font: ctx.font });
  }
  return { ctx, calls };
}

const SIZE = { width: 1024, height: 142 };
const PAD = Math.round(0.04 * SIZE.width);
const NAME_SLOT = SIZE.width - 2 * PAD;

function texts(calls: readonly Call[]): string[] {
  return calls.filter((c) => c.op === "fillText").map((c) => String(c.args[0]));
}

function zone(over: Partial<ZoneFace> = {}): ZoneFace {
  return { name: "alpha", hidden: 0, hiddenWaiting: false, ...over };
}

function nameOf(face: ZoneFace): string {
  const { ctx, calls } = fakeContext();
  drawZoneFace(ctx, SIZE, face);
  return (
    texts(calls).find((t) => !t.startsWith("+") && !t.startsWith("!")) ?? ""
  );
}

describe("drawZoneFace", () => {
  it("이름이 맞으면 그대로", () => {
    expect(nameOf(zone({ name: "demo-crm" }))).toBe("demo-crm");
  });

  it("긴 이름은 가운데 줄임 — 앞·뒤는 원문, 잰 폭 ≤ 이름 칸", () => {
    const long = "demo-quarterly-report-service-long-name";
    const out = nameOf(zone({ name: long }));
    expect(out).toContain(ELLIPSIS);
    const [head = "", tail = ""] = out.split(ELLIPSIS);
    expect(long.startsWith(head)).toBe(true);
    expect(long.endsWith(tail)).toBe(true);
    expect(Array.from(out).length * CHAR_WIDTH).toBeLessThanOrEqual(NAME_SLOT);
  });

  it("숨은 사람 중 기다림 → 노랑 칩 뒤 !+2", () => {
    const { ctx, calls } = fakeContext();
    drawZoneFace(ctx, SIZE, zone({ hidden: 2, hiddenWaiting: true }));
    const chip = calls.findIndex(
      (c) => c.op === "fillRect" && c.fillStyle === "#ffd23f",
    );
    const count = calls.findIndex(
      (c) => c.op === "fillText" && c.args[0] === "!+2",
    );
    expect(chip).toBeGreaterThanOrEqual(0);
    expect(count).toBeGreaterThan(chip);
  });

  it("기다림 없으면 진한 크림 칩 +2", () => {
    const { ctx, calls } = fakeContext();
    drawZoneFace(ctx, SIZE, zone({ hidden: 2 }));
    expect(
      calls.some((c) => c.op === "fillRect" && c.fillStyle === "#e6d7b8"),
    ).toBe(true);
    expect(texts(calls)).toContain("+2");
  });

  it("숨은 사람 0이면 칩 글 없음", () => {
    const { ctx, calls } = fakeContext();
    drawZoneFace(ctx, SIZE, zone());
    expect(texts(calls).some((t) => t.startsWith("+"))).toBe(false);
  });

  it("칩이 있으면 같은 긴 이름이 더 짧게 줄어든다", () => {
    const name = "demo-quarterly-report-service-long-name";
    const plain = nameOf(zone({ name }));
    const withChip = nameOf(zone({ name, hidden: 12, hiddenWaiting: true }));
    expect(Array.from(withChip).length).toBeLessThan(Array.from(plain).length);
  });

  it("S5 — HTML 같은 이름도 글자 그대로", () => {
    expect(nameOf(zone({ name: "<img src=x>" }))).toBe("<img src=x>");
  });

  it("글꼴 — OVERLAY_FONT_FAMILY, 판 높이의 0.62", () => {
    const { ctx, calls } = fakeContext();
    drawZoneFace(ctx, SIZE, zone());
    const text = calls.find((c) => c.op === "fillText");
    expect(text?.font).toContain(OVERLAY_FONT_FAMILY);
    expect(text?.font).toContain(`${Math.round(0.62 * SIZE.height)}px`);
  });
});

describe("drawPlaqueFace", () => {
  it("숨은 팀 3·기다림 → 노랑 바탕 !+3팀", () => {
    const { ctx, calls } = fakeContext();
    drawPlaqueFace(ctx, SIZE, { hiddenTeams: 3, waiting: true });
    expect(
      calls.some((c) => c.op === "fillRect" && c.fillStyle === "#ffd23f"),
    ).toBe(true);
    expect(texts(calls)).toEqual(["!+3팀"]);
  });

  it("숨은 팀 3·기다림 없음 → 크림 판 바탕 +3팀", () => {
    const { ctx, calls } = fakeContext();
    drawPlaqueFace(ctx, SIZE, { hiddenTeams: 3, waiting: false });
    const background = calls.find((c) => c.op === "fillRect");
    expect(background?.fillStyle).toBe(FACE_COLORS.plate);
    expect(calls.some((c) => c.fillStyle === FACE_COLORS.waiting)).toBe(false);
    expect(texts(calls)).toEqual(["+3팀"]);
  });
});

describe("키·크기", () => {
  it.each([
    ["이름만 다름", zone({ name: "a" }), zone({ name: "b" }), false],
    ["hidden만 다름", zone({ hidden: 1 }), zone({ hidden: 2 }), false],
    [
      "hiddenWaiting만 다름",
      zone({ hiddenWaiting: false }),
      zone({ hiddenWaiting: true }),
      false,
    ],
    [
      "완전히 같음",
      zone({ name: "a", hidden: 1 }),
      zone({ name: "a", hidden: 1 }),
      true,
    ],
    ["둘 다 null", null, null, true],
    ["한쪽만 null", zone(), null, false],
  ])("sameZoneFace — %s → %s", (_label, a, b, expected) => {
    expect(sameZoneFace(a, b)).toBe(expected);
  });

  it.each([
    [
      "수만 다름",
      { hiddenTeams: 2, waiting: false },
      { hiddenTeams: 3, waiting: false },
      false,
    ],
    [
      "기다림만 다름",
      { hiddenTeams: 2, waiting: false },
      { hiddenTeams: 2, waiting: true },
      false,
    ],
    [
      "완전히 같음",
      { hiddenTeams: 2, waiting: false },
      { hiddenTeams: 2, waiting: false },
      true,
    ],
    ["둘 다 null", null, null, true],
    ["한쪽만 null", { hiddenTeams: 0, waiting: false }, null, false],
  ])("samePlaqueFace — %s → %s", (_label, a, b, expected) => {
    expect(samePlaqueFace(a, b)).toBe(expected);
  });

  it("faceSize — 테두리 안 판 비율", () => {
    expect(SIGN_FRAME).toBe(0.04);
    expect(faceSize(6, 0.9)).toEqual({
      width: 1024,
      height: Math.round((1024 * 0.82) / 5.92),
    });
  });
});
