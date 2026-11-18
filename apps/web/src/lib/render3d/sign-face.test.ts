/**
 * 명판·카드·`+N팀` 판 면 그리기(`sign-face.ts`) — 가짜 캔버스 문맥이 호출을 기록한다.
 * 글 폭 = 글자 수 × 50.
 */

import { describe, expect, it } from "vitest";
import { ELLIPSIS } from "../render/middle-ellipsis.ts";
import { OVERLAY_FONT_FAMILY } from "../render/overlay-font.ts";
import {
  CAP_HEIGHT,
  countText,
  drawNameplate,
  drawTab,
  drawTeamPlaque,
  NAME_FONT_SCALE,
  PLATE_COLORS,
  plateCanvasSize,
  plateText,
  sameCountFace,
  sameNameFace,
  type SignContext,
} from "./sign-face.ts";

interface Call {
  readonly op: "clearRect" | "fillRect" | "fillText";
  readonly args: readonly (string | number)[];
  readonly fillStyle: SignContext["fillStyle"];
  readonly font: string;
  readonly baseline: CanvasTextBaseline;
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
    calls.push({
      op,
      args,
      fillStyle: ctx.fillStyle,
      font: ctx.font,
      baseline: ctx.textBaseline,
    });
  }
  return { ctx, calls };
}

const SIZE = { width: 1024, height: 152 };

function texts(calls: readonly Call[]): string[] {
  return calls.filter((c) => c.op === "fillText").map((c) => String(c.args[0]));
}

function plateOf(name: string, reserve = 0): { calls: Call[]; text: string } {
  const { ctx, calls } = fakeContext();
  drawNameplate(ctx, SIZE, { name, reserve });
  return { calls, text: texts(calls)[0] ?? "" };
}

describe("plateText — 라틴 글자만 대문자", () => {
  it.each([
    ["demo-pricing", "DEMO-PRICING"],
    ["결제-v2", "결제-V2"],
    ["2026", "2026"],
    ["café", "CAFÉ"],
    ["견적서", "견적서"],
    ["αβγ", "αβγ"],
    ["<img src=x>", "<IMG SRC=X>"],
  ])("%s → %s", (name, expected) => {
    expect(plateText(name)).toBe(expected);
  });
});

describe("drawNameplate — 검정 바탕·흰 글자 각인 명판", () => {
  it("바탕을 검정으로 먼저 칠하고, 글은 흰색 대문자 하나", () => {
    const { calls, text } = plateOf("demo-pricing");
    const first = calls[0];
    expect(first?.op).toBe("fillRect");
    expect(first?.args).toEqual([0, 0, SIZE.width, SIZE.height]);
    expect(first?.fillStyle).toBe(PLATE_COLORS.black.base);
    expect(text).toBe("DEMO-PRICING");
    const fill = calls.find((c) => c.op === "fillText");
    expect(fill?.fillStyle).toBe(PLATE_COLORS.black.core);
    expect(PLATE_COLORS.black.base).toBe("#161616");
  });

  it("흰 겹테 — 바탕 말고도 흰 선(fillRect)을 네 번 긋는다", () => {
    const { calls } = plateOf("a");
    const lines = calls.filter(
      (c) => c.op === "fillRect" && c.fillStyle === PLATE_COLORS.black.core,
    );
    expect(lines).toHaveLength(4);
  });

  it("한글·숫자는 그대로", () => {
    expect(plateOf("결제팀2").text).toBe("결제팀2");
  });

  it("긴 이름은 가운데 줄임 — 앞·뒤는 대문자 원문, 잰 폭 ≤ 판 안쪽", () => {
    const long = "demo-quarterly-report-service-long-name";
    const { text } = plateOf(long);
    expect(text).toContain(ELLIPSIS);
    const [head = "", tail = ""] = text.split(ELLIPSIS);
    const upper = plateText(long);
    expect(upper.startsWith(head)).toBe(true);
    expect(upper.endsWith(tail)).toBe(true);
    expect(Array.from(text).length * CHAR_WIDTH).toBeLessThan(SIZE.width);
  });

  it("왼쪽 끝을 카드 자리로 비우면(reserve) 글이 오른쪽 칸 가운데로 가고 긴 이름은 더 줄어든다", () => {
    const long = "demo-quarterly-report-service-long-name";
    const plain = plateOf(long);
    const reserved = plateOf(long, 0.25);
    expect(Array.from(reserved.text).length).toBeLessThan(
      Array.from(plain.text).length,
    );
    const at = (calls: readonly Call[]) =>
      Number(calls.find((c) => c.op === "fillText")?.args[1]);
    expect(at(plain.calls)).toBe(SIZE.width / 2);
    expect(at(reserved.calls)).toBe((SIZE.width * 1.25) / 2);
    expect(Array.from(reserved.text).length * CHAR_WIDTH).toBeLessThanOrEqual(
      SIZE.width * 0.75,
    );
  });

  it("글꼴 — OVERLAY_FONT_FAMILY 600, 판 높이 × NAME_FONT_SCALE, 대문자 키가 판 세로 가운데", () => {
    const { calls } = plateOf("abc");
    const fill = calls.find((c) => c.op === "fillText");
    const px = Math.round(NAME_FONT_SCALE * SIZE.height);
    expect(fill?.font).toBe(`600 ${px}px ${OVERLAY_FONT_FAMILY}`);
    expect(fill?.baseline).toBe("alphabetic");
    const baseline = Number(fill?.args[2]);
    const capTop = baseline - CAP_HEIGHT * px;
    expect(capTop).toBeCloseTo(SIZE.height - baseline, 0);
  });
});

describe("drawTab — +N 카드", () => {
  it("기다림 없으면 흰 판 +2, 있으면 노란 판 !+2(검정 글)", () => {
    const plain = fakeContext();
    drawTab(plain.ctx, SIZE, { count: 2, waiting: false });
    expect(plain.calls[0]?.fillStyle).toBe(PLATE_COLORS.white.base);
    expect(texts(plain.calls)).toEqual(["+2"]);

    const waiting = fakeContext();
    drawTab(waiting.ctx, SIZE, { count: 2, waiting: true });
    expect(waiting.calls[0]?.fillStyle).toBe(PLATE_COLORS.yellow.base);
    expect(PLATE_COLORS.yellow.base).toBe("#ffd23f");
    expect(texts(waiting.calls)).toEqual(["!+2"]);
    const fill = waiting.calls.find((c) => c.op === "fillText");
    expect(fill?.fillStyle).toBe(PLATE_COLORS.yellow.core);
  });
});

describe("drawTeamPlaque — +N팀 판", () => {
  it("기다림 없으면 검정 판 흰 글 +3팀", () => {
    const { ctx, calls } = fakeContext();
    drawTeamPlaque(ctx, SIZE, { count: 3, waiting: false });
    expect(calls[0]?.fillStyle).toBe(PLATE_COLORS.black.base);
    expect(calls.some((c) => c.fillStyle === PLATE_COLORS.yellow.base)).toBe(
      false,
    );
    expect(texts(calls)).toEqual(["+3팀"]);
  });

  it("기다림이면 노란 판 !+3팀", () => {
    const { ctx, calls } = fakeContext();
    drawTeamPlaque(ctx, SIZE, { count: 3, waiting: true });
    expect(calls[0]?.fillStyle).toBe(PLATE_COLORS.yellow.base);
    expect(texts(calls)).toEqual(["!+3팀"]);
  });
});

describe("키·크기", () => {
  it("countText — 기다림이면 ! 글자도(색에만 기대지 않음)", () => {
    expect(countText(2, false, "")).toBe("+2");
    expect(countText(2, true, "팀")).toBe("!+2팀");
  });

  it.each([
    [
      "수만 다름",
      { count: 2, waiting: false },
      { count: 3, waiting: false },
      false,
    ],
    [
      "기다림만 다름",
      { count: 2, waiting: false },
      { count: 2, waiting: true },
      false,
    ],
    [
      "완전히 같음",
      { count: 2, waiting: true },
      { count: 2, waiting: true },
      true,
    ],
    ["둘 다 null", null, null, true],
    ["한쪽만 null", { count: 0, waiting: false }, null, false],
  ])("sameCountFace — %s → %s", (_label, a, b, expected) => {
    expect(sameCountFace(a, b)).toBe(expected);
  });

  it.each([
    [
      "이름만 다름",
      { name: "a", reserve: 0 },
      { name: "b", reserve: 0 },
      false,
    ],
    [
      "자리만 다름",
      { name: "a", reserve: 0 },
      { name: "a", reserve: 0.2 },
      false,
    ],
    [
      "완전히 같음",
      { name: "a", reserve: 0.2 },
      { name: "a", reserve: 0.2 },
      true,
    ],
    ["둘 다 null", null, null, true],
    ["한쪽만 null", { name: "a", reserve: 0 }, null, false],
  ])("sameNameFace — %s → %s", (_label, a, b, expected) => {
    expect(sameNameFace(a, b)).toBe(expected);
  });

  it("plateCanvasSize — 판 앞면 비율 그대로, 폭 1024(생략 시 기본값)", () => {
    expect(plateCanvasSize(5.25, 0.78125)).toEqual({
      width: 1024,
      height: Math.round((1024 * 0.78125) / 5.25),
    });
  });

  it("plateCanvasSize — textureWidth를 주면 그 폭으로(화면에 작게 보이는 판)", () => {
    expect(plateCanvasSize(1.125, 0.56, 219)).toEqual({
      width: 219,
      height: Math.round((219 * 0.56) / 1.125),
    });
  });
});
