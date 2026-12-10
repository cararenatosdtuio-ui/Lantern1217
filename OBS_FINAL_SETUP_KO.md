# LANTERN : Roblox Live — OBS 스트림 키 최종 설정 (v1.6.0)

이 버전의 라이브 방송 기본 방식은 **OBS Studio → 사용자 지정 RTMP 서버 → LANTERN 발급 스트림 키**입니다. 방송 방을 만들면 스트림 키가 즉시 발급됩니다. 기존에 사이트 방송(WebRTC)으로 생성한 진행 중 세션도 `방송 설정 → OBS 방식으로 전환하고 스트림 키 발급`으로 같은 세션을 RTMP 방식으로 전환할 수 있습니다.

## 1. LANTERN에서 스트림 키 받기

1. LANTERN에 Roblox 계정으로 로그인합니다.
2. Roblox 팔로워 100명 이상인지 확인합니다.
3. `만들기 → 라이브 설정 및 시작`에서 제목을 입력하고 **OBS 외부 방송 (스트림 키 발급)** 을 선택합니다.
4. `방송 방 만들기`를 누릅니다.
5. 화면에 표시되는 **서버**와 **스트림 키**를 각각 복사합니다. 스트림 키는 비밀번호이므로 다른 사람에게 보내거나 화면에 노출하지 마세요.
6. 방송 설정을 닫아도 방송 세션은 유지됩니다. `방송 설정`에서 키를 재발급하면 이전 키는 즉시 무효화됩니다.

기존 방송 세션이 사이트 방송(WebRTC)이면 `방송 설정`을 열고 `OBS 방식으로 전환하고 스트림 키 발급`을 누릅니다. 기존 브라우저 송출은 중지되고 OBS 연결을 기다립니다. 방송을 삭제하거나 새 방을 만들 필요가 없습니다.

## 2. Windows PC를 MediaMTX 서버로 사용 (개인 테스트/방송)

LANTERN 웹사이트가 Render Free에서 실행되더라도 OBS RTMP TCP 1935는 Render Web Service가 직접 수신하지 못합니다. OBS 송출을 수신할 공개 MediaMTX 서버가 별도로 필요합니다. 이 프로젝트에는 같은 Windows PC에서 실행할 MediaMTX Docker 구성이 포함되어 있습니다.

1. Windows 11 PC에 Docker Desktop을 설치하고 실행합니다.
2. 프로젝트 폴더의 `START_PC_MEDIA_SERVER.bat`을 실행합니다.
3. 창에 표시되는 `This PC local IPv4`를 확인합니다. 예를 들어 `192.168.0.25`입니다.
4. 공유기 관리자 페이지에서 **포트포워딩**을 추가합니다.
   - 프로토콜: TCP
   - 외부 포트: `1935`
   - 내부 IP: `START_PC_MEDIA_SERVER.bat`에 표시된 PC IPv4
   - 내부 포트: `1935`
5. PC의 LAN IP가 바뀌지 않게 공유기에서 DHCP 예약을 권장합니다.
6. PC 방화벽에서 Docker Desktop의 수신 연결을 허용합니다. 실행 파일이 자동 방화벽 규칙을 추가하지 못했다면 관리자 권한으로 BAT을 다시 실행합니다.
7. `START_HLS_TUNNEL.bat`을 실행하고 표시되는 `https://....trycloudflare.com` 주소를 복사합니다. 이 터널은 HLS(시청 영상) HTTPS만 연결합니다. OBS RTMP TCP 1935를 터널링하지 않습니다.

**주의:** 공유기 포트포워딩이 되려면 통신사가 공인 IPv4를 제공해야 합니다. CGNAT 환경이면 포트포워딩으로 외부 연결을 받을 수 없으므로, 공개 IPv4가 있는 VPS/전용 MediaMTX 호스트를 이용해야 합니다. 가정용 PC를 서버로 쓸 경우 PC, Docker, 인터넷이 켜져 있어야 방송이 유지됩니다.

## 3. Render 환경 변수 (한 번만 설정)

Render Dashboard → `lantern-roblox-live` → Environment에서 아래 두 변수를 추가하거나 업데이트합니다.

```env
RTMP_SERVER_URL=rtmp://YOUR_PUBLIC_IP_OR_DDNS:1935
HLS_BASE_URL=https://YOUR-CLOUDFLARE-QUICK-TUNNEL.trycloudflare.com
```

- `RTMP_SERVER_URL`: 포트포워딩된 MediaMTX 서버의 공인 IPv4 또는 DDNS 도메인. **`localhost` 또는 `192.168.x.x`를 넣으면 공개 사이트와 OBS가 연결되지 않습니다.**
- `HLS_BASE_URL`: Quick Tunnel이 표시한 HTTPS 주소. `https://`를 포함하고 끝에 `/`를 붙이지 않습니다.
- Quick Tunnel URL이 바뀌면 `HLS_BASE_URL`도 바꿔서 저장/재배포해야 합니다.

환경 변수 저장 후 Render가 새 배포를 완료할 때까지 기다립니다. `BASE_URL`, `SESSION_SECRET`, `ROBLOX_CLIENT_ID`, `ROBLOX_CLIENT_SECRET`, `ROBLOX_REDIRECT_URI` 등 기존 값은 지우거나 바꾸지 마세요. 실제 비밀값을 저장소나 채팅에 올리지 마세요.

별도 VPS를 사용할 경우 같은 `docker-compose.media-server.yml` 및 `mediamtx/mediamtx.production.yml`을 서버에 배포하고 1935/TCP를 공개합니다. HTTPS 리버스 프록시(Caddy/Nginx)를 통해 HLS `127.0.0.1:8888`을 `HLS_BASE_URL` 도메인의 루트로 프록시합니다. 8888 포트를 인터넷에 직접 공개하지 마세요.

## 4. OBS Studio 설정

OBS Studio → `설정 → 방송`:

- 서비스: `사용자 지정...`
- 서버: LANTERN의 `서버` 값
- 스트림 키: LANTERN의 `스트림 키` 값 전체 (`live/...?...` 포함)

적용 → 확인 후 OBS 메인 화면에서 `방송 시작`을 누릅니다. MediaMTX가 LANTERN API를 통해 방송 키를 확인하면 상태가 `LIVE`로 바뀌고 웹사이트 라이브 목록의 HLS 플레이어에서 시청할 수 있습니다.

방송 종료 시 OBS에서 `방송 중단`을 누른 다음 LANTERN 크리에이터 스튜디오의 `방송 종료`를 누릅니다. 방송 설정 창을 닫는 것만으로 방송이 종료되지는 않습니다.

## 5. 스트림 키 재발급 및 보안

- 키는 서버 DB에 SHA-256 해시로 저장되고 원문은 발급 직후 한 번만 표시됩니다.
- 키를 잊어버렸거나 노출되었다면 `방송 설정 → 새 스트림 키 발급 / 보기`를 사용합니다.
- 새 키가 발급되면 이전 키는 즉시 무효화되며 OBS에도 새 키를 붙여넣고 송출을 재연결해야 합니다.
- RTMP 평문 연결은 구간 암호화를 제공하지 않습니다. 공개 서비스에서는 TLS가 적용된 RTMPS 입력을 지원하는 MediaMTX/프록시를 권장합니다.

## 6. 연결이 안 될 때

**중요:** 현재 Render 서비스 상태에서 `RTMP_SERVER_URL`과 `HLS_BASE_URL` 환경 변수가 확인되지 않았습니다. 따라서 스트림 키가 발급되더라도 지금 상태에서는 OBS 실방송 연결을 완료할 수 없습니다. 서버 주소가 `rtmp://YOUR_PUBLIC_IP_OR_DOMAIN:1935`로 표시되거나 “미디어 서버 연결 필요”가 보이면 실제 서버 연결 전입니다.



- OBS 연결 실패: `RTMP_SERVER_URL`이 공인 IP/DDNS인지, 공유기 TCP 1935 포트포워딩과 Windows Firewall이 열렸는지 확인합니다.
- OBS는 연결되지만 사이트에서 영상이 안 나옴: `HLS_BASE_URL`이 Quick Tunnel HTTPS 주소인지, 터널 창이 실행 중인지, `mediamtx.production.yml`의 `hlsAllowOrigins`에 `https://lantern-roblox-live.onrender.com`이 있는지 확인합니다.
- `YOUR_PUBLIC_IP_OR_DOMAIN`이 OBS 서버 칸에 보임: 키는 발급됐지만 Render의 `RTMP_SERVER_URL`을 아직 설정하지 않은 상태입니다. 공개 미디어 서버 주소로 설정하고 Render를 재배포하세요.
- 방송 자격은 Roblox 팔로워 100명 이상입니다. LANTERN 내부 팔로워가 아니라 Roblox 팔로워 수를 검사합니다.

이 프로젝트가 스트림 키를 발급하는 것과 외부 미디어 서버가 실제 RTMP 포트를 수신할 수 있는 것은 별개의 조건입니다. Render Free 앱만으로 외부 RTMP 1935 포트를 열 수는 없으므로 위 미디어 서버 연결을 완료해야 실제 OBS 송출이 가능합니다.

## 7. CGNAT / 공유기 포트포워딩이 안 되는 경우 (공개 VPS)

통신사 CGNAT 때문에 가정용 PC의 TCP 1935를 인터넷에서 열 수 없으면 공인 IP가 있는 VPS에서 MediaMTX를 실행해야 합니다. 이 프로젝트에는 Caddy 자동 HTTPS까지 포함한 `docker-compose.vps.yml` 구성을 넣었습니다.

1. 공개 IPv4가 있는 Linux VPS를 준비하고 Docker Engine/Compose를 설치합니다.
2. 프로젝트의 `mediamtx/`, `docker-compose.vps.yml`, `Caddyfile`을 VPS에 복사합니다.
3. DNS에 `hls.example.com` 같은 A 레코드를 만들어 VPS 공인 IP를 가리킵니다.
4. VPS 방화벽에서 TCP `1935`, `80`, `443`을 허용합니다. UDP `443`은 Caddy HTTP/3용 선택 항목입니다.
5. 프로젝트 폴더에 `.env` 파일을 만들고 `HLS_DOMAIN=hls.example.com`을 설정합니다.
6. `docker compose -f docker-compose.vps.yml up -d`를 실행합니다.
7. Render 환경 변수에는 `RTMP_SERVER_URL=rtmp://VPS_PUBLIC_IP:1935`, `HLS_BASE_URL=https://hls.example.com`을 설정하고 웹 서비스를 재배포합니다.
8. LANTERN에서 새 방송을 만들고 표시된 서버 주소와 스트림 키를 OBS 사용자 지정 서비스에 입력합니다.

이 방식은 Render 웹 앱과 MediaMTX 입력/재생 서버를 분리합니다. VPS의 실제 가격과 제공 지역은 VPS 업체마다 다르며, 이 패키지는 VPS를 자동 구매하거나 계정을 생성하지 않습니다.
