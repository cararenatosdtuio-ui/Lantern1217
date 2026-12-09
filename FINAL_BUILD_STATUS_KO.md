# LANTERN : Roblox Live — v0.7.0 최종 후보 빌드 상태

## 포함된 기능

- Roblox OAuth 로그인 및 크리에이터 채널
- 홈/검색/라이브/Moments 탐색 UI
- 기기 동영상 파일 업로드 및 30분 길이 제한
- Moments 좋아요와 댓글
- 상단 만들기 메뉴: 영상 업로드 / 채널 공지 / 라이브 설정 및 시작
- 채널 공지 작성 및 삭제
- 브라우저 WebRTC 방송
- OBS RTMP → MediaMTX → HLS 경로
- Roblox 공개 팔로워 100명 이상 라이브 서버 측 제한
- 신고/관리 API 및 Roblox 게임용 Lua 예제
- Windows PC MediaMTX 시작/중지 및 HTTPS 터널 안내

## 이 패키지에서 확인한 항목

- `server.js` JavaScript 구문 검사 통과
- `public/app.js` JavaScript 구문 검사 통과
- ZIP 내부 파일 목록 및 비밀 환경 파일 제외 여부 확인

## 아직 실제 환경에서 확인해야 하는 항목

- 실제 Roblox 계정 OAuth 로그인/로그아웃 및 앱 심사 승인 상태
- 실제 영상 업로드, 변환, 재생 및 파일 저장 지속성
- 실제 OBS 송출, MediaMTX 인증, HLS 외부 시청
- 공유기/통신사 환경에 따른 네트워크 연결 및 장시간 방송 안정성
- Render에 새 커밋을 게시하고 배포가 Live 상태가 되는지

## 배포 상태

이 ZIP을 생성했다고 GitHub 저장소나 Render 서비스가 자동으로 변경되는 것은 아닙니다. GitHub 게시 스크립트 `PUBLISH_TO_GITHUB.bat`을 실행하면 사용자의 GitHub 인증을 거쳐 `main`에 게시하도록 준비되어 있습니다. 게시 후 Render 자동 배포 상태를 확인해야 합니다.

`.env`, `.data`, `node_modules`, 스트림 키 및 OAuth 비밀값은 ZIP에 포함하지 않습니다. 실제 비밀값을 GitHub에 올리지 마세요.
