# Roblox 로그인 최종 설정 안내

## Creator Hub 앱 권한

LANTERN은 사용자 ID와 공개 프로필을 표시하기 위해 OAuth 범위 `openid profile`을 요청합니다. Roblox Creator Hub에서 해당 앱을 편집하고 **Permission Scopes**에 `openid`와 `profile`을 모두 선택해 저장해야 합니다. Roblox 등록 문서는 `profile` 범위를 선택하면 `openid`도 함께 선택해야 한다고 명시합니다. 이 권한이 없으면 Roblox 자체 화면에서 `이 애플리케이션에는 허용되지 않는 범위: openid` 오류가 발생하며, 웹사이트 코드를 수정해 해결할 수 없습니다.

## Redirect URL

현재 Render 서비스에 등록된 Redirect URL은 다음과 같습니다. Creator Hub 앱에도 글자 단위로 동일하게 등록되어 있어야 합니다.

`https://lantern-roblox-live.onrender.com/auth/roblox/callback`

## Render 환경 변수

- `ROBLOX_CLIENT_ID`: 이미 설정됨
- `BASE_URL`: 이미 설정됨
- `ROBLOX_REDIRECT_URI`: 이미 설정됨
- `SESSION_SECRET`: 이미 설정됨
- `ROBLOX_CLIENT_SECRET`: Creator Hub의 해당 앱에 발급된 값. Render에서 서버 환경 변수로만 저장합니다.

LANTERN의 공개 웹페이지 코드에는 비밀값이 포함되지 않습니다. 호스팅된 Node 서버는 비밀값을 안전하게 보관할 수 있는 백엔드이므로, Roblox OAuth 앱을 confidential client로 운용한다면 Client Secret과 PKCE를 함께 사용합니다. Roblox의 OAuth 문서는 공개/기밀 클라이언트에 따라 요구 방식이 다르다고 설명합니다. 이 저장소의 구현은 `ROBLOX_CLIENT_SECRET`이 설정되면 `client_id`, `client_secret`, `code_verifier`를 폼 본문에 전송하고, 값이 없으면 공개 PKCE 방식으로 시도합니다.

**중요:** Client Secret을 GitHub, 스크린샷, ChatGPT 대화에 붙여 넣지 마세요. Render Environment 화면에 직접 입력하세요.

## 마지막 확인 순서

1. Creator Hub에서 `openid`와 `profile`을 허용하고 저장합니다.
2. 위 Redirect URL이 등록되어 있는지 확인합니다.
3. 기밀 클라이언트로 등록한 앱이면 Client Secret을 Render의 `ROBLOX_CLIENT_SECRET`에 직접 입력합니다.
4. Render 저장 후 새 배포가 `Live`가 되면 LANTERN에서 새 로그인 흐름을 시작합니다. 인증 코드는 1회용이므로 예전 로그인 탭으로 돌아가지 말고 새로 시작합니다.

## 공식 문서

- [OAuth 2.0 앱 등록](https://create.roblox.com/docs/ko-kr/cloud/auth/oauth2-registration)
- [OAuth 2.0 구현](https://create.roblox.com/docs/ko-kr/cloud/auth/oauth2-develop)
- [OAuth 2.0 개요](https://create.roblox.com/docs/cloud/auth/oauth2-overview)
