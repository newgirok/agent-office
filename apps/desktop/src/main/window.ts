/**
 * 사무실 창과 보안 접착 — 3단계 설계 §3.2·§3.7. 판단은 순수 모듈(`app-security.ts`·
 * `window-state.ts`)에 두고, 여기서는 Electron에 잇기만 한다.
 */

import { BrowserWindow, app, type Session } from "electron";
import { VISIBILITY_CHANNEL } from "../ipc-channels.ts";
import {
  APP_PORT,
  APP_URL,
  CSP,
  WEB_PREFERENCES,
  isAppUrl,
} from "./app-security.ts";
import { MIN_SIZE, type WindowState } from "./window-state.ts";

const SAVE_DEBOUNCE_MS = 500;

/**
 * 모든 webContents에: 새 창 거부, 앱 주소 밖 이동·리다이렉트 막기(모든 프레임, `about:blank`
 * 포함). 세션에: 권한 요청·확인 모두 거부, 맞춤법 검사 끔(사전을 바깥에서 받지 않게 — S7),
 * 응답마다 CSP 헤더. `app.whenReady()` 뒤 한 번 부른다.
 */
export function installAppGuards(session: Session): void {
  const blockOutside = (event: { url: string; preventDefault(): void }) => {
    if (!isAppUrl(event.url, APP_PORT)) {
      event.preventDefault();
    }
  };
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", blockOutside);
    contents.on("will-frame-navigate", blockOutside);
    contents.on("will-redirect", blockOutside);
    // `about:blank`은 렌더러 안에서 바로 끝나 위 이벤트가 오지 않는다 — 최상위 프레임이 앱
    // 주소 밖에 닿으면 앱 주소로 되돌린다.
    contents.on("did-navigate", (_event, url) => {
      if (!isAppUrl(url, APP_PORT)) {
        contents.loadURL(APP_URL).catch(() => {});
      }
    });
    contents.on("will-attach-webview", (event) => {
      event.preventDefault();
    });
  });

  session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  session.setPermissionCheckHandler(() => false);
  session.setSpellCheckerEnabled(false);
  session.setSpellCheckerLanguages([]);

  // 서버가 이미 보낸 CSP(`frame-ancestors 'none'`)는 지우지 않고 우리 정책을 하나 더한다 —
  // 여러 정책은 모두 지켜진다(교집합).
  session.webRequest.onHeadersReceived((details, callback) => {
    const headers: Record<string, string[]> = {};
    const policies: string[] = [];
    for (const [name, values] of Object.entries(
      details.responseHeaders ?? {},
    )) {
      if (name.toLowerCase() === "content-security-policy") {
        policies.push(...values);
      } else {
        headers[name] = values;
      }
    }
    headers["Content-Security-Policy"] = [...policies, CSP];
    callback({ responseHeaders: headers });
  });
}

/**
 * 테두리 없는 사무실 창. 처음엔 숨겨 두고(`show: false`) 부르는 쪽이 그린 뒤 보인다.
 * 닫기는 숨기기 — `isQuitting()`이 true일 때(끝내기)만 진짜로 닫힌다. 숨김·보임은 화면에
 * 알려 그리기 루프를 멈추게 하고, 이동·크기 바뀜은 모아서 `saveState`로 넘긴다.
 */
export function createOfficeWindow(options: {
  bounds: WindowState;
  preloadPath: string;
  isQuitting: () => boolean;
  saveState: (state: WindowState) => void;
}): BrowserWindow {
  const { bounds } = options;
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    frame: false,
    // 창 전체가 끌기 영역이라 두 번 클릭이 최대화로 이어진다 — 최대화·전체 화면을 끈다.
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: "에이전트 사무실",
    webPreferences: { ...WEB_PREFERENCES, preload: options.preloadPath },
  });
  if (bounds.alwaysOnTop) {
    // Windows에서 `floating`은 테두리 없는 창에서 버그(electron#18933).
    win.setAlwaysOnTop(true, "screen-saver");
  }

  const sendVisibility = (visible: boolean): void => {
    if (!win.webContents.isDestroyed()) {
      win.webContents.send(VISIBILITY_CHANNEL, visible);
    }
  };
  win.on("show", () => sendVisibility(true));
  win.on("restore", () => sendVisibility(true));
  win.on("hide", () => sendVisibility(false));
  win.on("minimize", () => sendVisibility(false));

  const currentState = (): WindowState => ({
    ...win.getNormalBounds(),
    alwaysOnTop: win.isAlwaysOnTop(),
  });
  let saveTimer: NodeJS.Timeout | undefined;
  const scheduleSave = (): void => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!win.isDestroyed()) {
        options.saveState(currentState());
      }
    }, SAVE_DEBOUNCE_MS);
  };
  win.on("moved", scheduleSave);
  win.on("resized", scheduleSave);
  // Windows 종료·로그오프 — `before-quit`이 오지 않을 수 있어(Electron 문서) 디바운스 중이던
  // 값을 바로 저장해 둔다(win32 전용 이벤트, 다른 OS에서는 오지 않는다).
  win.on("session-end", () => {
    clearTimeout(saveTimer);
    options.saveState(currentState());
  });
  win.on("close", (event) => {
    if (options.isQuitting()) {
      // 끝낼 때는 기다리지 않고 바로 저장한다(디바운스 중이던 값 포함).
      clearTimeout(saveTimer);
      options.saveState(currentState());
      return;
    }
    event.preventDefault();
    win.hide();
  });

  return win;
}
