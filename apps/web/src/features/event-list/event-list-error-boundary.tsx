/**
 * 글 목록 에러 경계 — 설계 §3.6. 한 행 때문에 화면 전체가 하얗게 되지 않게
 * `EventList`를 감싼다. 대체 문구는 텍스트 한 줄로만(S5).
 */

import { Component, type ReactNode } from "react";

export class EventListErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state: { failed: boolean } = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (this.state.failed) {
      return "목록을 그리지 못했습니다. 새로 고침해 주세요.";
    }
    return this.props.children;
  }
}
