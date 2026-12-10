# LANTERN : Roblox Live v1.3.0

Roblox 계정으로 로그인해 게임 화면을 웹사이트에서 직접 공유하고, 시청자가 실시간 채팅을 남길 수 있는 웹 라이브 플랫폼입니다.

## 라이브 방송 방식

- 방송자는 LANTERN에서 `방송 시작` → 제목 입력 → `방송 방 만들기`를 선택합니다.
- `Roblox 게임 화면 공유로 방송 시작`을 누르고 브라우저 화면 선택 창에서 Roblox 게임 창을 고릅니다.
- 브라우저가 화면과 선택 가능한 오디오 트랙을 WebRTC로 시청자에게 직접 전송합니다. 별도 방송 인코더나 스트림 키 입력은 없습니다.
- 시청자가 채팅을 보내면 방송 영상 위에 반투명 말풍선으로 실시간 표시됩니다. 채팅 패널에도 메시지가 누적됩니다.
- 화면 공유를 중지하거나 방송자가 방송 종료를 선택하면 세션이 종료됩니다.

## 로컬 실행

요구 사항: Node.js 22.5 이상.

```bash
npm install
cp .env.example .env
npm start
```

Windows에서는 `START_WINDOWS.bat`을 실행할 수 있습니다. `.env`에 Roblox OAuth 설정을 넣고 Redirect URL을 `http://localhost:3000/auth/roblox/callback`으로 등록해야 로그인 기능을 사용할 수 있습니다.

## Render 배포

`render.yaml`은 Node 웹 서비스로 배포하는 설정입니다. Render 환경 변수에 Roblox OAuth 값과 SESSION_SECRET을 설정하세요. Free 인스턴스는 재시작/재배포 때 로컬 파일이 유지되지 않으므로 Moments 업로드와 SQLite 데이터 보존에는 별도 영구 저장소가 필요합니다.

## 라이브 네트워크 제한

WebRTC 미디어는 방송자와 각 시청자 브라우저 간 직접 연결(P2P)을 우선 사용합니다. 기본 동시 시청 제한은 3명입니다. 공유기/NAT/방화벽 환경에 따라 직접 연결이 실패할 수 있으므로 Render 환경 변수 `METERED_TURN_CREDENTIALS_URL`에 TURN credentials API URL을 설정하는 것을 권장합니다. 기존 고정형 TURN 서버를 사용하는 경우에는 `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`도 지원합니다.

## 테스트

```bash
npm run check
```


## 방송 연결 안정화 (TURN)

LANTERN은 OBS Studio RTMP 송출(WebRTC)를 사용합니다. STUN만으로는 일부 공유기·통신사·회사망에서 피어 간 연결이 막힐 수 있으므로, 안정적인 외부 시청을 위해 TURN 중계 설정을 권장합니다.

1. Metered Open Relay에서 무료 계정을 만들고 TURN credentials API URL을 발급받습니다.
2. Render 서비스 Environment에 `METERED_TURN_CREDENTIALS_URL`을 추가합니다. 값은 `https://YOUR_APP.metered.live/api/v1/turn/credentials?apiKey=YOUR_API_KEY` 형식입니다.
3. API URL은 서버 환경 변수에만 보관하세요. 브라우저 코드나 공개 저장소에 API 키를 넣지 마세요.
4. Render에서 재배포한 후 방송자와 시청자가 각각 새로고침하고 다시 연결합니다.

TURN 제공자의 무료 사용량과 정책이 적용됩니다. 현재 Open Relay 안내 기준 무료 TURN 사용량은 월 20GB입니다.
