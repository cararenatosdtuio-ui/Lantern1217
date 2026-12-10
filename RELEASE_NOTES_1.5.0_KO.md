# LANTERN : Roblox Live v1.5.0 — OBS 방송 전환

- 새 라이브 방송 생성 방식을 OBS Studio RTMP로 전환했습니다.
- 방송별 스트림 키를 발급하고 재발급할 수 있습니다. 기존 키는 재발급 즉시 무효화됩니다.
- MediaMTX의 HTTP 인증 요청을 LANTERN API에서 검증하고, OBS 송출 성공 시 LIVE 상태로 변경합니다.
- HLS 재생 URL을 라이브 목록에 포함하고 Hls.js를 이용해 Chrome/Edge에서 재생합니다. Safari는 네이티브 HLS를 사용합니다.
- 시청자 채팅은 HLS 영상 위에 실시간 말풍선으로 표시됩니다.
- Windows PC 또는 공개 VPS에서 실행할 MediaMTX 구성, Windows 시작 BAT, HLS 터널, VPS Caddy 구성을 다시 포함했습니다.

## 반드시 알아둘 배포 조건

Render 웹 서비스는 OBS RTMP TCP 1935 수신기가 아닙니다. 공개 MediaMTX 서버를 별도로 실행한 뒤 Render 환경 변수 `RTMP_SERVER_URL`과 `HLS_BASE_URL`을 설정해야 실제 송출 및 시청이 가능합니다. Roblox OAuth 앱 승인 자체는 RTMP 서버를 만들어 주지 않습니다.

## 점검

`npm run check`로 서버와 브라우저 JavaScript 구문을 검사합니다. 실제 외부 OBS 송출은 MediaMTX 공개 주소, 방화벽/포트포워딩, HTTPS HLS 엔드포인트를 구성한 후 기기에서 테스트해야 합니다.
