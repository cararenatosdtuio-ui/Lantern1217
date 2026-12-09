# Roblox OAuth 심사 제출 가이드 (한국어)

LANTERN : Roblox Live의 현재 구현 기준으로 작성한 제출 준비 문서입니다. Roblox Creator Hub의 OAuth 2.0 앱 등록 공식 안내에 따르면 공개 게시 심사에는 Entry Link, HTTPS 개인정보 처리방침 URL, HTTPS 서비스 약관 URL, 1개 이상의 Permission Scope, 공개 데모 동영상(1분 이하), 앱 카테고리와 권한 범위 사용을 설명하는 정당화가 필요합니다.

## 1. 앱 카테고리

**Account Linking Tools**를 선택합니다. 현재 앱의 Roblox OAuth 목적은 Roblox 계정을 LANTERN 크리에이터 프로필에 연결하고 같은 Roblox 사용자를 식별하는 것입니다. Creator Hub 설명에서 Account Linking Tools는 Roblox와 외부 앱 사이의 계정 연결과 사용자 프로필 매핑에 사용되는 카테고리입니다.

## 2. Permission Scopes

현재 소스의 로그인 구현은 아래 두 범위만 요청합니다.

- `openid`
- `profile`

`profile`은 프로필 정보 접근을 위해 `openid`와 함께 선택합니다. 현재 로그인 기능에 필요하지 않은 추가 API 범위는 선택하지 마세요. Roblox는 계획 중이거나 미래에 만들 기능만을 근거로 한 범위를 승인하지 않는다고 안내합니다.

## 3. Entry Link

배포 후 실제로 열리는 LANTERN 홈페이지 주소를 입력합니다.

`https://<실제-배포-도메인>/`

`localhost`는 Roblox 심사자가 외부에서 접속할 수 없으므로 제출용 Entry Link로 사용하지 마세요.

## 4. 개인정보 처리방침 URL

배포 후 아래 주소를 사용합니다.

`https://<실제-배포-도메인>/privacy`

프로젝트에 `public/privacy.html`이 포함되어 있으며 Express 정적 파일 제공 설정으로 `/privacy` 경로에서 열립니다.

## 5. 서비스 약관 URL

배포 후 아래 주소를 사용합니다.

`https://<실제-배포-도메인>/terms`

프로젝트에 `public/terms.html`이 포함되어 있으며 `/terms` 경로에서 열립니다.

## 6. 카테고리 정당화 (영문 복사본)

아래 문구는 현재 구현된 Roblox OAuth 로그인 및 프로필 연결 목적만 설명합니다. 이후 앱 기능과 실제 개인정보 처리 방식이 바뀌면 문구도 수정해야 합니다.

> LANTERN : Roblox Live is an independent creator community platform. We use Roblox OAuth 2.0 only to let a user link their Roblox identity to their LANTERN creator profile. The `openid` scope is used to receive and verify the user's Roblox subject identifier for account identification. The `profile` scope is used to retrieve the consenting user's basic Roblox profile information, such as username, display name, and profile image, so it can be displayed on their linked creator profile. We do not request access to private account credentials, game assets, or permissions to act on the user's behalf. Users are redirected to Roblox for Roblox account actions. We request only the identity scopes required for sign-in and account linking.

## 7. Demo Video URL

Roblox는 공개 URL로 접근할 수 있는 1분 이하의 데모 동영상을 요구합니다. 실제 계정에서 아래 흐름을 녹화해야 합니다. 합성하거나 화면을 편집해 OAuth 동의·리디렉션이 실제로 성공한 것처럼 보이게 만들면 안 됩니다.

1. 로그아웃 상태의 LANTERN 홈페이지에서 시작합니다.
2. `Roblox 로그인`을 누릅니다.
3. Roblox OAuth 동의 화면에서 앱 이름과 요청 권한을 보여줍니다.
4. 사용자가 직접 동의를 진행합니다.
5. LANTERN으로 리디렉션된 후 연결된 Roblox 닉네임/프로필이 표시되는 화면까지 보여줍니다.
6. 영상 전체 길이를 60초 이하로 하고, 심사자가 로그인하지 않고 볼 수 있는 공개 동영상 URL을 입력합니다.

Windows 기본 화면 녹화 또는 OBS를 사용해 실제 흐름을 녹화한 뒤 동영상 플랫폼에 공개 업로드하고 링크를 복사하세요. 개인 토큰, 비밀키, 이메일 주소 등 화면에 보여서는 안 되는 정보는 녹화 전에 닫아 둡니다.

## 8. 배포 전에 꼭 확인할 사항

- 실제 HTTPS 공개 도메인이 발급되었는지 확인합니다.
- `ROBLOX_REDIRECT_URI`를 설정했다면 등록된 Redirect URL과 정확히 일치하는지 확인합니다. 동적 콜백을 쓰려면 배포 도메인의 `https://<도메인>/auth/roblox/callback`을 Creator Hub에 등록합니다.
- `/`, `/privacy`, `/terms`, `/support` 경로를 로그아웃 상태에서 열 수 있는지 확인합니다.
- 개인정보 처리방침에 실제 운영자 정보와 실제 호스팅·데이터 저장 제공업체 정보를 반영합니다. 이 프로젝트의 문서는 현재 기능 기준의 기본 문안이므로 실제 운영 전 법적 검토가 필요합니다.
- 실제 OAuth 로그인이 성공한 뒤에만 데모를 녹화합니다.

## 공식 문서

- https://create.roblox.com/docs/ko-kr/cloud/auth/oauth2-registration
- https://create.roblox.com/docs/cloud/auth/oauth2-develop

## 문의 접수 데이터 운영

`/support` 접수 내용은 SQLite의 `support_requests` 테이블에 저장됩니다. 운영자는 `.env`의 `ADMIN_ROBLOX_USER_IDS`에 본인의 Roblox User ID를 설정하고 로그인한 뒤 관리자 센터에서 문의를 확인할 수 있습니다. 무료 호스팅의 임시 디스크는 재배포 시 데이터가 사라질 수 있으므로, 공개 서비스로 운영하기 전에 영구 저장소를 연결하고 백업·삭제 절차를 검증해야 합니다.
