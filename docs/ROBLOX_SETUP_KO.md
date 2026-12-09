# Roblox 연동 설정 안내

## 먼저 알아둘 점

LANTERN의 Roblox 로그인은 Roblox OAuth 2.0 앱 등록이 있어야 작동합니다. 앱 등록은 본인 개인 계정 또는 본인이 소유한 그룹에서만 할 수 있으므로, 개발 도구가 사용자의 Roblox 계정에 대신 들어가 앱을 만들거나 Client ID를 발급받을 수는 없습니다. Roblox는 OAuth 앱 등록/게시자에게 계정 ID 인증을 요구합니다.

공식 안내: [OAuth 앱 등록](https://create.roblox.com/docs/ko-kr/cloud/auth/oauth2-registration), [OAuth 구현](https://create.roblox.com/docs/ko-kr/cloud/auth/oauth2-develop)

## Creator Hub에서 한 번만 등록하기

1. [Roblox Creator Hub OAuth 2.0 Apps](https://create.roblox.com/dashboard/credentials?activeTab=OAuthTab)를 엽니다.
2. **Create App**을 선택하고 앱 이름을 `LANTERN : Roblox Live`로 입력합니다.
3. 앱의 목적에 맞는 **Account Linking Tools** 카테고리를 선택하고, 최소 권한인 `openid` 및 `profile`을 설정합니다. `profile`에는 `openid`도 필요합니다.
4. **Redirect URL**에 아래 URL을 정확히 등록합니다. 로컬 테스트 주소는 다음과 같습니다.

   `http://localhost:3000/auth/roblox/callback`

   배포된 사이트는 `https://실제-사이트-도메인/auth/roblox/callback` 형식으로 추가합니다.

5. 등록 후 발급되는 **Client ID**를 복사합니다.

## Client Secret이 꼭 필요한가요?

이 프로젝트는 Authorization Code + PKCE(S256)를 사용합니다. Roblox 공식 문서는 공개 클라이언트에서 PKCE를 필수로 하며, PKCE 토큰 교환에는 `client_id`와 `code_verifier`를 사용하고 `client_secret`은 생략할 수 있다고 설명합니다. 따라서 현재 구현은 **ROBLOX_CLIENT_ID만 필수**이며, `ROBLOX_CLIENT_SECRET`은 기밀 클라이언트 모드에서만 선택적으로 사용합니다.

Client Secret을 쓰는 경우 절대로 브라우저 코드, Git 저장소, 공개 채팅, 스크린샷에 넣지 마세요. 호스팅 서비스의 서버 환경 변수에만 저장하세요.

## Windows 로컬 실행

프로젝트 폴더의 `.env.example`을 복사해 `.env`로 이름을 바꾼 다음 다음 값만 입력해도 됩니다.

- `ROBLOX_CLIENT_ID=Creator Hub에서 발급받은 ID`
- `ROBLOX_REDIRECT_URI=http://localhost:3000/auth/roblox/callback` (생략 시 BASE_URL 또는 현재 호스트에서 자동 계산)
- `SESSION_SECRET=32자 이상의 임의 문자열`

서버를 재시작한 뒤 Roblox 로그인을 시도합니다.

## 공개 서비스로 출시할 때

Roblox OAuth 앱은 처음에 비공개 모드로 생성되어 테스트 사용자 수 제한이 적용될 수 있습니다. 더 많은 사용자가 이용하려면 Creator Hub에서 검토 및 공개 게시 절차를 진행해야 합니다. Roblox 문서는 공개 게시를 위해 앱 설명, 썸네일, HTTPS Privacy Terms URL / Terms of Service URL, 1분 이내의 데모 비디오, 권한 사용 정당화 등을 요구합니다. 검토 제출과 승인은 앱 소유자가 직접 진행해야 합니다.

## Roblox 경험 및 기타 연동

이 프로젝트는 별도 Roblox 경험(Place/Universe)이 필요합니다.

- 경험을 생성하고 소유자/그룹 권한을 확인합니다.
- `roblox/ServerScriptService/LanternLiveRobuxTransfers.server.lua`를 서버 Script로 추가합니다.
- `roblox/StarterPlayerScripts/LanternLiveRobuxPanel.client.lua`를 LocalScript로 추가합니다.
- DataStore를 쓰도록 경험의 API Services 설정을 확인합니다.
- 먼저 테스트 경험에서 송금 요청과 영수증 처리, 플레이어가 나간 경우의 재전달을 검증합니다.

## 팔로우 연동

- OAuth 로그인으로 안정적인 사용자 키인 Roblox `sub`(User ID)를 받습니다.
- 사용자의 이름은 변경될 수 있으므로 ID를 기본 키로 사용합니다.
- 공개 followers count 조회가 실패하면 `—`로 표시합니다.
- 실제 사람 팔로우는 Roblox 공식 프로필로 연결합니다. 사이트가 `.ROBLOSECURITY` 쿠키를 요구하거나 저장하면 안 됩니다.

## Moments Captures

- `LanternMomentsCapture.client.lua`를 StarterPlayerScripts에 넣으면 경험 내 촬영 UI가 만들어집니다.
- Roblox CaptureService로 최대 30초 클립을 녹화하고 사용자가 Roblox Captures 갤러리에 저장하도록 요청합니다.
- 사용자가 Roblox 메뉴의 Captures에서 영상을 기기에 저장한 뒤 LANTERN LIVE 웹사이트에 직접 업로드합니다.
- CaptureService는 캡처 관련 Capability/정책 및 기기 지원에 따라 다르게 작동할 수 있으며, `UploadCaptureAsync`는 Roblox 자산 시스템으로 업로드하는 기능이지 외부 LANTERN 서버로 파일을 보내는 기능이 아닙니다.
