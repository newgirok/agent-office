// Windows에서 자식 프로세스 트리를 끝내는 명령 — 리뷰 1(fix round 1).
//
// `shell: true`로 띄운 자식(cmd.exe)에 `child.kill(signal)`을 보내면 그 자식만 끝나고
// pnpm→turbo→vite/서버 손자는 그대로 남아 포트를 쥔다. `taskkill /t`가 트리 전체를,
// `/f`가 강제 종료를 뜻한다. 순수 함수로 떼어 실제로 실행하지 않고 테스트한다.
export function windowsKillTreeCommand(pid) {
  return { command: "taskkill", args: ["/pid", String(pid), "/t", "/f"] };
}
