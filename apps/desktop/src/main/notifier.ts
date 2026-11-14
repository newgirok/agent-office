/**
 * 알림 접착 — 3단계 설계 §3.5, 컨트롤러 결정(Ruling 17). 단위 테스트 없음(판단은 순수 모듈
 * `notify-decider.ts`에, 여기는 서버 `subscribe`·`Notification`에 잇기만 한다).
 *
 * main이 서버 상태를 직접 받는다(WS를 다시 열지 않음). 설정은 알릴 때마다 다시 읽어
 * 메뉴에서 바꾸면 바로 반영한다(`readSettings`).
 */

import { Notification } from "electron";
import type { RunningServer } from "@agent-office/server";
import type { AgentView } from "@agent-office/shared";
import { createNotifyDecider } from "./notify-decider.ts";
import type { Settings } from "./settings.ts";

const COOLDOWN_MS = 15000;

export interface NotifierOptions {
  running: RunningServer;
  readSettings: () => Pick<Settings, "notifyWaiting" | "notifyDone">;
  /** 알림 클릭 — 창이 없으면(서버 시작 실패) 아무것도 하지 않는 함수를 건네면 된다. */
  showWindow: () => void;
}

/** `Notification.isSupported()`가 아니면 구독조차 하지 않는다. */
export function startNotifier(options: NotifierOptions): void {
  if (!Notification.isSupported()) {
    return;
  }

  const decider = createNotifyDecider({ cooldownMs: COOLDOWN_MS });

  function handle(agents: readonly AgentView[]): void {
    const decisions = decider.next(agents, Date.now(), options.readSettings());
    for (const decision of decisions) {
      const notification = new Notification({
        title: decision.title,
        body: decision.body,
        silent: false,
      });
      notification.on("click", () => options.showWindow());
      notification.show();
    }
  }

  options.running.subscribe(handle);
}
