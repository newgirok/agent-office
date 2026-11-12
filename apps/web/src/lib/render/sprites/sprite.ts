/**
 * 픽셀 배열 스프라이트 형식 — 설계 §3.2.
 *
 * 그림을 TypeScript 글자 배열 + 팔레트로 정의하고 시작할 때 RGBA 텍스처로
 * 굽는다. 한 글자 = 한 픽셀, `.`은 투명.
 */

export interface SpriteDef {
  readonly width: number;
  readonly height: number;
  readonly rows: readonly string[];
}

export type Palette = Readonly<Record<string, string>>;

const TRANSPARENT = ".";

/** 문제 목록을 돌려준다(빈 배열 = 정상). 메시지에 `name`과 줄 번호를 포함한다. */
export function validateSprite(
  name: string,
  def: SpriteDef,
  palette: Palette,
): string[] {
  const problems: string[] = [];

  if (def.rows.length !== def.height) {
    problems.push(
      `${name}: 줄 수가 ${def.rows.length}개지만 height는 ${def.height}입니다.`,
    );
  }

  def.rows.forEach((row, index) => {
    const lineNumber = index + 1;

    if (row.length !== def.width) {
      problems.push(
        `${name}: ${lineNumber}번째 줄 길이가 ${row.length}이지만 width는 ${def.width}입니다.`,
      );
    }

    for (const char of row) {
      if (char !== TRANSPARENT && !(char in palette)) {
        problems.push(
          `${name}: ${lineNumber}번째 줄에 팔레트에 없는 글자 '${char}'가 있습니다.`,
        );
      }
    }
  });

  return problems;
}

function hexToRgb(hex: string): readonly [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

/** 길이 `width*height*4`의 RGBA 배열로 굽는다. `.`은 alpha 0. */
export function spriteToRgba(
  def: SpriteDef,
  palette: Palette,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(def.width * def.height * 4);
  let offset = 0;

  for (const row of def.rows) {
    for (const char of row) {
      if (char === TRANSPARENT) {
        out[offset] = 0;
        out[offset + 1] = 0;
        out[offset + 2] = 0;
        out[offset + 3] = 0;
      } else {
        const [r, g, b] = hexToRgb(palette[char] ?? "#000000");
        out[offset] = r;
        out[offset + 1] = g;
        out[offset + 2] = b;
        out[offset + 3] = 255;
      }
      offset += 4;
    }
  }

  return out;
}

/** 좌우로 뒤집은 새 스프라이트를 돌려준다. */
export function flipX(def: SpriteDef): SpriteDef {
  return {
    width: def.width,
    height: def.height,
    rows: def.rows.map((row) => Array.from(row).reverse().join("")),
  };
}

/**
 * 큰 가구·바닥용 사각형 도우미(설계 §3.2). `border`가 있으면 가장자리 픽셀을
 * 그 색으로, 나머지를 `fill`로 채운다. `border`가 없으면 전부 `fill`이다.
 */
export function rectSprite(
  width: number,
  height: number,
  fill: string,
  border?: string,
): SpriteDef {
  const rows: string[] = [];

  for (let y = 0; y < height; y += 1) {
    let row = "";
    for (let x = 0; x < width; x += 1) {
      const onEdge = x === 0 || x === width - 1 || y === 0 || y === height - 1;
      row += onEdge && border !== undefined ? border : fill;
    }
    rows.push(row);
  }

  return { width, height, rows };
}
