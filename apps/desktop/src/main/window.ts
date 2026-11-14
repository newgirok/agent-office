/**
 * 사무실 창과 보안 접착 — 3단계 설계 §3.2·§3.7. 판단은 순수 모듈(`app-security.ts`·
 * `window-state.ts`)에 두고, 여기서는 Electron에 잇기만 한다.
 */

import { BrowserWindow, app, type Rectangle, type Session } from "electron";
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
 * Windows 기본 창 버튼(Window Controls Overlay) 색 — 사무실 윗벽과 어울리게. 실제 벽 그림의
 * 팔레트(`apps/web/src/lib/render/sprites/palette.ts`)에서 두 값을 그대로 가져왔다(web 코드를
 * main에 번들하지 않으려고 복사해 둔 값 — `window-scale-seam.test.ts`와 같은 이유).
 * `color`는 벽 맨 위 몰딩(차콜, 팔레트 `X`), `symbolColor`는 벽지(크림, 팔레트 `C`) —
 * `apps/web/src/lib/render/sprites/office/floor-wall.ts`의 `wall()`이 맨 위 두 줄을 몰딩으로
 * 그린다. 투명(`#00000000`)도 Electron 45에서 되긴 하지만(scratchpad로 확인), 오버레이가 덮는
 * 높이가 벽의 여러 색 띠에 걸쳐 있어 버튼 기호 대비가 흔들릴 수 있어 — 뒤에 뭐가 있든 한결같이
 * 보이는 불투명을 썼다.
 */
export const TITLE_BAR_OVERLAY = {
  color: "#3a3745",
  symbolColor: "#f1e4c8",
  height: 28,
} as const;

// 최소화 중에는 내용 영역이 작업 표시줄 아이콘 자리라 믿을 수 없다 — 마지막으로 본 값을 쓴다.
const lastContentBounds = new WeakMap<BrowserWindow, Rectangle>();

/**
 * 저장할 창 상태 — **내용 영역**(`getContentBounds`) 기준(Ruling 22). 분수 배율(125%·150%)에서
 * 테두리 없는 창은 `getBounds`·`getNormalBounds`가 내용보다 1~2px 크고, 만들 때 준
 * width·height보다 크게 만들어진다 — 그 값을 저장해 다시 주면 열 때마다 창이 커졌다. 복원은
 * `createOfficeWindow`가 `setContentBounds`로 같은 기준에 맞춘다.
 */
export function officeWindowState(win: BrowserWindow): WindowState {
  const minimized = win.isMinimized();
  const bounds = minimized
    ? (lastContentBounds.get(win) ?? win.getContentBounds())
    : win.getContentBounds();
  if (!minimized) {
    lastContentBounds.set(win, bounds);
  }
  return { ...bounds, alwaysOnTop: win.isAlwaysOnTop() };
}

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
 *
 * `titleBarStyle: "hidden"` + `titleBarOverlay`(Electron 공식 Custom Title Bar 문서)로
 * Windows가 최소화·닫기 버튼을 창 오른쪽 위에 직접 그린다(`frame: false`는 쓰지 않음 —
 * `hidden`이 이미 "테두리 없고 내용이 창 전체"를 뜻하고, `frame: false`를 같이 주면 그 테두리
 * 없는 창에는 덧그릴 자리 자체가 없어져 오버레이가 꺼진다). 창 전체 끌기(`-webkit-app-region:
 * drag`)는 그대로 — 오버레이 버튼 영역은 Windows가 클릭을 가로챈다.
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
    titleBarStyle: "hidden",
    titleBarOverlay: TITLE_BAR_OVERLAY,
    // 창 전체가 끌기 영역이라 두 번 클릭이 최대화로 이어진다 — 최대화·전체 화면을 끈다.
    // (최대화를 끄면 오버레이에 최대화 버튼 자리 자체가 생기지 않는다 — scratchpad로 확인.)
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: "에이전트 사무실",
    webPreferences: { ...WEB_PREFERENCES, preload: options.preloadPath },
  });
  // 만들 때 준 width·height는 분수 배율에서 요청보다 크게 잡힌다 — 내용 영역을 저장값 그대로.
  win.setContentBounds({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  });
  lastContentBounds.set(win, win.getContentBounds());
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

  const currentState = (): WindowState => officeWindowState(win);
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
