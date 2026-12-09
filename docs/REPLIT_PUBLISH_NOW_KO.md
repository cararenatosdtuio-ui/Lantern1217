# LANTERN : Roblox Live — Replit 무료 공개 배포

## 무료 주소

Replit 공개 게시에서 앱 이름을 `lantern-roblox-live`로 선택하면 다음 주소를 요청할 수 있습니다.

`https://lantern-roblox-live.replit.app`

이 이름이 이미 사용 중이면 Replit이 허용하는 다른 이름을 선택해야 합니다. 실제 주소는 게시 화면에서 확정되므로, 아직 게시 전에는 이 주소가 발급되었다고 간주하지 마세요. Replit은 게시 앱에 `https://<subdomain>.replit.app` 형식의 무료 서브도메인과 TLS를 제공합니다.

## 게시 준비 파일

- `.replit`: Node.js 22 실행 및 `npm start` 게시 설정
- `package.json`: Node.js 22.5 이상 요구
- `server.js`: `PORT` 환경 변수를 사용하고 `0.0.0.0`에 바인딩
- `public/`: 홈, 개인정보 처리방침, 약관, 지원 페이지

## Replit에서 공개 게시

1. Replit Starter 계정에 로그인합니다.
2. 새 App/Project를 만들 때 **Import from ZIP**을 선택하고 이 프로젝트 ZIP을 업로드합니다. ZIP 내부에 `package.json`, `.replit`, `server.js`, `public/`가 루트에 있어야 합니다.
3. Replit이 Node.js 의존성을 설치하도록 하고 Run을 눌러 앱을 확인합니다.
4. `/api/health`를 열어 `ok: true` 응답을 확인합니다.
5. **Publish**에서 공개 앱을 선택합니다. 도메인은 `lantern-roblox-live`를 우선 시도합니다.
6. 게시 확인 화면에 표시되는 요금이 **$0 / Free**인지 확인한 뒤에만 Publish를 승인합니다. 결제 또는 유료 인스턴스가 표시되면 승인하지 마세요.
7. 게시가 완료되면 Replit이 표시하는 실제 HTTPS 주소를 복사합니다.

Replit의 현재 Starter 요금 안내는 라이브 프로젝트 1개 게시를 포함한다고 표시합니다. 사용량과 게시 화면은 계정·시점에 따라 달라질 수 있으므로, 최종 확인은 게시 승인 직전의 가격 표시를 기준으로 하세요.

## Roblox OAuth 공개 도메인 연결

게시가 완료된 뒤 실제 주소를 `SITE_URL`이라고 할 때 Redirect URI는 다음과 같습니다.

`SITE_URL/auth/roblox/callback`

예를 들어 실제 주소가 `https://lantern-roblox-live.replit.app`이면 Redirect URI는 `https://lantern-roblox-live.replit.app/auth/roblox/callback`입니다. 이 주소를 Roblox Creator Hub의 Redirect URL에도 정확히 동일하게 등록해야 합니다.

게시 환경에서 `ROBLOX_CLIENT_ID`를 Replit Secrets에 입력하면 Roblox 로그인을 활성화할 수 있습니다. 공개 PKCE 클라이언트는 Client Secret이 필요하지 않습니다. 운영 URL을 고정하려면 `BASE_URL`과 `ROBLOX_REDIRECT_URI`를 실제 HTTPS 주소로 설정합니다. 비밀키는 코드나 공개 ZIP/GitHub에 넣지 마세요.

## 공개 베타의 제한

- 무료 배포 리소스는 한도와 절전/재시작 정책이 적용될 수 있습니다. 무중단 방송 서버로 간주하지 마세요.
- 이 버전은 SQLite와 업로드 파일을 `.data/`에 저장합니다. 호스트가 재배포·재시작·저장소 초기화를 하면 데이터와 업로드 파일이 손실될 수 있습니다. 영구 저장이 필요한 정식 서비스로 운영하기 전에 관리형 DB와 객체 스토리지로 이전해야 합니다.
- 웹캠/화면 공유 라이브는 WebRTC P2P이고 기본 시청자 수는 3명입니다. 일부 네트워크에서는 TURN 중계가 필요합니다.
- OBS RTMP/HLS 송출은 MediaMTX 서버를 별도로 배포해야 하며 이 무료 웹 앱 게시 설정만으로는 실행되지 않습니다.
- MKV/AVI 등 변환에 FFmpeg가 필요한 파일은 Replit 런타임에 FFmpeg를 별도로 설치하지 않으면 변환되지 않습니다. OBS에서는 MP4 녹화 또는 Remux를 사용하세요.
- 개인정보 처리방침과 약관에는 실제 운영 주체 및 운영 제공업체 정보를 공개 전에 반영해야 합니다.

## ChatGPT에서 Replit 연결 후 자동 게시

Replit 앱을 ChatGPT에 연결하면 이 프로젝트 ZIP을 기반으로 Replit App을 만들고 게시 작업을 이어갈 수 있습니다. 연결은 계정 소유자가 승인해야 합니다. Replit Starter는 공개 앱만 이용할 수 있으며, 비공개 게시 옵션은 선택하지 마세요.
