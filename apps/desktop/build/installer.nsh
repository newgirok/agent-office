; electron-builder NSIS include (nsis.include) - 3단계 최종 리뷰 Ruling 21.
; 제거할 때 "로그인 시 시작" 값을 지운다. Electron app.setLoginItemSettings는 HKCU Run에
; AppUserModelId(= appId, NSIS define APP_ID) 이름으로 값을 쓰고, 작업 관리자 사용 여부는
; StartupApproved\Run의 같은 이름 값에 둔다. 둘 다 지운다.
; 업데이트(새 설치 파일이 옛 제거기를 --updated로 부름) 때는 지우지 않는다 - 켜 둔 설정이
; 업데이트로 꺼지지 않게.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
  ${endIf}
!macroend
