/** Task 7의 Electron preload가 이 모양을 그대로 구현한다. */
interface AgentOfficeBridge {
  readToken(): string;
  onVisibility(listener: (visible: boolean) => void): () => void;
}

interface Window {
  agentOffice?: AgentOfficeBridge;
}
