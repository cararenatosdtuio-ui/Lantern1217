# LANTERN v1.8.0 — 자체 무료 TURN

OBS 없이 웹사이트에서 Roblox 게임 창을 공유하는 WebRTC 방송에, 방송자 Windows PC의 Coturn TURN 릴레이를 연결하는 버전입니다.

1. Windows 11에 Docker Desktop 설치
2. `START_LANTERN_TURN_SERVER.bat` 실행
3. 생성된 `.env.turn.render`를 Render 서비스 Environment에서 가져오기
4. Render v1.8.0 배포가 LIVE가 되면 공유기 포트포워딩 설정
5. 방송자 PC에서 TURN 실행 창을 계속 유지

자세한 절차 및 네트워크 제한은 `docs/SELF_HOSTED_TURN_KO.md`를 참조하세요.
