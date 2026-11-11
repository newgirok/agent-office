import type React from "react";
import { EventListErrorBoundary } from "./features/event-list/event-list-error-boundary.tsx";
import { EventList } from "./features/event-list/event-list.tsx";
import {
  createOfficeStore,
  type OfficeStore,
} from "./lib/office/office-store.ts";

const defaultStore: OfficeStore = createOfficeStore({
  url: `ws://127.0.0.1:${__AGENT_OFFICE_SERVER_PORT__}/ws`,
});

export function App(props: { store?: OfficeStore } = {}): React.JSX.Element {
  const store = props.store ?? defaultStore;
  return (
    <>
      <h1>agent-office</h1>
      <EventListErrorBoundary>
        <EventList store={store} />
      </EventListErrorBoundary>
    </>
  );
}
