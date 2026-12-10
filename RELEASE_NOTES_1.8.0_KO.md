# LANTERN : Roblox Live v1.8.0

## 자체 무료 TURN 서버 지원

- Windows 11 방송자 PC에서 Coturn을 직접 실행하는 Docker Compose 구성 추가
- LANTERN 서버가 현재 TURN 공인 IPv4를 보안 헤더로 등록받는 내부 API 추가
- TURN REST API 방식의 1시간 만료 HMAC-SHA1 자격증명 발급
- 공인 IP 자동 감지 및 3분 간격 자동 재등록 스크립트 추가
- Windows 방화벽 인바운드 규칙 자동 구성
- TURN 포트 범위 제한: UDP 49160–49200
- `.env.turn`, `.env.turn.render`, 생성된 Coturn 설정 파일을 Git 업로드에서 제외
- OBS 및 RTMP 없이 브라우저 화면 공유(WebRTC) 사용 유지

## 제한 및 테스트

- JavaScript 구문 검사 및 구성 파일 검사를 수행했습니다.
- Coturn 컨테이너의 실제 실행과 외부 네트워크 TURN 연결은 사용자 PC의 Docker 설치, 공유기 포트포워딩, CGNAT 여부에 따라 달라지므로 여기서 실기기 검증 완료로 표시하지 않습니다.
- Render 환경 변수 `TURN_SHARED_SECRET` 등록과 공유기 포트포워딩이 필요합니다.
