/**
 * 사무실 에러 경계 — 설계 §6. 그리기(렌더러 마운트 포함)가 던지면 사무실 대신
 * 고정 문구 한 줄과 글 목록만 보인다. 문구는 텍스트로만(S5).
 */

import { Component, type ReactNode } from "react";
import type { OfficeStore } from "../../lib/office/office-store.ts";
import { EventListErrorBoundary } from "../event-list/event-list-error-boundary.tsx";
import { EventList } from "../event-list/event-list.tsx";

export const OFFICE_FAILURE_TEXT =
  "사무실을 그리지 못했습니다. 아래 글 목록을 보세요.";

export class OfficeErrorBoundary extends Component<
  { store: OfficeStore; children: ReactNode },
  { failed: boolean }
> {
  state: { failed: boolean } = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <>
        <p>{OFFICE_FAILURE_TEXT}</p>
        <EventListErrorBoundary>
          <EventList store={this.props.store} />
        </EventListErrorBoundary>
      </>
    );
  }
}
