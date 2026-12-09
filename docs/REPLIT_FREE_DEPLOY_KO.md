# LANTERN : Roblox Live — Replit 무료 게시 준비

이 프로젝트에는 Replit에서 Node.js 웹 앱으로 열고 실행할 수 있도록 `.replit` 설정이 포함되어 있습니다.

## 무료 플랜 관련

Replit의 공개 가격 안내에는 Starter 무료 플랜에 라이브 프로젝트 1개 게시가 포함되어 있습니다. 다만 AI Free Mode 및 기타 기능에는 사용량 한도가 있으며, 게시 방식/리소스에 따라 현재 계정 화면에 별도 비용이 표시될 수 있습니다. 게시 확인 화면에서 반드시 **$0 / Free**인지 확인하고, 유료 옵션이나 결제 수단 추가를 선택하지 마세요.

## 준비된 파일

- `.replit`: Node.js 22, `npm start`, 포트 3000 설정
- `package.json`: Node.js 22.5 이상 요구
- `.gitignore`: `.env`, `.data`, `node_modules` 제외
- `.env.example`: Roblox OAuth 환경 변수 예시 (실제 키 없음)

## 게시 절차

1. Replit에 무료 Starter 계정으로 로그인합니다.
2. 새 App/Project에서 ZIP 업로드 또는 기존 프로젝트 가져오기를 선택합니다.
3. `LANTERN-Roblox-Live` 폴더의 파일을 프로젝트 루트에 가져옵니다. `.replit`, `package.json`, `server.js`, `public/`가 최상위에 있어야 합니다.
4. Replit이 패키지를 설치하도록 한 뒤 Run을 눌러 앱이 시작되는지 확인합니다.
5. Publish/Deploy 화면에서 무료 Starter에 포함된 게시 옵션이 실제로 **$0**인지 확인합니다. 가격이 표시되면 진행하지 마세요.
6. 게시 후 발급된 HTTPS 주소로 접속합니다.

## Roblox 로그인 설정

Roblox OAuth를 켜려면 Roblox Creator Hub에서 OAuth 앱을 등록하고, 게시 주소에 대한 Redirect URI를 등록해야 합니다. Replit의 Secrets/Environment Variables에 다음 값을 설정합니다.

- `NODE_ENV=production`
- `SESSION_SECRET` = 32자 이상의 강력한 임의 문자열
- `ROBLOX_CLIENT_ID` (필수)
- `ROBLOX_REDIRECT_URI=https://<게시주소>/auth/roblox/callback` (선택: 미설정 시 현재 사이트 주소에서 자동 계산)
- `ROBLOX_CLIENT_SECRET` (선택: 기밀 클라이언트로 설정한 경우에만 서버 비밀 변수로 입력)

비밀키를 코드, GitHub 공개 저장소, 채팅, 스크린샷에 붙여 넣지 마세요. Roblox OAuth 앱에도 동일한 Redirect URI를 등록해야 합니다.

## 무료 운영의 중요한 한계

- 무료 게시/AI 사용량은 계정 및 시점별 조건에 따릅니다. 모든 기능이 무제한 무료인 것은 아닙니다.
- 무료 런타임은 재시작될 수 있고 로컬 `.data`의 SQLite/업로드 영상은 영구 보존되지 않을 수 있습니다.
- 사이트 방송은 WebRTC P2P로 기본 시청자 3명입니다. 일부 네트워크에서는 TURN 중계가 필요하고, 중계 트래픽은 비용이 발생할 수 있습니다.
- OBS RTMP/HLS 경로는 별도의 MediaMTX 서버가 필요하며 Replit 무료 웹 배포에 포함되지 않습니다.
- 대규모 공개 서비스, 영구 영상 저장, 상시 방송, 대량 동시 시청은 완전 무료로 보장할 수 없습니다.

공식 안내: https://replit.com/pricing
Replit 설정 문서: https://docs.replit.com/ko/references/project-setup/configuration
