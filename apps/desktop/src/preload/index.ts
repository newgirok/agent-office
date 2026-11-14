/**
 * 화면 브리지 — 3단계 설계 §3.4. `window.agentOffice`에 **함수만** 둔다(web의
 * `AgentOfficeBridge` 모양 그대로). 토큰은 변수로 `window`에 두지 않고 부를 때마다 main에
 * 묻는다 — main은 보낸 프레임이 앱 주소의 최상위 프레임일 때만 값을 준다. 토큰을 시작
 * 인자(`additionalArguments`)로 넘기지 않는다(프로세스 명령줄은 다른 프로그램이 읽을 수 있다).
 */

import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { READ_TOKEN_CHANNEL, VISIBILITY_CHANNEL } from "../ipc-channels.ts";

contextBridge.exposeInMainWorld("agentOffice", {
  readToken: (): string => {
    const token: unknown = ipcRenderer.sendSync(READ_TOKEN_CHANNEL);
    return typeof token === "string" ? token : "";
  },
  onVisibility: (listener: (visible: boolean) => void): (() => void) => {
    const handler = (_event: IpcRendererEvent, visible: unknown): void => {
      if (typeof visible === "boolean") {
        listener(visible);
      }
    };
    ipcRenderer.on(VISIBILITY_CHANNEL, handler);
    return () => {
      ipcRenderer.removeListener(VISIBILITY_CHANNEL, handler);
    };
  },
});
