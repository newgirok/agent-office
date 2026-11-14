import type React from "react";
import { useEffect, useState } from "react";
import { OfficeView } from "./features/office/office-view.tsx";
import {
  createOfficeStore,
  type OfficeStore,
} from "./lib/office/office-store.ts";
import { wsUrl } from "./lib/office/ws-url.ts";

const defaultStore: OfficeStore = createOfficeStore({
  url: wsUrl(window.location, window.agentOffice),
});

const DEMO_BADGE = "데모";

/** `?demo=all`·`?demo=cycle`만 데모 모드로 읽는다. 그 밖(없음·다른 값)은 null. */
export function parseDemoMode(search: string): "all" | "cycle" | null {
  const demo = new URLSearchParams(search).get("demo");
  return demo === "all" || demo === "cycle" ? demo : null;
}

/** 앱 모드 = 브리지(window.agentOffice)가 있음 — Task 5 설계 §3.7. */
export function App(props: { store?: OfficeStore } = {}): React.JSX.Element {
  const officeMode = window.agentOffice === undefined ? "browser" : "app";
  const [demoStore, setDemoStore] = useState<OfficeStore | null>(null);
  const demoMode =
    props.store === undefined && import.meta.env.DEV
      ? parseDemoMode(location.search)
      : null;

  useEffect(() => {
    // 개발 서버에서만: 프로덕션 빌드에서는 이 분기 전체가 죽은 코드로 사라져
    // `import("./lib/office/demo-store.ts")`도 번들에 들어가지 않는다.
    if (!import.meta.env.DEV) return;
    const mode =
      props.store === undefined ? parseDemoMode(location.search) : null;
    if (mode === null) return;
    let cancelled = false;
    void import("./lib/office/demo-store.ts").then(({ createDemoStore }) => {
      if (!cancelled) setDemoStore(createDemoStore(mode));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 마운트 때 쿼리 한 번만 읽는다.
  }, []);

  const store = props.store ?? (demoMode !== null ? demoStore : defaultStore);

  return (
    <>
      {officeMode === "app" ? null : <h1>agent-office</h1>}
      {store !== null ? (
        <OfficeView
          store={store}
          mode={officeMode}
          {...(demoMode !== null ? { badge: DEMO_BADGE } : {})}
        />
      ) : null}
    </>
  );
}
