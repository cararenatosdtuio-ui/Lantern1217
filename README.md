# LANTERN : Roblox Live

<p align="center"><img src="public/icons/lantern-512.png" width="128" alt="LANTERN icon"></p>

Roblox 크리에이터를 위한 웹 기반 라이브·Moments 플랫폼의 실행 가능한 MVP 프로젝트입니다. 현재 통합 패키지 버전은 **v0.9.0**입니다. (Moments 즉시 공개, 영구 데이터 디렉터리 지원, OBS 연결 오류 구분)

- Roblox OAuth 2.0 로그인 (Authorization Code + PKCE)
- 웹사이트에서 바로 카메라/마이크 또는 PC 화면을 방송하는 WebRTC 라이브 (별도 OBS 없이 시작)
- WebRTC 신호 서버, 방송자 하트비트, 시청자 참여/퇴장 및 기본 3명 시청 제한
- OBS RTMP → MediaMTX → HLS 방송 경로 및 OBS 연결 상태 확인
- Roblox 사용자 ID 기반 크리에이터 채널
- Roblox 공개 팔로워 수 조회(실패 시 `—` 표시)
- 라이브 방송은 Roblox 팔로워 100명 이상만 가능하며 서버에서 방송 생성/송출을 각각 검증
- YouTube 스타일의 동영상 탐색 UI: 고정 검색창, 좌측 사이드바, 카테고리 필터, 영상/라이브 카드, 통합 검색 결과
- Roblox 공식 프로필로 이동하는 실제 팔로우 링크
- Moments 동영상 업로드(기기 파일 선택), 업로드 검증 후 즉시 공개 (Roblox 캡처 / OBS / 외부 영상 편집 프로그램)
- 상단 만들기 메뉴에서 영상 업로드, 채널 공지, 라이브 설정 및 시작 중 작업 선택
- 채널 공지 작성/삭제 및 크리에이터 채널 페이지 공개 표시 (Roblox 로그인, CSRF 보호, 게시 속도 제한)
- MP4·M4V·WebM·MOV 영상 업로드는 최대 30분까지 허용하며 브라우저와 서버에서 모두 길이를 검사
- 플랫폼 내 브라우저 영상 편집기: 구간 자르기, 16:9·9:16·1:1·원본 비율, 배속, 음소거, 텍스트 오버레이, WebM 내보내기
- OBS 녹화 포맷: MP4·M4V·MOV·WebM 직접 업로드, MKV·FLV·TS·AVI는 FFmpeg로 MP4 변환 (Docker 이미지에 FFmpeg 포함)
- Moments 영상 좋아요 및 댓글 작성자 Roblox 표시 이름/@사용자 이름
- 댓글 좋아요/싫어요, LANTERN 내부 크리에이터 팔로우/팔로잉 목록
- SSE(Server-Sent Events) 서버 푸시 기반 실시간 라이브 채팅
- OBS에서 RTMP 송출 → MediaMTX → 웹사이트 HLS 시청
- 신고 접수 및 관리자 영상 승인 API
- Roblox 게임 안에서 공식 Robux Transfer UI를 여는 Lua 스크립트
- Roblox CaptureService를 이용한 최대 30초 Moments 캡처 패널(게임 내 캡처)
- 기기에서 영상 파일을 선택해 업로드하며, 외부 영상은 최대 30분(서버 ffprobe 검증)
- LANTERN 브랜드 아이콘, 브라우저 favicon, iOS/PWA 홈 화면 아이콘 및 웹 앱 Manifest
- Render 무료 플랜용 Blueprint(`render.yaml`) 및 한국어 배포 가이드
- Roblox OAuth Authorization Code + PKCE 지원, confidential backend에서는 서버 환경 변수에 Client Secret 저장 지원
- OAuth 오류 상세 코드 표시, 토큰 엔드포인트 응답 분석, 세션 영속화 보강
- 로그인 설정 누락 시 정확한 Redirect URI와 Creator Hub 바로가기를 제공하는 설정 안내
- Windows에서 Roblox Client ID를 `.env`에 자동 입력하는 `CONFIGURE_ROBLOX_ID.bat`
- Replit 무료 Starter용 Node.js 실행/게시 설정(`.replit`) 및 배포 가이드

> **중요:** 이 저장소는 실행 가능한 개발용 MVP입니다. 공개 서비스 완성판 또는 Roblox의 공식 제품이 아닙니다. Roblox OAuth 앱 등록(앱 등록/게시 시 ID 인증 조건), 도메인/HTTPS, Roblox 경험 생성, 서버 배포, 실제 기기 테스트와 운영 정책 검토가 필요합니다. 웹에서 Roblox 팔로우를 자동 생성하는 비공개 API나 계정 쿠키 방식은 사용하지 않습니다.


## 0.6.2 — Roblox OAuth 첫 설정 단순화

- Roblox 공식 OAuth 문서의 공개 클라이언트 PKCE 흐름을 지원하도록 토큰 교환 방식을 보완했습니다. `ROBLOX_CLIENT_ID`만 필수이며 `ROBLOX_CLIENT_SECRET`은 기밀 클라이언트 모드에서만 선택적으로 사용합니다.
- `ROBLOX_REDIRECT_URI`를 생략하면 사이트의 현재 HTTPS 주소에서 콜백 경로를 자동 계산합니다. 단, 해당 주소는 Creator Hub OAuth 앱의 Redirect URLs 목록에 직접 등록해야 합니다.
- 로그인 설정이 비어 있을 때 오류 토스트 대신 Creator Hub 바로가기, 현재 Redirect URI 복사, 최소 설정 안내를 표시합니다.

## 0.6.0 — 아이콘 및 무료 배포 준비

- LANTERN 고유 랜턴+플레이 아이콘을 브라우저 탭, 웹사이트 상단, iOS 홈 화면 및 PWA 아이콘에 적용했습니다.
- `public/icons/`에 16~1024px 원본/리사이즈 아이콘을 포함합니다.
- 무료 공개 배포용 Render Blueprint와 단계별 한국어 안내를 추가했습니다.
- Render 무료 데모의 대용량 업로드 위험을 줄이기 위해 업로드 한도를 100MB로 설정했습니다.

Render 배포는 [`docs/RENDER_FREE_DEPLOY_KO.md`](docs/RENDER_FREE_DEPLOY_KO.md)를 따라 GitHub 저장소에 프로젝트를 올린 다음 Render에서 Blueprint를 적용합니다. 영구 데이터 저장은 [`docs/PERSISTENT_STORAGE_KO.md`](docs/PERSISTENT_STORAGE_KO.md)를 확인하세요. GitHub/Render 계정 연결과 배포 승인은 계정 소유자가 직접 해야 합니다.

## 0.5.0 — 영상 플랫폼 UI 개편

- 기존 보라색 네온 랜딩 화면을 제거하고, 영상 플랫폼에 익숙한 다크 테마 레이아웃으로 전면 교체했습니다.
- 고정 상단 검색/만들기/로그인 영역과 좌측 탐색 메뉴를 추가했습니다.
- 홈 화면을 라이브와 Moments 썸네일 중심 피드로 변경했습니다.
- 라이브, Moments, 크리에이터, 내 채널 화면을 동일한 카드/타이포그래피 시스템으로 통일했습니다.
- 검색 결과 화면에서 제목/설명에 일치하는 영상·라이브와 Roblox 크리에이터 검색 결과를 나눠 표시합니다.
- 좁은 화면에서는 좌측 메뉴 축약과 검색 오버레이를 지원합니다.
- 기존 업로드, 브라우저 영상 편집기, WebRTC 방송, OBS/RTMP, Roblox OAuth 및 게임 스크립트 API는 유지했습니다.

디자인은 YouTube의 일반적인 탐색 패턴에서 영감을 받았지만, LANTERN 고유 로고와 색상 및 구성으로 제작했으며 YouTube 브랜드/자산을 사용하지 않습니다.

## Replit 무료 공개 게시 (v0.6.4)

- Replit Node.js 웹 앱 게시용 `.replit` 설정을 포함합니다.
- 무료 주소 형식은 `https://<선택한-이름>.replit.app`입니다. `lantern-roblox-live` 이름을 우선 시도할 수 있으나 사용 가능 여부는 게시 과정에서 확인해야 합니다.
- 단계별 절차: [`docs/REPLIT_PUBLISH_NOW_KO.md`](docs/REPLIT_PUBLISH_NOW_KO.md)
- 운영 환경에서 `SESSION_SECRET`이 지정되지 않은 경우 서버는 암호학적으로 무작위인 비밀키를 `.data/.session-secret`에 생성합니다. 호스트가 `.data`를 초기화하면 세션 재로그인이 필요할 수 있습니다.
- 이 MVP는 SQLite와 미디어 파일을 로컬 `.data`에 저장하므로 영구 보존을 보장하지 않습니다.

## 무료 공개 배포

**가장 간단한 배포 후보:** Replit Starter 무료 플랜은 공개 안내상 라이브 프로젝트 1개 게시를 포함합니다. `.replit` 및 [`docs/REPLIT_FREE_DEPLOY_KO.md`](docs/REPLIT_FREE_DEPLOY_KO.md)를 추가했습니다. 실제 Publish 화면에서 가격이 `$0 / Free`인지 확인하고 유료 옵션은 선택하지 마세요.


- 이 저장소의 `render.yaml`은 Render 무료 Web Service를 생성하는 Blueprint입니다.
- GitHub에 프로젝트 파일을 올린 다음 Render Dashboard에서 **New → Blueprint**로 저장소를 연결하면 배포 구성을 읽습니다.
- 클릭 순서와 Roblox OAuth 설정은 [`docs/RENDER_FREE_DEPLOY_KO.md`](docs/RENDER_FREE_DEPLOY_KO.md)에 있습니다.
- 무료 서버는 공개 데모용입니다. 로컬 SQLite와 업로드 파일은 영구 저장이 보장되지 않습니다. Render 무료 대역폭 한도를 넘으면 추가 사용료가 생길 수 있으므로 사용량을 확인하세요.

## 1. 빠른 실행 (Windows 11)

### 가장 쉬운 방식: Docker Desktop 사용

1. Docker Desktop을 설치하고 실행합니다.
2. 이 폴더의 `START_WINDOWS.bat`을 더블클릭합니다.
3. 처음 실행할 때 `.env` 파일이 생성됩니다.
4. 웹사이트: `http://localhost:3000`
5. OBS RTMP 입력: `rtmp://localhost:1935`
6. HLS 시청 서버: `http://localhost:8888`

Docker가 없으면 Node.js 22.5 이상을 설치한 뒤 `START_WINDOWS.bat`을 실행할 수 있습니다. 이 경우 웹사이트/API만 실행되고 RTMP 방송 서버는 실행되지 않습니다.

중지: `STOP_WINDOWS.bat` 또는 `docker compose down`

## 2. Roblox 로그인 설정

1. Roblox Creator Hub에서 OAuth 2.0 앱을 등록합니다. 앱 등록/게시에는 Roblox의 계정 인증 조건이 적용됩니다.
2. Redirect URI를 아래 주소와 정확히 일치시킵니다.

   `http://localhost:3000/auth/roblox/callback`

3. 프로젝트의 `.env` 파일에 다음 값을 입력합니다.

   - `ROBLOX_CLIENT_ID` (필수)
   - `ROBLOX_REDIRECT_URI=http://localhost:3000/auth/roblox/callback` (선택; 생략 시 자동 계산)
   - `ROBLOX_CLIENT_SECRET` (선택; 기밀 클라이언트로 등록한 경우에만)
   - `SESSION_SECRET` (32자 이상의 무작위 값)

   Windows에서는 `CONFIGURE_ROBLOX_ID.bat`을 실행해 Client ID를 넣으면 `.env` 파일을 자동 수정합니다. 이 앱은 PKCE를 지원하므로 공개 클라이언트는 Client ID와 PKCE verifier로 인증할 수 있어 Client Secret이 필수는 아닙니다.

4. 서버를 다시 실행하고 Roblox 로그인을 테스트합니다.

요청 scope는 `openid profile`로 최소화했습니다. 이 앱은 공개 PKCE 클라이언트일 경우 Client Secret 없이 동작하도록 지원합니다. OAuth 토큰은 Roblox 사용자 정보를 확인하는 데만 사용하고, 데이터베이스에는 Roblox 사용자 ID·이름·프로필 정보만 저장합니다. Roblox 비밀번호, 보안 쿠키, OAuth 토큰은 저장하지 않습니다.

공개 배포 시 Redirect URI는 HTTPS를 사용하는 실제 도메인으로 변경하고 Roblox OAuth 앱에도 동일하게 등록해야 합니다.

## 3. LANTERN 팔로우와 Roblox 팔로우 구분

LANTERN의 `팔로우` 버튼은 이 웹사이트 안에서 크리에이터를 구독하는 내부 기능입니다. 팔로우/팔로잉 목록과 LANTERN 팔로워 수를 별도로 관리합니다. Roblox 공식 팔로우를 대신 실행하지 않으며, Roblox 프로필 링크를 통해 사용자가 Roblox에서 직접 팔로우할 수 있습니다.

## 4. 웹사이트에서 바로 라이브 방송

1. Roblox 로그인 후 `크리에이터 스튜디오 → 방송 시작`을 엽니다.
2. 방송 방식을 `사이트에서 바로 방송`으로 선택합니다.
3. `카메라 + 마이크 방송` 또는 `화면 + 마이크 방송`을 누릅니다.
4. 브라우저 권한 창에서 카메라/마이크 또는 공유할 화면을 선택합니다. Minecraft 같은 PC 게임은 `화면 + 마이크 방송`을 누르고 운영체제의 화면 선택 창에서 게임 창 또는 전체 화면을 선택하면 됩니다. 화면 공유는 HTTPS 또는 localhost가 필요합니다. 시스템 오디오는 브라우저와 선택한 공유 대상에 따라 제공되지 않을 수 있으므로 마이크 권한도 별도로 허용하세요.
5. 방송자는 미리보기 화면에서 송출 상태를 확인합니다. 시청자는 로그인 후 라이브 목록에서 방송을 열 수 있습니다.
6. 방송 탭을 닫거나 화면 공유를 중지하면 세션이 종료되며, `방송 종료` 버튼으로도 종료할 수 있습니다.

이 모드는 WebRTC P2P 방식입니다. 사이트 서버는 방송 연결 신호만 전달하고 영상/음성은 방송자 브라우저에서 시청자 브라우저로 직접 전송합니다. 기본 동시 시청 한도는 3명이며 `.env`의 `WEBRTC_MAX_VIEWERS`를 1~8로 조절할 수 있습니다. 시청자마다 영상 업로드가 추가되므로 시청자가 많아지면 방송자의 업로드 대역폭이 필요합니다. STUN만으로 연결되지 않는 일부 네트워크에서는 TURN 릴레이가 필요하며, TURN 트래픽에는 비용이 발생할 수 있습니다.

환경 변수: `WEBRTC_MAX_VIEWERS`, `STUN_URL`, 선택 항목 `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`. TURN 자격 증명은 공개 저장소에 업로드하지 마세요.

무료 공개 배포는 [Render 무료 배포 가이드](docs/RENDER_FREE_DEPLOY_KO.md)를 참고하세요. 이 프로젝트는 Render 무료 Web Service용 Blueprint를 포함합니다. 무료 인스턴스는 절전될 수 있고 로컬 SQLite/업로드 파일이 재시작·재배포 때 사라질 수 있어 테스트용입니다.

## 5. OBS 라이브 방송

### Windows 11 PC를 미디어 서버로 사용하는 방법 (개인 방송용)

현재 Render 웹사이트는 RTMP TCP 1935를 직접 받을 수 없으므로, 방송하는 Windows PC에서 MediaMTX를 실행할 수 있습니다. 이 구성은 **OBS가 실행되는 같은 PC에서 방송할 때** 사용하는 개인 방송용 구성입니다.

1. Docker Desktop을 설치하고 실행합니다.
2. `START_PC_MEDIA_SERVER.bat`을 실행합니다. MediaMTX가 RTMP `localhost:1935`와 HLS `localhost:8888`에서 시작됩니다.
3. 시청자가 외부 인터넷에서 HLS를 볼 수 있게 하려면 HTTPS 터널이 필요합니다. Cloudflare Tunnel의 임시 Quick Tunnel을 사용할 경우 `cloudflared.exe`를 PATH에 등록한 뒤 `START_HLS_TUNNEL.bat`을 실행합니다. 콘솔에 표시되는 `https://....trycloudflare.com` 주소를 복사합니다. Quick Tunnel 주소는 임시 주소이며 재시작하면 바뀔 수 있습니다.
4. Render Dashboard → `lantern-roblox-live` → Environment에서 다음 값을 설정합니다. `HLS_BASE_URL`에는 방금 받은 HTTPS 주소를 넣고, `RTMP_SERVER_URL`은 OBS가 같은 PC에서 실행될 때만 아래처럼 설정합니다.

   ```text
   RTMP_SERVER_URL=rtmp://localhost:1935
   HLS_BASE_URL=https://여기에-임시-터널-주소
   ```

5. Render 서비스를 재배포한 뒤 LANTERN에서 OBS 방송 정보를 발급하고 OBS에 입력합니다.
6. PC가 켜져 있고 Docker와 터널이 실행 중일 때만 외부 시청이 가능합니다. 방송이 끝나면 `STOP_PC_MEDIA_SERVER.bat`으로 MediaMTX를 중지할 수 있습니다.

**주의:** Quick Tunnel은 임시 테스트/개인 방송용입니다. 주소 변경, PC 절전·종료, 인터넷 업로드 속도, 공유기/통신사 정책에 따라 방송이 끊길 수 있습니다. 여러 크리에이터가 각자 OBS로 송출하는 공개 플랫폼 운영에는 고정 도메인과 상시 가동 미디어 서버가 필요합니다. HLS 주소는 공개 재생 주소이므로 스트림 키나 비밀값을 URL에 넣지 마세요.


1. Roblox 로그인 후 공개 팔로워 수가 100명 이상인지 확인합니다. 이 제한은 OBS와 브라우저 방송 모두에 적용됩니다. 서버도 방송 생성과 OBS 송출 인증 단계에서 다시 검사합니다.
2. 사이트에서 `방송 시작`을 누르고 방송 제목을 입력해 송출 정보를 발급받습니다.
3. OBS → 설정 → 방송에서 서비스 `사용자 지정`을 선택합니다.
4. 서버와 스트림 키를 각각 입력합니다.
5. 화면 캡처 소스로 Roblox 또는 Minecraft 등 PC 게임을 추가합니다.
6. OBS에서 방송 시작을 누르고 LANTERN의 라이브 탭에서 확인합니다.

개발용 OBS 권장 시작 설정:

- 인코더: 하드웨어 인코더가 가능하면 우선 사용, 문제가 있으면 x264 veryfast
- 출력 해상도: 1280×720
- 프레임: 30 FPS
- 비디오 비트레이트: 업로드 대역폭에 맞춰 2500~4500 Kbps부터 시험
- 키프레임 간격: 2초
- 오디오: AAC, 128 Kbps

로컬 Docker 주소는 같은 컴퓨터에서만 쓸 수 있습니다. 공개 서비스의 OBS 방송에는 별도의 인터넷 공개 MediaMTX 서버/VPS가 필요합니다. Render 무료 웹 서비스는 공개 HTTP 포트 하나만 전달하므로 RTMP 인입 TCP 1935를 직접 받을 수 없습니다. 미디어 서버 설정, HTTPS HLS 프록시, Render 환경 변수는 `docs/OBS_MIN_100_KO.md`를 참고하세요. 미디어 서버 주소가 설정되지 않으면 OBS 선택 항목은 비활성화됩니다. 프로덕션에서는 HLS 전송 비용과 CDN 비용이 발생할 수 있습니다.

## 6. Moments 촬영 및 업로드

- `roblox/StarterPlayerScripts/LanternMomentsCapture.client.lua`를 경험에 넣으면 Roblox 공식 CaptureService로 최대 30초 영상을 촬영하고 Captures 갤러리에 저장할 수 있습니다.
- 저장한 영상은 Roblox 앱의 Captures 메뉴에서 기기에 저장한 뒤, 브라우저의 LANTERN LIVE Moments 업로드 화면에서 파일을 선택합니다. Roblox 경험 스크립트가 사용자 기기의 캡처 파일을 직접 읽어 임의의 외부 웹사이트로 전송하는 방식은 제공되지 않으므로 이 저장 단계가 필요합니다.
- Roblox 캡처 API의 동작/지원 상태는 기기, 계정, 경험의 성숙도/규정 준수 설정 등에 따라 달라질 수 있습니다.
- OBS 녹화 및 외부 편집 프로그램 파일: MP4, M4V, WebM, MOV는 브라우저 편집/업로드에 바로 사용할 수 있습니다. MKV, FLV, TS, AVI, MPEG 파일은 FFmpeg가 설치된 서버에서 MP4(H.264/AAC)로 변환합니다.
- Docker 이미지는 FFmpeg를 포함합니다. Docker 없이 Windows에서 Node.js로 실행하는 경우 MKV/FLV/TS/AVI 변환을 위해 FFmpeg를 설치하고 PATH에 등록하거나 `.env`의 `FFMPEG_PATH`에 실행 파일 경로를 지정해야 합니다.
- OBS 권장 설정: `설정 → 출력 → 녹화`에서 MKV를 사용하면 녹화 도중 프로그램/PC가 비정상 종료되어도 파일을 복구할 가능성이 높습니다. LANTERN에 업로드하기 전에 OBS의 `파일 → 녹화 다시 다중화(Remux Recordings)`를 사용해 MP4로 바꿀 수도 있습니다. 자동으로 MP4 리먹스를 켜는 옵션도 OBS에 있습니다. 자세한 내용: https://obsproject.com/kb/standard-recording-output-guide
- 플랫폼 내 편집기는 브라우저에서 동작하며 시작/종료 구간, 원본/16:9/9:16/1:1 비율, 배속, 음소거, 텍스트 오버레이를 지원합니다. 결과물은 브라우저의 MediaRecorder가 지원하는 WebM 코덱으로 출력됩니다. 최신 Chrome/Edge 사용을 권장합니다.
- MP4, WebM, MOV, MKV, FLV, TS, AVI, M4V, MPEG 파일을 지원합니다. 단, 브라우저 편집 미리보기는 MP4/WebM/MOV 계열 파일이 더 적합합니다. MKV/FLV/TS/AVI는 서버에서 변환 후 공개할 수 있으나 업로드 전 브라우저 편집은 제한됩니다.
- 영상 길이 제한은 30분이며 ffprobe로 서버에서 검사합니다. 파일 크기 제한은 별도이며 `.env`의 `MAX_UPLOAD_BYTES`로 조절합니다. Render 무료 배포 설정은 100MB입니다.
- 라이브 방송 자격: Roblox 공개 팔로워 100명 이상. `GET /api/me/live-eligibility`에서 확인하고 `POST /api/live` 및 MediaMTX publish 인증에서 서버가 검증합니다.
- 새 업로드는 파일 검증이 끝나면 `approved` 상태로 즉시 공개됩니다. 신고 및 운영 정책 위반 콘텐츠는 관리자 도구로 별도 조치합니다.
- 운영자 Roblox User ID를 `.env`의 `ADMIN_ROBLOX_USER_IDS`에 쉼표로 입력합니다.

이 MVP는 브라우저가 올린 파일을 서버 디스크에 저장합니다. 공개 운영에서는 S3 호환 Object Storage, 트랜스코딩/썸네일 생성, 바이러스 검사, 저작권 신고 처리 및 삭제 정책을 추가해야 합니다.

## 7. Roblox 게임 설치 및 Robux 후원

`roblox/` 폴더의 스크립트를 Roblox Studio에 넣습니다.

1. `LanternLiveRobuxTransfers.server.lua` → `ServerScriptService`의 Script
2. `LanternLiveRobuxPanel.client.lua` → `StarterPlayer > StarterPlayerScripts`의 LocalScript
3. `LanternMomentsCapture.client.lua` → `StarterPlayer > StarterPlayerScripts`의 LocalScript
4. 게임을 게시한 뒤 실제 계정으로 테스트합니다.
5. DataStore 테스트를 위해 Studio의 API 서비스 설정이 필요할 수 있습니다.
6. 웹사이트의 `.env`에서 `ROBLOX_PLACE_ID`를 설정하고 같은 Roblox 경험을 링크합니다.

현재 크리에이터의 `Roblox 게임에서 후원` 링크는 게임으로 이동시키며, 후원 패널에 받는 사람의 Roblox User ID를 직접 입력해야 합니다. 수신자 자동 전달은 아직 연결하지 않았습니다.

Robux 전송은 웹사이트가 직접 실행하지 않습니다. 웹사이트는 게임으로 안내하고, 게임 서버가 `MarketplaceService:PromptRobuxTransferAsync()`를 호출합니다. Roblox가 관리하는 확인 UI에서 송금이 진행됩니다.

현재 Roblox 문서상 해당 송금 기능은 Roblox Plus 구독자 및 추가 자격 조건이 적용되며, 거래당 10~500 Robux입니다. 송금액의 90%가 받는 사람에게, 10%가 해당 게임에 지급됩니다. 연령/부모 동의 제한도 적용될 수 있습니다. 송금이 모든 사용자에게 가능하다고 보장할 수 없으며, Roblox의 정책과 계정 자격이 우선합니다.

## 8. 배포 전 필수 작업

- `.env` 비밀키를 배포 환경의 Secret Manager에 보관
- HTTPS 적용 및 OAuth Redirect URI 변경
- `SESSION_SECRET` 강력한 무작위 값 사용
- 데이터베이스 백업 및 장애 복구 설정
- 업로드/스트리밍 저장소와 CDN 구성
- HLS 도메인과 CORS를 실제 도메인으로 제한
- 공개 스트림/채팅에 대한 실시간 신고·차단·관리 도구 보강
- 이용약관, 개인정보 처리방침, 커뮤니티 가이드, 저작권 신고/삭제 절차 마련
- 미성년자 보호, 개인정보 노출 방지, 채팅 필터/속도 제한, 운영자 대응 절차 검토
- 동시 시청 부하·비용·대역폭 테스트
- Roblox OAuth/Transfers/모바일/브라우저 호환성 테스트

## 9. 현재 버전에서 구현하지 않은 기능

- 웹사이트에서 Roblox 계정을 대신 팔로우하는 자동 동작
- Roblox 경험 안에서 웹사이트의 외부 라이브 영상을 직접 재생하는 기능
- 고급 다중 트랙 타임라인, 전환 효과, 색보정, 음악 라이선스 처리, 자동 자막/추천 AI
- 웹캠 기반 VTuber 얼굴/전신 추적
- 글로벌 CDN, 대규모 다중 지역 스트리밍, 자동 확장
- WebSocket 기반 초저지연 채팅(현재 채팅은 SSE 서버 푸시 방식)
- 실시간 알림/개인화 추천 알고리즘
- 광고, 유료 구독, 결제 대행

이 기능들은 별도 API 권한, 서비스 인프라, 검토 및 추가 구현이 필요합니다.

## 프로젝트 구조

```text
LANTERN-Roblox-Live/
  server.js                         Express API + OAuth + SQLite
  public/                           웹 UI
    index.html
    styles.css
    app.js
  mediamtx/mediamtx.yml              로컬 OBS RTMP / HLS 설정
  mediamtx/mediamtx.production.yml   공개 웹사이트용 MediaMTX 인증/CORS 설정
  docker-compose.media-server.yml   별도 미디어 서버 실행 구성
  roblox/ServerScriptService/        공식 Robux transfer 서버 스크립트
  roblox/StarterPlayerScripts/       게임 내 후원 패널 + Moments 캡처
  docker-compose.yml                웹 앱 + MediaMTX
  Dockerfile
  .env.example
  START_WINDOWS.bat
  STOP_WINDOWS.bat
  docs/                             설정/보안/아키텍처 문서
```

## 공식 참조

- Roblox OAuth 2.0: https://create.roblox.com/docs/cloud/auth/oauth2-overview
- Roblox OAuth reference: https://create.roblox.com/docs/cloud/auth/oauth2-reference
- Roblox Users API: https://create.roblox.com/docs/cloud/reference/features/users
- Roblox Robux transfers: https://create.roblox.com/docs/production/monetization/robux-transfers
- Roblox CaptureService: https://create.roblox.com/docs/reference/engine/classes/CaptureService
- MediaMTX authentication: https://mediamtx.org/docs/features/authentication
- MediaMTX configuration: https://mediamtx.org/docs/references/configuration-file
- OBS 방송 및 100명 팔로워 제한: docs/OBS_MIN_100_KO.md


## Windows startup troubleshooting (v0.4.1)

If the command window reports that words such as `.env`, `up`, `install_error`, or `nodejs.org` are not recognized as commands, the previous Windows batch file may have been parsed incorrectly because of its line endings. The v0.4.1 package replaces both Windows `.bat` files with Windows CRLF line endings and simpler command flow.

1. Close the old command window.
2. Extract the complete v0.4.1 ZIP into a normal writable folder (do not run files from inside the ZIP preview).
3. Open the extracted `LANTERN-Roblox-Live` folder.
4. Double-click `START_WINDOWS.bat`.
5. Keep the command window open while using the local website.

The launcher first tries Docker Desktop. If Docker is unavailable, it falls back to Node.js 22.5 or newer and starts the website/API only. RTMP/HLS services need Docker.

## 10. YouTube 스타일 UI 업데이트 (v0.5.0)

기존 우주/네온 스타일 메인 화면을 걷어내고, 영상 서비스를 사용하는 데 익숙한 탐색 구조로 새로 구성했습니다. 상단 검색/만들기/로그인, 좌측 메뉴, 주제 필터, 썸네일 카드 피드, 라이브/영상/크리에이터별 검색 결과가 포함됩니다. 이 UI는 YouTube의 일반적인 정보 구조에서 영감을 받았지만 LANTERN 자체 로고와 고유한 스타일로 구현했습니다.

자세한 화면 안내는 [`docs/YOUTUBE_STYLE_UI_KO.md`](docs/YOUTUBE_STYLE_UI_KO.md)를 참고하세요.

### 기존 설치본 업데이트

1. 기존 LANTERN 서버 명령창에서 `Ctrl+C`를 눌러 서버를 종료합니다.
2. 새 v0.5.0 ZIP을 기존 프로젝트 폴더의 상위 위치에 압축 해제하고 파일 덮어쓰기를 허용합니다.
3. 기존 `.env` 및 `.data` 폴더는 삭제하지 마세요. Roblox OAuth 설정과 기존 콘텐츠 데이터가 여기에 저장됩니다.
4. `START_WINDOWS.bat`을 다시 실행합니다.
5. 브라우저에서 `http://localhost:3000`을 새로고침합니다. 브라우저 캐시가 남아 있으면 `Ctrl+F5`로 강력 새로고침하세요.

새 ZIP에는 비밀키가 포함된 `.env`와 사용자의 DB/업로드 파일을 포함하지 않습니다. 기존 설정과 데이터는 안전하게 유지됩니다.


## 0.6.1 — Replit 무료 게시 준비

- Replit Node.js 22 실행/배포 구성 파일 `.replit`을 추가했습니다.
- Replit 무료 Starter로 가져오는 절차와 비용 확인 사항을 `docs/REPLIT_FREE_DEPLOY_KO.md`에 정리했습니다.


## Roblox OAuth 심사 준비 (v0.6.3)
- 개인정보 처리방침: `/privacy`
- 서비스 이용약관: `/terms`
- 문의/개인정보 요청: `/support`
- 심사 가이드: `docs/ROBLOX_OAUTH_REVIEW_KO.md`

주의: Roblox 공개 심사에는 실제 공개 HTTPS 도메인과 실제 OAuth 전체 흐름을 촬영한 1분 이하 공개 데모 영상이 필요합니다. 로컬 `localhost` 주소는 공개 심사용 Entry Link로 사용할 수 없습니다. 정책 페이지의 운영자 및 실제 호스팅 제공업체 정보는 공개 전에 확인·보완해야 합니다.

### Roblox OAuth 공개 심사 제출
1. 먼저 실제 HTTPS 도메인에 프로젝트를 배포합니다.
2. Entry Link에는 `https://<실제-도메인>/`을 입력합니다.
3. Privacy Policy에는 `https://<실제-도메인>/privacy`, Terms에는 `https://<실제-도메인>/terms`를 입력합니다.
4. 현재 로그인 구현에 맞춰 `openid`와 `profile`만 선택합니다.
5. Account Linking Tools 카테고리를 선택하고 `docs/ROBLOX_OAUTH_REVIEW_KO.md`의 정당화 문구를 실제 동작과 일치하는지 확인한 뒤 사용합니다.
6. 실제 로그인 전체 흐름을 60초 이하로 녹화한 공개 데모 동영상 링크를 입력합니다.
7. 운영자 정보, 실제 호스팅·데이터 제공업체, 영구 저장소, 개인정보 요청 처리 절차를 검토한 뒤 제출합니다.


## GitHub 업로드 (Windows)

프로젝트 수정본을 GitHub `main` 브랜치에 올리려면 `PUBLISH_TO_GITHUB.bat`을 실행하세요. 이 배포기는 PowerShell을 사용해 공백·괄호가 포함된 Windows 경로도 안전하게 처리하며, Git for Windows와 브라우저 GitHub 인증이 필요합니다. `.env`, `.data`, `node_modules`, 인증서/키 파일은 제외됩니다. 자세한 내용은 `GITHUB_UPLOAD_KO.md`를 참고하세요.
