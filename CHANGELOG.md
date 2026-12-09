# Changelog

## 1.2.0 — 2026-12-09

- 새 라이브 방송 생성 기본 방식을 OBS/RTMP에서 브라우저 직접 방송(WebRTC)으로 변경했습니다.
- 방송자가 화면 공유에서 Roblox 게임 창을 선택하면 OBS와 스트림 키 없이 송출합니다.
- 실시간 채팅 SSE를 방송자에도 연결하고, 수신 채팅을 방송자 미리보기 및 시청자의 영상 플레이어 위에 실시간 오버레이로 표시합니다.
- 채팅 오버레이는 사용자 표시 이름과 메시지를 반투명 말풍선으로 표시하고, 최신 메시지 최대 5개를 약 8초 동안 화면 하단에 띄웁니다.
- 채팅 오버레이는 LANTERN 웹 플레이어 UI에 표시되며, Roblox 클라이언트 자체 UI에 삽입되거나 원본 화면 캡처 영상에 인코딩되는 방식은 아닙니다.
- 카메라 방송에도 동일한 채팅 오버레이 표시를 적용했습니다.
- OBS/RTMP 경로는 기존 호환 기능으로 유지했습니다.


## 1.1.0 — 2026-12-09

- Moments 화면을 9:16 세로형 스크롤 스냅 피드로 변경했습니다. 화면에 들어온 영상만 자동 재생하고 나간 영상은 일시 정지합니다.
- Moments 영상에 좋아요, 댓글, 크리에이터 팔로우, 공유, 음소거 및 신고 동작을 추가했습니다.
- 댓글 창에서 Roblox 표시 이름과 @사용자 이름, 댓글 좋아요/싫어요를 확인하고 등록 후 바로 새로고침합니다.
- 댓글 등록 완료 알림은 서버의 댓글 목록 재조회가 끝난 뒤 표시합니다.
- 업로드 직후 Moments 피드를 다시 조회해 방금 게시한 영상이 바로 표시되도록 했습니다.
- 저장소가 임시 상태일 때 UI에서 영상/댓글 유실 가능성을 안내합니다.

# v1.0.0 — OBS RTMP 스트림 키 최종 흐름

- OBS를 방송 생성 기본 방식으로 선택하고, 미디어 서버 주소 설정 여부와 관계없이 방송 방 및 스트림 키를 발급하도록 변경.
- Render에 RTMP/HLS 환경 변수가 아직 없으면 안전한 자리표시자 서버 주소와 설정 필요 안내를 함께 표시. 실제 접속 불가능한 `localhost`를 운영 서버 주소로 발급하지 않음.
- 기존 WebRTC 방송 세션도 방송 설정에서 RTMP/OBS 모드로 전환하고 새 스트림 키를 발급할 수 있도록 변경.
- 스트림 키 재발급 시 이전 키를 즉시 무효화하고 세션을 OBS 송출 대기 상태로 전환.
- 기존 방송 설정 및 방송 종료의 별도 버튼 구조 유지.
- Windows MediaMTX 시작 스크립트에 LAN IP/공인 IP 안내, TCP 1935 방화벽/공유기 포트포워딩 설명 추가.
- HLS용 HTTPS 터널은 RTMP TCP 1935를 터널링하지 않는다는 점을 분명히 안내.
- `OBS_FINAL_SETUP_KO.md`에 스트림 키, MediaMTX, Render 환경 변수, OBS 설정의 전체 절차를 작성.

# v0.9.0 — Moments 즉시 공개 및 데이터 저장 경로 개선

- 업로드 완료 즉시 영상 상태를 `approved`로 저장해 Moments 피드에 바로 노출.
- 업로드 성공 후 Moments 화면으로 이동하고 캐시되지 않은 피드를 다시 불러오도록 수정.
- `LANTERN_DATA_DIR` 환경 변수로 SQLite DB, Moments 파일, 세션 비밀키 위치를 영구 저장 디스크로 지정할 수 있도록 변경.
- Render Free에서는 영구 저장이 불가능하다는 제한과 디스크 설정법을 한국어 안내로 추가.
- OBS 스트림 키 오류를 실제 설정 상태에 맞는 안내로 구분하고, 미디어 서버가 준비되지 않으면 키 발급 시도 자체를 막도록 UI 개선.
- OBS 미디어 서버 설정 필요사항을 문서화.

## 0.8.2 - Creator live settings and separate end control
- Opening Creator Studio during an active broadcast now opens the live management screen with **방송 설정** as the primary action.
- OBS setup screen no longer shows a 방송 종료 button; closing setup keeps the session active.
- Ending a live broadcast is separated into its own danger action with a confirmation step.
- Active OBS settings explain how to reuse the stream settings already saved in OBS; the existing stream key is never re-exposed.

# 변경 기록

## v0.8.0 — 크리에이터 소셜 기능 및 실시간 채팅

- 댓글 작성자에 Roblox 표시 이름과 @사용자 이름을 함께 표시합니다.
- 댓글 좋아요/싫어요를 계정별로 한 가지씩 저장하며, 다시 누르면 반응을 취소합니다.
- Moments 영상 좋아요 상태를 계정별로 표시하고 토글합니다.
- LANTERN 내부 크리에이터 팔로우/팔로잉 목록과 채널의 팔로워 수를 추가했습니다. Roblox 공식 팔로우와 별도로 관리됩니다.
- 라이브 채팅은 3초 폴링 대신 Server-Sent Events(SSE) 서버 푸시로 전달합니다.
- OBS 송출은 공개 RTMP 수신 서버와 HTTPS HLS 주소가 별도로 준비되어야 합니다. Render 서비스에는 현재 `RTMP_SERVER_URL`과 `HLS_BASE_URL`이 설정되지 않았습니다.
- 업로드 파일은 직접 전송하고, 자동 재인코딩은 필요한 비호환 포맷에 한정합니다. 실제 10초 내 업로드 여부는 영상 크기와 네트워크 속도에 좌우됩니다.


## v0.7.0 — 통합 최종 후보 패키지

- v0.6.9의 영상 업로드, 채널 공지, 만들기 메뉴, Roblox OAuth, Moments 댓글/좋아요, WebRTC 및 OBS 기능을 기준 소스로 통합했습니다.
- Windows PC에서 OBS와 함께 MediaMTX를 실행하는 개인 방송용 시작/중지 스크립트를 추가했습니다.
- Windows PC 미디어 서버와 Render 웹사이트를 연결하는 임시 HTTPS 터널 설정 절차를 README에 추가했습니다.
- 이 패키지는 실제 Roblox OAuth, OBS 송출, 외부 네트워크 시청, Render 재배포까지 완료된 운영 인증본은 아닙니다. 아래 점검 항목을 실제 환경에서 확인해야 합니다.


## v0.6.8 — OBS 방송 연결 준비 및 팔로워 자격 제한

- Roblox 공개 팔로워 100명 이상만 브라우저/WebRTC 및 OBS 라이브 방송을 시작할 수 있도록 서버 측 검증을 추가했습니다.
- 크리에이터 스튜디오에서 현재 팔로워 수와 방송 자격을 표시하고, 100명 미만이면 방송 시작을 차단합니다.
- OBS 외부 방송은 `RTMP_SERVER_URL`과 `HLS_BASE_URL`이 실제로 설정되어야만 활성화합니다. 잘못된 `localhost` 송출 정보를 공개 사이트 사용자에게 발급하지 않습니다.
- MediaMTX가 OBS 송출 인증을 요청할 때도 팔로워 조건을 검증합니다.
- 프로덕션 MediaMTX 설정 예시, 별도 미디어 서버용 Compose 파일, Caddy HTTPS HLS 프록시 가이드를 추가했습니다.
- Render 웹 서비스의 포트 제약과 별도 RTMP/HLS 서버가 필요한 이유를 배포 문서에 명시했습니다.


## v0.6.6 — Roblox OAuth 진단 및 오류 화면 개선

- Roblox OAuth 콜백에서 토큰 API의 오류 코드와 설명을 안전하게 읽고, 비밀값/인증 코드는 로그에 남기지 않도록 개선했습니다.
- 로그인 실패 시 흰색 기본 오류 페이지 대신 LANTERN 스타일의 오류 안내와 다시 로그인 버튼을 표시합니다.
- PKCE 세션을 Roblox로 이동하기 전에 저장하고, 로그인 성공 후 세션 저장도 명시적으로 완료하도록 보강했습니다.
- Client Secret이 설정된 서버 백엔드는 `client_secret_post`와 PKCE를 함께 사용합니다.
- Creator Hub에서 `openid` 및 `profile` 권한을 모두 활성화해야 하는 점과 현재 배포 URL을 문서에 명시했습니다.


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


## v0.6.7 — Device file upload + 30-minute limit

- Added a clear **내 기기에서 파일 선택** control for local PC/mobile video files.
- Made MP4, M4V, WebM, and MOV the visible supported formats in the picker.
- Enforced a 30-minute maximum in both the browser UI and server-side media probe.
- Added server-side duration inspection with a bundled ffprobe binary; invalid/unreadable or overlength uploads are rejected before moderation.
- Kept the existing upload byte limit independent from the 30-minute duration rule.

## v0.6.9 - Creator Create Menu and Channel Announcements

- Clicking the top-level Create button opens a three-choice creator menu: video upload, channel announcement, and live setup/start.
- Video upload reuses the existing device file picker and Moments upload flow.
- Channel announcements can be created, displayed publicly on the creator's channel, and deleted by their author.
- Announcement writes require Roblox authentication, CSRF protection, and rate limiting.
- Live setup reuses the existing Roblox 100-follower eligibility verification and server-side checks.


## 0.8.1 — OBS 세션 종료 안정화 및 팔로워 기준 명확화
- OBS 방송 종료 API를 멱등 처리해 이미 종료된 세션을 다시 종료해도 성공 응답을 반환합니다.
- 본인 소유 세션 여부를 확인하고 시청자/시그널 잔여 데이터를 정리합니다.
- 라이브 자격 기준이 LANTERN 내부 팔로워가 아닌 Roblox 공식 팔로워 수(100명)임을 OBS 세션 화면에 명확히 표시합니다.
