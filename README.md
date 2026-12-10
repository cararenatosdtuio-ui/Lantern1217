# LANTERN : Roblox Live v1.6.0

Roblox 크리에이터가 LANTERN에서 채널을 운영하고, OBS Studio로 게임 화면을 실시간 송출하며, 시청자와 채팅할 수 있는 독립 커뮤니티 플랫폼입니다.

## v1.6.0 — 라이브 + 크리에이터 스폰 이펙트 보상

- 기존 OBS Studio → RTMP → MediaMTX → HLS 라이브 송출 흐름 유지
- 방송 생성 시 LANTERN이 전용 스트림 키를 발급하고, 크리에이터 스튜디오에서 새 키를 재발급할 수 있음
- 시청자 채팅을 영상 위에 유튜브 스타일 말풍선으로 표시
- LANTERN 채널 팔로워 수에 따라 15종의 무료 크리에이터 보상을 단계별 해금
- 해금한 보상은 영구 보유하고, 프로필과 방송 시청 화면에 대표 효과를 표시
- 모든 보상 개발자 표기: `Cararenato_Studio10`

## 스폰 이펙트 보상 15종

| 순서 | LANTERN 팔로워 목표 | 무료 보상 |
|---:|---:|---|
| 1 | 10 | 첫 번째 빛 |
| 2 | 50 | 블루 펄스 |
| 3 | 100 | 로즈 버터플라이 |
| 4 | 500 | 바이올렛 썬더 |
| 5 | 1,000 | 선링 |
| 6 | 5,000 | 피닉스 라이징 |
| 7 | 10,000 | 바이올렛 보텍스 |
| 8 | 50,000 | 다이아몬드 크라운 |
| 9 | 100,000 | 셀레스티얼 |
| 10 | 500,000 | 드래곤 소울 |
| 11 | 1,000,000 | 임페리얼 |
| 12 | 5,000,000 | 갤럭시 게이트 |
| 13 | 10,000,000 | 프리즘 갓 |
| 14 | 50,000,000 | 슈퍼노바 |
| 15 | 100,000,000 | LANTERN INFINITY |

보상 기준은 **Roblox 계정 팔로워가 아니라 LANTERN 내부 채널 팔로워 수**입니다. 목표를 한 번 달성하면 보상은 영구 해금되며, 팔로워가 줄어도 이미 해금된 보상은 회수하지 않습니다. 1억 명은 컬렉션의 마지막 보상 목표일 뿐, 팔로워 수 상한은 없습니다.

> **Roblox 아이템 지급 관련:** v1.6.0의 이펙트는 LANTERN 웹사이트의 프로필/라이브 플레이어에 표시되는 자체 시각 효과입니다. Roblox 게임 클라이언트의 캐릭터에 직접 적용되거나 Roblox 계정 인벤토리로 자동 지급되는 공식 아이템이 아닙니다. Roblox가 공식 제작자 등록·지급 API를 공개하고 지원하는 경우 별도 검토가 필요합니다.

## OBS 라이브 구성

1. LANTERN에 Roblox 계정으로 로그인합니다.
2. 크리에이터 스튜디오에서 라이브 방을 만들고 서버 주소와 스트림 키를 확인합니다.
3. OBS Studio의 방송 설정에서 서비스를 `사용자 지정`으로 선택하고 LANTERN 서버 주소와 스트림 키를 입력합니다.
4. OBS에서 방송을 시작합니다. 시청자는 LANTERN 플레이어에서 HLS 영상과 실시간 채팅을 봅니다.
5. 스트림 키를 분실하거나 노출한 경우 크리에이터 스튜디오에서 재발급합니다. 이전 키는 즉시 무효화됩니다.

**중요:** LANTERN 웹 서비스와 RTMP 미디어 수신 서버는 별개입니다. Render Free 웹 서비스는 공개 RTMP TCP 1935 수신 서버가 아니므로, 실제 OBS 방송에는 공개 접속 가능한 MediaMTX 서버가 따로 필요합니다. 이 프로젝트에는 Windows PC 테스트용 MediaMTX 구성과 HLS HTTPS 터널 실행 안내가 포함되어 있습니다. 가정용 PC는 공인 IPv4와 라우터 포트포워딩이 필요할 수 있으며, CGNAT 환경에서는 VPS 등 별도 공개 호스트가 필요합니다. 무료로 항상 동작하는 공개 RTMP 서버가 자동 제공되는 것은 아닙니다.

세부 단계는 [`OBS_FINAL_SETUP_KO.md`](OBS_FINAL_SETUP_KO.md)를 참고하세요.

## 로컬 실행

요구 사항: Node.js 22.5 이상.

```bash
npm install
cp .env.example .env
npm start
```

Windows에서는 `START_WINDOWS.bat`을 실행할 수 있습니다. `.env`에 Roblox OAuth 설정을 넣고 Redirect URL을 `http://localhost:3000/auth/roblox/callback`으로 등록해야 로그인 기능을 사용할 수 있습니다.

## Render 배포

`render.yaml`은 Node 웹 서비스를 배포하는 설정입니다. Render 환경 변수에 Roblox OAuth 값과 `SESSION_SECRET`을 설정하세요. Render Free의 임시 파일 시스템은 재시작/재배포 시 데이터가 유지되지 않을 수 있으므로 SQLite 및 업로드 파일을 보존하려면 영구 저장소를 별도로 연결해야 합니다.

OBS 방송을 운영하려면 다음 환경 변수도 공개 MediaMTX 인프라에 맞게 설정해야 합니다.

```env
RTMP_SERVER_URL=rtmp://YOUR_PUBLIC_MEDIA_SERVER:1935
HLS_BASE_URL=https://YOUR_HTTPS_HLS_HOST
```

## 네트워크 및 시청 제한

- OBS 미디어 수신은 별도 MediaMTX 서버에서 처리합니다.
- HLS 재생 주소는 HTTPS여야 합니다.
- 브라우저 직접 방송(WebRTC)을 사용하는 환경에서는 STUN/TURN 설정과 동시 시청 제한이 적용될 수 있습니다.
- RTMP 서버 주소, HLS 주소, OBS 스트림 키는 서로 다른 값입니다. 스트림 키는 비밀번호처럼 취급하세요.

## 검사

```bash
npm run check
```

`npm run check`는 JavaScript 구문 검사를 수행합니다. 실제 OBS 송출, 외부 네트워크 경로, Roblox OAuth, 다중 시청자 재생은 배포 환경에서 별도 실기기 테스트가 필요합니다.
