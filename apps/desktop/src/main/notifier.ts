/**
 * 알림 접착 — 3단계 설계 §3.5, 컨트롤러 결정(Ruling 17). 단위 테스트 없음(판단은 순수 모듈
 * `notify-decider.ts`에, 여기는 서버 `subscribe`·`Notification`에 잇기만 한다).
 *
 * main이 서버 상태를 직접 받는다(WS를 다시 열지 않음). 설정은 알릴 때마다 트레이가 들고
 * 있는 지금 값을 읽어(`readSettings`, 파일을 다시 읽지 않음) 메뉴에서 바꾸면 바로 반영하고,
 * 저장이 실패해도 메뉴와 같은 값을 쓴다.
 */

import { Notification } from "electron";
import type { RunningServer } from "@agent-office/server";
import type { AgentView } from "@agent-office/shared";
import { createNotifyDecider } from "./notify-decider.ts";
import { trackUntilClosed } from "./notification-store.ts";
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
  // GC가 참조 없는 Notification을 거둬 가면 click이 안 울릴 수 있다(Electron·Windows의
  // 잘 알려진 문제, index.ts가 officeTray를 계속 들고 있는 것과 같은 이유) — 닫힐 때까지
  // 붙잡아 둔다.
  const liveNotifications = new Set<Notification>();

  function handle(agents: readonly AgentView[]): void {
    const decisions = decider.next(agents, Date.now(), options.readSettings());
    for (const decision of decisions) {
      const notification = new Notification({
        title: decision.title,
        body: decision.body,
        silent: false,
      });
      notification.on("click", () => options.showWindow());
      trackUntilClosed(liveNotifications, notification);
      notification.show();
    }
  }

  options.running.subscribe(handle);
}
