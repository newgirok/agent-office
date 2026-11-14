import { describe, expect, it } from "vitest";
import { trackUntilClosed, type Closable } from "./notification-store.ts";

/** Electron 없이 테스트하려는 가짜 이벤트 이미터 — `Closable` 모양만 맞춘다. */
class FakeNotification implements Closable {
  private readonly listeners = new Map<string, Array<() => void>>();

  on(event: "close" | "click" | "failed", listener: () => void): void {
    const list = this.listeners.get(event) ?? [];
    list.push(listener);
    this.listeners.set(event, list);
  }

  emit(event: "close" | "click" | "failed"): void {
    for (const listener of this.listeners.get(event) ?? []) {
      listener();
    }
  }
}

describe("trackUntilClosed", () => {
  it("보관소에 추가한다", () => {
    const store = new Set<FakeNotification>();
    const notification = new FakeNotification();
    trackUntilClosed(store, notification);
    expect(store.has(notification)).toBe(true);
  });

  it("close 뒤 보관소에서 뺀다", () => {
    const store = new Set<FakeNotification>();
    const notification = new FakeNotification();
    trackUntilClosed(store, notification);
    notification.emit("close");
    expect(store.has(notification)).toBe(false);
  });

  it("click 뒤 보관소에서 뺀다", () => {
    const store = new Set<FakeNotification>();
    const notification = new FakeNotification();
    trackUntilClosed(store, notification);
    notification.emit("click");
    expect(store.has(notification)).toBe(false);
  });

  it("failed 뒤 보관소에서 뺀다", () => {
    const store = new Set<FakeNotification>();
    const notification = new FakeNotification();
    trackUntilClosed(store, notification);
    notification.emit("failed");
    expect(store.has(notification)).toBe(false);
  });

  it("다른 알림과 독립적으로 보관·해제된다", () => {
    const store = new Set<FakeNotification>();
    const a = new FakeNotification();
    const b = new FakeNotification();
    trackUntilClosed(store, a);
    trackUntilClosed(store, b);
    a.emit("close");
    expect(store.has(a)).toBe(false);
    expect(store.has(b)).toBe(true);
  });
});
