# 변경 기록

## v0.6.2 — Roblox OAuth 설정 단순화

- Roblox OAuth Authorization Code + PKCE 공개 클라이언트 모드를 추가했습니다. Client ID만 필수이며 Client Secret은 기밀 클라이언트에서만 선택적으로 사용합니다.
- `ROBLOX_REDIRECT_URI`를 생략하면 `BASE_URL` 또는 현재 HTTPS 호스트에서 콜백 주소를 자동 생성합니다.
- OAuth 미설정 시 오류 토스트 대신 Creator Hub 바로가기와 정확한 Redirect URI 복사 안내를 보여줍니다.
- OAuth 연동 문서와 무료 배포 문서를 갱신했습니다.
- Windows용 `CONFIGURE_ROBLOX_ID.bat`을 추가해 Client ID 입력 과정을 자동화했습니다.

## v0.6.1

- Replit 무료 게시 설정 및 아이콘 패키징을 추가했습니다.


## v0.6.3 — OAuth 심사 준비 페이지
- 개인정보 처리방침 `/privacy` 및 이용약관 `/terms` 페이지 추가
- 문의 및 개인정보 요청 `/support` 페이지와 접수 API 추가
- 운영자 전용 문의 조회/완료 API 추가
- 홈페이지 푸터에 정책·문의 링크 추가
- Roblox OAuth 심사 제출 가이드와 카테고리 정당화 문구 추가
- 관리자 센터에서 개인정보 및 일반 문의 접수 목록을 확인하고 완료 처리하는 기능 추가


## 0.6.4 — Replit 공개 배포 준비

- Replit 무료 공개 게시 가이드를 별도 문서로 추가했습니다.
- Node.js 서버의 운영용 세션 비밀키가 설정되지 않은 경우 안전한 무작위 값을 생성하도록 개선했습니다.
- 무료 `.replit.app` 주소 사용 및 OAuth Redirect URI 설정 절차를 정리했습니다.


## v0.6.5
- Added a Windows one-click GitHub publisher for the configured repository.
- Keeps `.env`, `.data`, and `node_modules` excluded through `.gitignore`.
- Added Korean GitHub upload instructions.
