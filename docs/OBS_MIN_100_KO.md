# LANTERN OBS 방송 + 팔로워 100명 제한

## 방송 자격

- Roblox 계정으로 LANTERN에 로그인해야 합니다.
- Roblox 공개 팔로워 수가 **100명 이상**이어야 합니다.
- 팔로워 수는 방송 자격 화면에서 표시되고, 서버가 방송 방 생성 시 다시 확인합니다.
- Roblox 팔로워 수를 확인할 수 없는 경우 보안상 방송 시작을 허용하지 않습니다.
- 조건은 사이트 방송(WebRTC)과 OBS 방송(RTMP) 모두에 적용됩니다.

## OBS 방송 경로

LANTERN 앱은 OBS에서 RTMP 스트림을 받고 MediaMTX가 HLS로 변환해 웹 플레이어에 제공합니다. Render의 웹 서비스는 공개 인터넷에서 HTTP 포트 하나만 전달하므로, Render 무료 웹 서비스 자체만으로는 OBS의 RTMP TCP 1935 포트를 공개할 수 없습니다. 별도의 인터넷 공개 Linux 미디어 서버/VPS가 필요합니다.

### 미디어 서버 준비

1. RTMP TCP 1935를 외부에서 받을 수 있는 Linux 서버를 준비합니다.
2. `media.example.com` 같은 도메인의 DNS A 레코드를 해당 서버 IP에 연결합니다.
3. 서버에 Docker와 Docker Compose를 설치합니다.
4. 프로젝트 폴더의 `docker-compose.media-server.yml`과 `mediamtx/mediamtx.production.yml`을 서버에 복사합니다.
5. MediaMTX 설정 파일의 `authHTTPAddress`가 실제 LANTERN 주소를 가리키는지 확인합니다. 기본 값은 `https://lantern-roblox-live.onrender.com/api/internal/mediamtx-auth`입니다.
6. `mediamtx.production.yml`의 `hlsAllowOrigins`에 실제 LANTERN 웹사이트 원본(origin)을 설정합니다.
7. `docker compose -f docker-compose.media-server.yml up -d`로 MediaMTX를 실행합니다.
8. 방화벽에서 TCP 1935, 80, 443을 허용합니다. HLS의 8888 포트는 외부에 직접 공개하지 않고 HTTPS 역방향 프록시만 로컬에서 접근하도록 둡니다.
9. Caddy를 사용하는 경우 아래와 같이 HLS를 HTTPS 도메인으로 프록시합니다.

```caddyfile
media.example.com {
    reverse_proxy 127.0.0.1:8888
}
```

### Render 환경 변수

Render Dashboard → `lantern-roblox-live` → Environment에 다음 두 값만 추가합니다. `example.com`은 실제 도메인으로 바꾸세요.

```text
RTMP_SERVER_URL=rtmp://media.example.com:1935
HLS_BASE_URL=https://media.example.com
```

기존 `ROBLOX_CLIENT_SECRET`, `SESSION_SECRET` 등은 변경하거나 채팅에 붙여 넣지 마세요. 환경 변수 저장 후 앱을 재배포해야 합니다.

### OBS 설정

1. LANTERN에 Roblox 계정으로 로그인합니다.
2. 팔로워 100명 이상이면 `라이브 → 방송 시작`을 엽니다.
3. 방송 제목을 입력하고 `OBS 외부 방송`을 선택해 방송 방을 만듭니다.
4. OBS Studio에서 `설정 → 방송`으로 이동합니다.
5. 서비스는 `사용자 지정`으로 두고 LANTERN이 발급한 서버 주소와 스트림 키를 각각 입력합니다.
6. OBS에서 `방송 시작`을 누릅니다. MediaMTX가 송출을 인증하면 방송이 LANTERN 라이브 목록에 표시됩니다.
7. 방송을 끝낼 때 OBS 송출을 먼저 중지하고 LANTERN의 `방송 종료`를 누릅니다.

**스트림 키는 계정 비밀번호처럼 비밀로 보관하세요.** 화면 캡처나 방송 화면에 스트림 키가 노출되지 않도록 하세요. 기본 RTMP는 암호화되지 않으므로 운영 환경에서는 RTMPS를 지원하는 미디어 서버/보안 프록시 구성을 권장합니다.

## 현재 Render 사이트의 한계

현재 Render 서비스에는 `RTMP_SERVER_URL`과 `HLS_BASE_URL`이 등록되어 있지 않으므로 OBS 옵션은 비활성화 상태입니다. `rtmp://localhost:1935`는 MediaMTX를 실행한 PC 안에서만 통하는 주소이며, 공개 사이트의 OBS 송출 주소로 사용할 수 없습니다. PC를 MediaMTX 서버로 사용할 경우 공유기에서 TCP 1935를 PC로 포트 포워딩하고 공인 IP/DDNS 주소를 `RTMP_SERVER_URL`로 설정해야 합니다. HLS용 HTTPS 터널 주소는 `HLS_BASE_URL`에 설정합니다. ISP의 CGNAT 환경에서는 포트 포워딩이 되지 않을 수 있어 공개 RTMP 포트를 지원하는 외부 VPS가 필요합니다.
