/**
 * 트레이 접착 — 3단계 설계 §3.6·§3.7. 단위 테스트 없음(판단은 순수 모듈
 * `tray-state.ts`·`tray-icons.ts`에, 여기는 Electron Tray·Menu·설정 저장에 잇기만 한다).
 *
 * 서버가 떠 있으면 `running.subscribe`로 상태가 바뀔 때만(= `nextTrayDisplay`가 null이
 * 아닐 때만) 아이콘·툴팁을 다시 그린다. 서버가 못 떴으면(`window`도 없음) 아이콘은 한 번
 * error로 고정되고, 메뉴에서 "다시 시도"·"끝내기"만 뜻이 있다.
 *
 * 설정은 여기 하나만 들고 있다 — 알림도 `currentSettings()`로 같은 값을 읽는다(저장이 실패해도
 * 메뉴와 알림이 어긋나지 않게).
 */

import {
  Menu,
  Tray,
  app,
  nativeImage,
  type BrowserWindow,
  type MenuItemConstructorOptions,
  type NativeImage,
} from "electron";
import type { RunningServer } from "@agent-office/server";
import type { AgentView } from "@agent-office/shared";
import type { ServerHostState } from "./server-host.ts";
import type { Settings } from "./settings.ts";
import { trayIconRgba } from "./tray-icons.ts";
import {
  nextTrayDisplay,
  type TrayDisplay,
  type TrayState,
} from "./tray-state.ts";
import type { WindowState } from "./window-state.ts";

export interface TrayOptions {
  server: ServerHostState;
  running: RunningServer | null;
  window: BrowserWindow | null;
  initialSettings: Settings;
  toggleWindow: () => void;
  openWindow: () => void;
  quit: () => void;
  /** 서버가 못 떴을 때 "다시 시도" — 앱을 다시 띄운다. */
  retry: () => void;
  saveSettings: (settings: Settings) => void;
  saveWindowState: (state: WindowState) => void;
}

function windowStateSnapshot(win: BrowserWindow): WindowState {
  return { ...win.getNormalBounds(), alwaysOnTop: win.isAlwaysOnTop() };
}

/** RGBA(우리 순수 모듈) → Electron 비트맵이 바라는 BGRA. */
function toBgraBuffer(data: Uint8ClampedArray): Buffer {
  const buffer = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    buffer[i] = data[i + 2] ?? 0;
    buffer[i + 1] = data[i + 1] ?? 0;
    buffer[i + 2] = data[i] ?? 0;
    buffer[i + 3] = data[i + 3] ?? 0;
  }
  return buffer;
}

function buildTrayImage(state: TrayState): NativeImage {
  const small = trayIconRgba(state, 16);
  const image = nativeImage.createFromBitmap(toBgraBuffer(small.data), {
    width: small.width,
    height: small.height,
  });
  const large = trayIconRgba(state, 32);
  image.addRepresentation({
    scaleFactor: 2,
    width: large.width,
    height: large.height,
    buffer: toBgraBuffer(large.data),
  });
  return image;
}

export interface AgentOfficeTray {
  tray: Tray;
  /** 메뉴가 들고 있는 지금 설정(파일을 다시 읽지 않음). */
  currentSettings: () => Settings;
}

export function createAgentOfficeTray(options: TrayOptions): AgentOfficeTray {
  const tray = new Tray(buildTrayImage("none"));
  let settings = options.initialSettings;
  let display: TrayDisplay | null = null;

  function applyAgents(agents: readonly AgentView[]): void {
    const next = nextTrayDisplay(display, agents, options.server);
    if (next === null) {
      return;
    }
    display = next;
    tray.setImage(buildTrayImage(next.state));
    tray.setToolTip(next.tooltip);
  }

  function refreshMenu(): void {
    tray.setContextMenu(Menu.buildFromTemplate(buildTemplate()));
  }

  function updateSettings(next: Settings): void {
    settings = next;
    options.saveSettings(next);
    refreshMenu();
  }

  function buildTemplate(): MenuItemConstructorOptions[] {
    const { window } = options;
    return [
      {
        label: "창 열기",
        enabled: window !== null,
        click: () => options.openWindow(),
      },
      { type: "separator" },
      {
        label: "항상 위",
        type: "checkbox",
        enabled: window !== null,
        checked: window?.isAlwaysOnTop() ?? false,
        click: () => {
          if (window === null) {
            return;
          }
          window.setAlwaysOnTop(!window.isAlwaysOnTop(), "screen-saver");
          options.saveWindowState(windowStateSnapshot(window));
          refreshMenu();
        },
      },
      {
        label: "기다림 알림",
        type: "checkbox",
        checked: settings.notifyWaiting,
        click: () =>
          updateSettings({
            ...settings,
            notifyWaiting: !settings.notifyWaiting,
          }),
      },
      {
        label: "끝남 알림",
        type: "checkbox",
        checked: settings.notifyDone,
        click: () =>
          updateSettings({ ...settings, notifyDone: !settings.notifyDone }),
      },
      {
        label: "로그인 시 시작",
        type: "checkbox",
        checked: settings.openAtLogin,
        click: () => {
          const next = { ...settings, openAtLogin: !settings.openAtLogin };
          app.setLoginItemSettings({ openAtLogin: next.openAtLogin });
          updateSettings(next);
        },
      },
      { type: "separator" },
      ...retryItems(),
      { label: "끝내기", click: () => options.quit() },
    ];
  }

  function retryItems(): MenuItemConstructorOptions[] {
    return options.server.kind === "running"
      ? []
      : [{ label: "다시 시도", click: () => options.retry() }];
  }

  tray.on("click", () => options.toggleWindow());
  refreshMenu();

  if (options.running !== null) {
    options.running.subscribe(applyAgents);
  } else {
    applyAgents([]);
  }

  return { tray, currentSettings: () => settings };
}
