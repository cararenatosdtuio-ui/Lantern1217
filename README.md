# LANTERN : Roblox Live v1.7.0

LANTERN은 Roblox 크리에이터가 채널을 운영하고, 웹사이트에서 게임 화면을 직접 공유해 라이브 방송과 실시간 채팅을 진행하는 독립 커뮤니티 플랫폼입니다.

## 라이브 방송

- 방송자는 LANTERN 웹사이트에서 `방송 시작`을 누르고 Roblox 게임 창을 선택합니다.
- 브라우저의 `getDisplayMedia`로 화면을 캡처하고 WebRTC P2P로 시청자에게 전송합니다.
- OBS, RTMP 서버, 스트림 키, MediaMTX, HLS는 사용하지 않습니다.
- 방송 중 시청자 채팅은 영상 위 말풍선과 채팅 패널에 실시간 표시됩니다.
- 게임 소리는 Windows/브라우저 화면 공유 선택 창에서 오디오 공유를 켜야 전달됩니다. 마이크는 자동 요청하지 않습니다.
- HTTPS와 Roblox 로그인이 필요하며, 기존 Roblox 팔로워 100명 자격 조건을 유지합니다.
- 기본 동시 시청자 제한은 3명입니다. P2P 방식이므로 시청자 수가 늘수록 방송자 PC의 업로드 대역폭이 증가합니다.
- 일부 NAT/공유기 환경에서는 TURN 중계 서버가 필요합니다. v1.8.0은 외부 TURN 업체 대신 방송자 Windows PC에서 Coturn을 직접 운영하는 방식을 지원합니다. `docs/SELF_HOSTED_TURN_KO.md`를 참고하세요.

## 스폰 이펙트 보상

- LANTERN 채널 팔로워 수에 따라 15종의 무료 크리에이터 이펙트를 해금합니다.
- 해금한 효과는 크리에이터가 선택할 수 있으며 LANTERN 라이브 시청 화면에 표시됩니다.
- 이 효과는 LANTERN 사이트의 시각 효과이며 Roblox 게임 아이템이나 계정 인벤토리에 자동 지급되는 기능은 아닙니다.

## 실행

- Node.js 22.5 이상
- `npm install`
- `.env.example`을 참고해 `.env`를 설정합니다.
- `npm start`
- 로컬 주소: `http://localhost:3000`

브라우저 화면 공유는 HTTPS가 적용된 공개 사이트 또는 localhost에서 사용할 수 있습니다. Roblox OAuth 설정은 실제 앱의 Client ID/Secret과 Redirect URI가 필요합니다.

## Render 배포

저장소의 `render.yaml`은 Node 웹 서비스로 배포합니다. Git 저장소의 `main` 브랜치에 커밋이 올라가면 자동 배포됩니다. Render Free의 파일 시스템은 영구 저장소가 아니므로 SQLite 데이터와 업로드 영상은 재시작/재배포 시 사라질 수 있습니다. 상용 운영 전 영구 저장소와 백업을 별도로 구성해야 합니다.

## 확인

- `npm run check`: 서버와 클라이언트 JavaScript 구문 검사
- 원격 WebRTC 송수신은 서로 다른 네트워크의 브라우저 2개 이상에서 실기기 검증이 필요합니다.


## v1.8.0 — 자체 무료 TURN 서버

Windows 11 방송자 PC에서 Coturn을 직접 운영하는 구성을 추가했습니다. 자세한 설치/포트포워딩 절차는 `docs/SELF_HOSTED_TURN_KO.md`와 `README_v1.8_SELF_HOSTED_TURN_KO.md`를 참고하세요. TURN 공유 비밀키 및 생성된 Coturn 설정 파일은 GitHub 업로드에서 제외됩니다.
