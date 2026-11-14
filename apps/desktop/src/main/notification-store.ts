/**
 * 알림 객체 보관소 — Fix round 1. Electron `Notification`은 참조가 없어지면(V8 GC)
 * `click`이 안 울릴 수 있다(Electron·Windows의 잘 알려진 문제, `index.ts`의 `officeTray`를
 * 계속 들고 있는 것과 같은 이유). 닫히거나(close) 눌리거나(click) 실패하면(failed)
 * 보관소에서 뺀다. Electron 없이도 테스트하려고 이벤트 이미터의 모양만 요구한다.
 */

export interface Closable {
  on(event: "close" | "click" | "failed", listener: () => void): void;
}

/** `item`을 `store`에 넣고, 끝나는 이벤트가 오면 스스로 빼게 한다. */
export function trackUntilClosed<T extends Closable>(
  store: Set<T>,
  item: T,
): void {
  store.add(item);
  const release = (): void => {
    store.delete(item);
  };
  item.on("close", release);
  item.on("click", release);
  item.on("failed", release);
}
