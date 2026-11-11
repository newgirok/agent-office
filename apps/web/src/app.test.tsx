import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { App } from "./app.tsx";

it("renders the app title", () => {
  expect(renderToStaticMarkup(<App />)).toContain("agent-office");
});
