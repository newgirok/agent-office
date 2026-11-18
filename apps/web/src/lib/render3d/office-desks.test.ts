/**
 * 구역 자리 가구(설계 §3.6 쐐기형 섬) — 리드 책상 구분, 앞 칸막이(명판) 가운데, 길과 책상 사이 여유.
 * three 없이 배치 데이터만 본다.
 */

import { describe, expect, it } from "vitest";
import { DESKS } from "../render/office-layout.ts";
import { WAYPOINTS } from "../render/office-paths.ts";
import { deskSet, PROPS, type Prop } from "./office-props.ts";
import { FRONT_PARTITIONS } from "./partition-layout.ts";
import { crosses, rectOf } from "./prop-rect-kit.ts";

/** 캐릭터 몸 반폭(논리 px) — `office-props.test.ts`의 세로 통로 여유와 같은 값. */
const BODY_HALF_WIDTH = 6;

describe("구역 자리 가구", () => {
  it("리드 책상은 멤버 책상과 모델 조합이 다르고 발자국이 더 크다(ㄱ자 — 책상 둘)", () => {
    const area = (props: readonly Prop[]) =>
      props
        .filter((p) => p.blocks)
        .reduce((sum, p) => sum + p.footprint.width * p.footprint.depth, 0);
    const models = (props: readonly Prop[]) =>
      props
        .map((p) => p.model)
        .sort()
        .join(",");
    for (const head of DESKS.filter((desk) => desk.head)) {
      const member = DESKS.find((d) => d.zone === head.zone && !d.head);
      expect(member).toBeDefined();
      if (member === undefined) continue;
      const lead = deskSet(head);
      const plain = deskSet(member);
      expect(models(lead), `zone ${head.zone}`).not.toBe(models(plain));
      expect(area(lead)).toBeGreaterThan(area(plain));
      for (const prop of [...lead, ...plain]) {
        expect(PROPS).toContainEqual(prop);
      }
    }
  });

  it("앞 칸막이(명판) 가운데 x = 책상 묶음(의자·책상) 가운데 ±1", () => {
    FRONT_PARTITIONS.forEach((sign, zone) => {
      const rects = DESKS.filter((desk) => desk.zone === zone)
        .flatMap((desk) => deskSet(desk))
        .filter((p) =>
          ["chair-desk", "lead-chair", "door-desk"].includes(p.model),
        )
        .map((p) => rectOf(p.at, p.footprint));
      expect(rects.length, `zone ${zone}`).toBeGreaterThanOrEqual(13);
      const middle =
        (Math.min(...rects.map((r) => r.x0)) +
          Math.max(...rects.map((r) => r.x1))) /
        2;
      expect(Math.abs(sign.at.x - middle), `zone ${zone}`).toBeLessThanOrEqual(
        1,
      );
    });
  });

  it("자리로 들어가는 마지막 한 칸 말고는 길이 책상에서 몸 반폭 이상 떨어진다", () => {
    const seats = new Set(DESKS.map((d) => `${d.seat.x},${d.seat.y}`));
    const desks = PROPS.filter((p) => p.model === "door-desk").map((p) =>
      rectOf(p.at, p.footprint, -BODY_HALF_WIDTH + 0.5),
    );
    expect(desks).toHaveLength(28);
    for (const [from, to] of WAYPOINTS.edges) {
      const a = WAYPOINTS.nodes[from];
      const b = WAYPOINTS.nodes[to];
      if (a === undefined || b === undefined) continue;
      if (seats.has(`${a.x},${a.y}`) || seats.has(`${b.x},${b.y}`)) continue;
      desks.forEach((rect, i) => {
        expect(
          crosses(rect, a, b),
          `desk ${i} × ${a.x},${a.y}→${b.x},${b.y}`,
        ).toBe(false);
      });
    }
  });
});
