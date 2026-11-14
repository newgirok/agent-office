import { expect, it } from "vitest";
import { windowsKillTreeCommand } from "./kill-tree.mjs";

it("pid를 받아 taskkill로 그 프로세스 트리를 강제 종료하는 명령을 만든다", () => {
  expect(windowsKillTreeCommand(1234)).toEqual({
    command: "taskkill",
    args: ["/pid", "1234", "/t", "/f"],
  });
});
