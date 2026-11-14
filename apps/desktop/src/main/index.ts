/**
 * 앱 수명주기 접착 — 3단계 설계 §3.1~§3.4·§3.7. 단위 테스트 없음(판단은 순수 모듈에).
 *
 * 순서: 단일 인스턴스 → 읽기 토큰(메모리에만) → 서버가 **완전히 듣기 시작한 뒤** 창을 만들어
 * 앱 주소를 연다(먼저 열면 연결 실패가 보인다).
 */

import {
  BrowserWindow,
  Menu,
  app,
  ipcMain,
  screen,
  session,
  type Tray,
} from "electron";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { agentOfficeHome } from "@agent-office/server/token";
import { createReadToken } from "@agent-office/server/read-token";
import { READ_TOKEN_CHANNEL } from "../ipc-channels.ts";
import {
  APP_PORT,
  APP_URL,
  isAppUrl,
  isRemoteDebuggingRequested,
} from "./app-security.ts";
import { readJsonFile, writeJsonFileAtomic } from "./json-file.ts";
import { parseSettings, type Settings } from "./settings.ts";
import { startEmbeddedServer } from "./server-host.ts";
import { createAgentOfficeTray } from "./tray.ts";
import { startNotifier } from "./notifier.ts";
import { createOfficeWindow, installAppGuards } from "./window.ts";
import {
  parseWindowState,
  restoreBounds,
  type WindowState,
} from "./window-state.ts";

const APP_ID = "com.agent-office.app";

// 개발 확인 때만: 사용자의 실제 설정 폴더 대신 임시 폴더를 쓰게 한다(설치판은 무시).
const devUserDataDir = process.env.AGENT_OFFICE_USER_DATA_DIR;
if (!app.isPackaged && devUserDataDir) {
  app.setPath("userData", resolve(devUserDataDir));
}

app.setAppUserModelId(APP_ID);
app.enableSandbox();

let quitting = false;
let officeWindow: BrowserWindow | null = null;
// Electron Tray는 참조가 없어지면(가비지 컬렉션) 트레이 아이콘이 사라진다 — 계속 들고 있는다.
let officeTray: Tray | null = null;
app.on("before-quit", () => {
  officeTray?.destroy();
});

function windowStatePath(): string {
  return join(app.getPath("userData"), "window-state.json");
}

function settingsPath(): string {
  return join(app.getPath("userData"), "settings.json");
}

function saveWindowStateFile(state: WindowState): void {
  try {
    writeJsonFileAtomic(windowStatePath(), state);
  } catch {
    console.error("창 위치를 저장하지 못했어요");
  }
}

function saveSettingsFile(settings: Settings): void {
  try {
    writeJsonFileAtomic(settingsPath(), settings);
  } catch {
    console.error("설정을 저장하지 못했어요");
  }
}

function showOfficeWindow(): void {
  if (officeWindow === null) {
    return;
  }
  if (officeWindow.isMinimized()) {
    officeWindow.restore();
  }
  officeWindow.show();
  officeWindow.focus();
}

/** 트레이 왼쪽 클릭 — 보이면 숨기고, 숨겨졌거나 최소화됐으면 보인다(토글). */
function toggleOfficeWindow(): void {
  if (officeWindow === null) {
    return;
  }
  if (officeWindow.isVisible() && !officeWindow.isMinimized()) {
    officeWindow.hide();
  } else {
    showOfficeWindow();
  }
}

/** 화면 파일 위치 — 설치판은 `resources/web`, 개발은 `apps/web/dist`(먼저 web build). */
function staticDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, "web")
    : resolve(app.getAppPath(), "..", "web", "dist");
}

function initialBounds(): WindowState {
  const saved = parseWindowState(readJsonFile(windowStatePath()));
  const displays = screen.getAllDisplays().map((display) => display.bounds);
  const { workArea, scaleFactor } = screen.getPrimaryDisplay();
  return restoreBounds(saved, displays, { workArea, scaleFactor });
}

async function start(): Promise<void> {
  await app.whenReady();
  Menu.setApplicationMenu(null);

  const readToken = createReadToken();
  // 보낸 프레임이 앱 주소의 최상위 프레임일 때만 토큰을 준다 — 하위 프레임·다른 주소는 빈 값.
  ipcMain.on(READ_TOKEN_CHANNEL, (event) => {
    const frame = event.senderFrame;
    const trusted =
      frame !== null && frame.parent === null && isAppUrl(frame.url, APP_PORT);
    event.returnValue = trusted ? readToken : "";
  });

  installAppGuards(session.defaultSession);

  const { state, running } = await startEmbeddedServer({
    port: APP_PORT,
    staticDir: staticDir(),
    readToken,
    tokenHome: agentOfficeHome(process.env, homedir()),
  });
  const initialSettings = parseSettings(readJsonFile(settingsPath()));

  if (running === null) {
    // 조용히 죽지 않는다 — 트레이를 오류 상태로 띄워 두고 "끝내기"로만 끝낸다.
    console.error(
      state.kind === "failed"
        ? state.message
        : `${state.port} 포트를 다른 프로그램이 쓰고 있어요`,
    );
    officeTray = createAgentOfficeTray({
      server: state,
      running: null,
      window: null,
      initialSettings,
      toggleWindow: toggleOfficeWindow,
      openWindow: showOfficeWindow,
      quit: () => app.quit(),
      saveSettings: saveSettingsFile,
      saveWindowState: saveWindowStateFile,
    });
    return;
  }

  app.on("before-quit", () => {
    quitting = true;
  });
  app.on("will-quit", () => {
    void running.close();
  });

  officeWindow = createOfficeWindow({
    bounds: initialBounds(),
    preloadPath: join(__dirname, "../preload/index.js"),
    isQuitting: () => quitting,
    saveState: saveWindowStateFile,
  });
  officeTray = createAgentOfficeTray({
    server: state,
    running,
    window: officeWindow,
    initialSettings,
    toggleWindow: toggleOfficeWindow,
    openWindow: showOfficeWindow,
    quit: () => app.quit(),
    saveSettings: saveSettingsFile,
    saveWindowState: saveWindowStateFile,
  });
  startNotifier({
    running,
    readSettings: () => parseSettings(readJsonFile(settingsPath())),
    showWindow: showOfficeWindow,
  });
  officeWindow.once("ready-to-show", showOfficeWindow);
  await officeWindow.loadURL(APP_URL);
}

// 설치판은 원격 디버깅(CDP)을 받지 않는다 — 다른 프로그램이 렌더러에서 readToken()을
// 부를 수 있어서. 창·서버를 만들기 전에 끝낸다.
if (
  app.isPackaged &&
  isRemoteDebuggingRequested((name) => app.commandLine.hasSwitch(name))
) {
  console.error("원격 디버깅 스위치가 있어 시작하지 않아요");
  app.exit(1);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showOfficeWindow);
  start().catch(() => {
    console.error("앱을 시작하지 못했어요");
    app.quit();
  });
}
