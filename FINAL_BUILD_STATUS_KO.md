# LANTERN : Roblox Live — v0.8.0 빌드 상태

## 이번 업데이트

- Roblox 표시 이름과 @사용자 이름을 댓글 작성자 정보로 표시
- 댓글 좋아요/싫어요 및 계정별 반응 상태
- Moments 영상 좋아요 상태/개수 표시
- LANTERN 내부 크리에이터 팔로우, 팔로잉 목록, 채널 팔로워 수
- Server-Sent Events(SSE) 기반 실시간 라이브 채팅
- 기존 영상 업로드, 채널 공지, Roblox OAuth, WebRTC 방송, OBS/MediaMTX 연동 구성 유지

## 자동 점검

- `node --check server.js` 통과
- `node --check public/app.js` 통과
- 내장 SQLite로 전체 스키마 생성 및 팔로우 테이블 insert/query smoke test 통과
- ZIP 무결성 검사 통과

## 아직 실제 환경에서 확인할 사항

- npm 의존성 설치가 실행 환경에서 시간 초과되어 실제 Express 서버 통합 테스트는 미완료
- 사이트에 새 코드를 게시하고 Render 자동 배포를 실행하는 작업은 이 환경에서 GitHub 저장소에 쓸 수 있는 인증이 없어 미완료
- Render 환경 변수 목록에 `RTMP_SERVER_URL`, `HLS_BASE_URL`이 없어 OBS 외부 방송이 아직 비활성 상태
- 실제 SSE 동시 접속/브라우저 테스트는 아직 미완료
- 영상의 10초 업로드는 파일 크기 및 실제 업로드 대역폭에 따라 보장할 수 없음

## 배포 주의

이 소스 패키지를 만들었다고 GitHub 저장소나 Render의 공개 사이트가 자동 변경되지는 않습니다. GitHub `main`에 게시되면 기존 Render 서비스의 자동 배포가 이어지도록 구성되어 있습니다.

`.env`, `.data`, `node_modules`, 스트림 키 및 OAuth 비밀값은 패키지에서 제외합니다.
