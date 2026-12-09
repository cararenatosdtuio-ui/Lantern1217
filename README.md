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

WebRTC 미디어는 방송자와 각 시청자 브라우저 간 직접 연결(P2P)로 전달됩니다. 기본 동시 시청 제한은 3명입니다. 공유기/NAT/방화벽 환경에 따라 직접 연결이 실패할 수 있으며, 이때는 TURN 중계 서버 주소와 계정을 `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`로 설정해야 합니다. STUN은 연결 후보를 찾는 용도이며 모든 NAT 환경을 보장하지 않습니다.

## 테스트

```bash
npm run check
```
