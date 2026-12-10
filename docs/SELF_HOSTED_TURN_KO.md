# LANTERN 자체 무료 TURN 서버 (Windows 11)

LANTERN v1.8.0은 외부 TURN 업체 대신 방송자의 Windows PC에서 Coturn을 직접 실행하는 구성을 지원합니다. Coturn은 오픈소스 STUN/TURN 서버이며 Docker 공식 Coturn 이미지로 실행합니다.

## 구성

- 웹사이트/시그널링: 기존 LANTERN Render 웹 서비스
- 영상: 브라우저 WebRTC 화면 공유
- TURN 중계: 방송자 Windows PC의 Coturn 컨테이너
- 인증: Coturn TURN REST API의 `use-auth-secret` 방식
- 공인 IP: 시작 시 조회하고 3분마다 LANTERN 서버에 등록
- TURN 자격증명: Render 서버가 1시간 만료 HMAC-SHA1 자격증명을 발급

Coturn은 영상을 녹화하거나 저장하지 않습니다. NAT를 통과하지 못하는 WebRTC 미디어 패킷을 중계합니다. 중계가 사용되면 방송자의 PC와 인터넷 회선이 미디어 트래픽을 받아 다시 내보냅니다.

## 1. 파일 준비

1. LANTERN v1.8.0 프로젝트 ZIP을 Windows PC에 압축 해제합니다.
2. Windows 11에 Docker Desktop을 설치합니다: https://docs.docker.com/desktop/setup/install/windows-install/
3. Docker Desktop을 한 번 실행하고 Linux containers/WSL 2 엔진이 준비될 때까지 기다립니다.
4. 프로젝트 폴더의 `START_LANTERN_TURN_SERVER.bat`을 실행합니다.
5. Windows 관리자 권한 요청이 나오면 승인합니다. 방화벽 허용 규칙을 만들기 위한 권한입니다.

첫 실행 시 48바이트 난수 기반 공유 비밀키가 생성됩니다.

- `.env.turn`: PC Coturn과 등록 스크립트가 사용하는 비밀키
- `.env.turn.render`: Render 환경 변수 가져오기에 사용할 같은 비밀키
- `turn/turnserver.conf`: 공인 IP와 비밀키가 적용된 Coturn 실행 설정

위 세 파일은 비밀정보이므로 GitHub에 올리면 안 됩니다. 프로젝트 `.gitignore`와 GitHub 업로드 도구가 자동 제외합니다.

## 2. Render에 공유 비밀키 등록

1. Render Dashboard에서 `lantern-roblox-live` 서비스를 엽니다.
2. **Environment** 메뉴로 이동합니다.
3. **Add Environment Variable → Import from .env**를 선택합니다.
4. 프로젝트 폴더에서 `.env.turn.render` 파일을 선택합니다.
5. `TURN_SHARED_SECRET` 하나만 가져왔는지 확인합니다.
6. **Save, rebuild, and deploy**를 선택합니다.
7. 배포가 LIVE가 될 때까지 기다립니다.

공유 비밀키를 채팅, 스크린샷, 공개 저장소에 붙여 넣지 마세요. Render에는 파일 가져오기 기능을 사용하면 키를 대화창에 입력할 필요가 없습니다.

## 3. 공유기 포트포워딩

PC의 현재 내부 IPv4가 `192.168.219.104`라면, 공유기의 포트포워딩에서 아래 포트를 해당 PC로 전달해야 합니다.

| 프로토콜 | 외부 포트 | 내부 대상 | 용도 |
|---|---:|---|---|
| UDP | 3478 | 192.168.219.104:3478 | TURN/STUN |
| TCP | 3478 | 192.168.219.104:3478 | TURN TCP fallback |
| UDP | 49160–49200 | 192.168.219.104 같은 포트 | 실제 미디어 릴레이 |

PC 내부 IP가 바뀌지 않도록 공유기에서 DHCP 예약을 설정하는 것이 좋습니다.

주의: `192.168.219.1`이 Wi-Fi 확장기/중간 공유기의 게이트웨이라면, 실제 인터넷에 연결된 메인 공유기에서도 같은 포트를 PC까지 전달해야 할 수 있습니다. 이중 NAT 환경에서는 두 장치 모두 포트포워딩이 필요할 수 있습니다.

공인 IP가 CGNAT 뒤에 있거나 통신사에서 인바운드 포트를 차단하면 일반 포트포워딩으로는 외부 접속이 불가능합니다. 이 경우 이 PC 자체 서버만으로는 외부 시청자에게 TURN 릴레이를 제공할 수 없습니다.

## 4. 실행 및 상태 확인

`START_LANTERN_TURN_SERVER.bat`을 다시 실행합니다.

- 처음 실행 때 Coturn 컨테이너를 다운로드하고 시작합니다.
- 공인 IPv4 주소를 자동 조회합니다.
- Coturn의 `external-ip` 설정을 현재 공인 IP에 맞춥니다.
- LANTERN의 `/api/internal/turn/register`에 현재 공인 IPv4와 PC 내부 IPv4를 HTTPS로 등록합니다. 방송자는 내부 IPv4의 TURN 주소를, 시청자는 공인 IPv4 주소를 받으므로 공유기 NAT loopback에 덜 의존합니다.
- 3분마다 IP 확인 및 등록을 반복합니다.

**실행 창을 켜 두세요.** 이 창을 닫으면 등록 갱신이 중단됩니다. Render는 마지막 등록 후 10분이 지나면 오래된 TURN 주소를 더 이상 제공하지 않습니다. Coturn 컨테이너는 Docker가 별도로 실행 중이면 유지될 수 있지만, 주소 등록 갱신을 위해 창을 계속 열어 두는 것이 좋습니다.

- 상태 확인: `CHECK_LANTERN_TURN_SERVER.bat`
- 서버 중지: 실행 창에서 `Ctrl+C` 후 `STOP_LANTERN_TURN_SERVER.bat`

## 5. 방송 테스트

1. Render v1.8.0 배포가 LIVE인지 확인합니다.
2. Windows PC에서 TURN 서버 실행 창을 켭니다.
3. LANTERN에 방송자로 로그인하고 **화면 공유 방송 시작**을 누릅니다.
4. 다른 네트워크(예: 휴대폰 모바일 데이터)의 기기에서 시청자로 접속합니다.
5. 연결 실패 시 Render 로그와 Coturn 로그를 확인합니다.

`TURN_SHARED_SECRET` 등록, 공유기 포트포워딩, PC 방화벽, 공인 IP 인바운드 접근이 모두 맞아야 `turnAvailable: true`로 표시됩니다.

## 비용과 한계

- Coturn 소프트웨어 및 Docker 이미지 사용은 무료입니다.
- Render 웹사이트는 현재 Render Free 플랜을 계속 사용합니다.
- 영상 중계 트래픽은 방송자 PC의 인터넷 데이터/업로드 대역폭을 사용합니다. PC 전기 사용량, 인터넷 요금제의 데이터 제한은 별도입니다.
- PC가 꺼지거나 절전 모드에 들어가면 TURN 릴레이가 중지됩니다.
- 기본 LANTERN 브라우저 방송은 방송자의 PC가 각 시청자에게 연결을 제공하며, 현재 최대 시청자는 기본 3명입니다.
- 이 구성은 TURN 중계이지, 중앙 미디어 서버/녹화 서버가 아닙니다. TURN 릴레이만으로 동시 시청자 수나 영상 화질을 무제한 보장하지 않습니다.

## 보안

- 외부 공개 TURN 서버에 익명 접속을 허용하지 않습니다.
- 긴 공유 비밀키와 만료 시간이 있는 임시 사용자 이름/비밀번호를 사용합니다.
- 공유 비밀키는 Render 환경 변수 및 PC의 로컬 비밀 파일에만 저장합니다.
- 공유기에서 필요한 TURN 포트 외의 다른 포트는 개방하지 마세요.
- `turnserver.conf`, `.env.turn`, `.env.turn.render`는 공개 저장소에 올리지 마세요.
