/** Task 7의 Electron preload가 이 모양을 그대로 구현한다. */
interface AgentOfficeBridge {
  readToken(): string;
  onVisibility(listener: (visible: boolean) => void): () => void;
}

interface Window {
  agentOffice?: AgentOfficeBridge;
}

/**
 * Window Controls Overlay — TS DOM lib에 아직 없는 실험적 API(Electron
 * `titleBarOverlay`가 구현). Ruling 24: `overlay-titlebar.ts`가 이 모양만 쓴다.
 */
interface WindowControlsOverlay extends EventTarget {
  readonly visible: boolean;
  getTitlebarAreaRect(): DOMRect;
}

interface Navigator {
  readonly windowControlsOverlay?: WindowControlsOverlay;
}
