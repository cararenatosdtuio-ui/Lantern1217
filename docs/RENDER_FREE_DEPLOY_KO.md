# LANTERN : Roblox Live — 무료 웹사이트 배포 안내

이 프로젝트는 **Render Free Web Service**를 기준으로 배포 파일을 준비했습니다. Node.js 웹 서버와 API를 한 주소에서 실행할 수 있어, 정적 사이트 호스팅만으로는 실행할 수 없는 Roblox 로그인·업로드·방송 신호 API도 함께 띄울 수 있습니다.

> 무료 플랜은 데모/테스트용입니다. 상시 가동, 영구 파일 저장, 대규모 라이브 시청을 보장하지 않습니다.

## 준비물

- GitHub 계정
- Render 계정
- 이 ZIP의 압축을 푼 프로젝트 폴더
- Roblox 로그인을 켤 때는 Roblox Creator Hub에서 발급한 OAuth Client ID 및 confidential backend 방식에 사용할 Client Secret

GitHub와 Render 계정 연결 및 최초 배포는 계정 소유자의 승인이 필요합니다. 비밀번호, Roblox 쿠키, OAuth Secret을 채팅이나 공개 저장소에 올리지 마세요.

## 1. GitHub에 프로젝트 올리기

1. GitHub에서 **New repository**를 선택합니다.
2. 이름을 `lantern-roblox-live`로 정하고, Render가 읽을 수 있도록 **Public**으로 설정합니다.
3. 프로젝트 ZIP을 PC에서 압축 해제합니다.
4. 새 저장소에서 **Add file → Upload files**를 선택합니다.
5. 압축을 푼 폴더 안의 파일과 폴더를 저장소 최상위(root)에 업로드합니다. `render.yaml`, `package.json`, `server.js`, `public` 폴더가 최상위에 있어야 합니다.
6. `.env` 파일이나 실제 비밀키는 업로드하지 않습니다. `.env.example`은 예시 값만 있으므로 올려도 됩니다.
7. **Commit changes**를 누릅니다.

## 2. Render에서 무료 배포

1. [Render Dashboard](https://dashboard.render.com/)에 로그인합니다.
2. **New → Blueprint**를 선택합니다.
3. GitHub 계정을 연결하고 `lantern-roblox-live` 저장소를 선택합니다.
4. Render가 저장소의 `render.yaml`을 읽었는지 확인합니다.
5. 서비스 플랜이 **Free**인지 확인하고 적용/배포를 승인합니다.
6. 배포가 완료되면 Render가 제공하는 `https://서비스이름.onrender.com` 주소를 엽니다.
7. `https://서비스이름.onrender.com/api/health`에 `{"ok":true,...}` 형태의 응답이 나오면 API도 실행 중입니다.

이 프로젝트의 Blueprint는 다음을 자동 설정합니다.

- Node.js 웹 서비스 및 `npm start`
- `/api/health` 상태 확인
- 자동 생성 세션 비밀키
- 브라우저 WebRTC 기본 시청자 한도 3명
- 무료 데모의 영상 업로드 제한 100MB

## 3. Roblox 로그인 켜기 (OAuth 앱 설정 후)

1. Roblox Creator Hub에서 해당 OAuth 앱을 편집하고 **Permission Scopes**에 `openid`와 `profile`을 모두 선택합니다. `profile`을 선택하려면 `openid`도 선택해야 합니다.
2. Redirect URI를 실제 Render 도메인에 맞춰 정확히 등록합니다.
   `https://lantern-roblox-live.onrender.com/auth/roblox/callback`
3. Render Dashboard → 해당 서비스 → **Environment**에서 `ROBLOX_CLIENT_ID`와 `ROBLOX_REDIRECT_URI`를 확인합니다. 이 배포에는 두 값이 이미 설정되어 있습니다.
4. 서버 백엔드에서 비밀값을 보관하는 confidential-client 방식으로 OAuth 앱을 운용한다면, Creator Hub의 해당 앱 Client Secret을 `ROBLOX_CLIENT_SECRET` 환경 변수로 추가합니다. 이 값은 Render에만 입력하고 GitHub나 채팅에 올리지 않습니다.
5. 저장 후 새 배포가 `Live`가 되면 LANTERN에서 새 로그인 흐름을 시작합니다.

**권한 오류 해결:** Roblox 화면에 `이 애플리케이션에는 허용되지 않는 범위: openid`가 나오면 Creator Hub 앱 권한에서 `openid`를 허용해야 합니다. Redirect URI나 웹사이트 디자인을 바꿔서는 해결되지 않습니다.

## 4. 무료 플랜에서 가능한 기능과 제한

- 웹사이트, 기본 API, Roblox OAuth(키 등록 후), 작은 테스트 업로드, 기본 WebRTC 라이브 신호 기능을 실행할 수 있습니다.
- 브라우저 방송은 WebRTC P2P 방식이며 기본 시청자는 3명입니다. 영상은 방송자 PC에서 각 시청자에게 직접 전송되므로 시청자 수가 늘수록 방송자의 업로드 속도와 CPU 부담도 커집니다.
- OBS RTMP/HLS는 별도 인터넷 공개 MediaMTX 서버/VPS가 필요합니다. Render 웹 서비스는 공개 인터넷에서 HTTP 포트 하나만 받으므로 OBS RTMP TCP 1935를 직접 받을 수 없습니다. 미디어 서버 구성과 `RTMP_SERVER_URL`, `HLS_BASE_URL` 설정은 `docs/OBS_MIN_100_KO.md`를 참고하세요. v1.0.0부터 서버 주소가 아직 없어도 방송 방과 스트림 키는 발급되지만, 실제 OBS 송출은 공개 MediaMTX 서버 및 주소 설정 완료 전까지 연결되지 않습니다. `OBS_FINAL_SETUP_KO.md`를 참고하세요.
- 라이브 방송은 Roblox 팔로워 100명 이상만 시작할 수 있습니다. API가 실제 Roblox 공개 팔로워 수를 서버 측에서 확인합니다.
- Render 무료 웹 서비스는 15분 유휴 후 절전될 수 있으며, 다시 접속할 때 콜드 스타트가 발생합니다.
- 무료 인스턴스의 파일 시스템은 영구 저장소가 아닙니다. 재시작/재배포/절전 과정에서 SQLite 데이터와 업로드 파일이 사라질 수 있습니다. Moments를 장기간 보관하려면 유료 서비스의 Persistent Disk 또는 별도 영구 데이터/파일 스토리지가 필요합니다. 자세한 내용은 `docs/PERSISTENT_STORAGE_KO.md`를 확인하세요.
- 무료 인스턴스 시간 및 아웃바운드 대역폭에는 월별 한도가 있습니다. **특히 Render는 무료 아웃바운드 대역폭을 초과하면 추가 사용료가 청구될 수 있다고 안내합니다.** 무료 사용량 안에서만 테스트하고 대시보드의 사용량/결제 화면을 확인하세요. 유료 플랜으로 변경하지 마세요.

공식 안내: [Render Free](https://render.com/docs/free), [Render 첫 배포](https://render.com/docs/your-first-deploy), [Blueprint 설정](https://render.com/docs/blueprint-spec).

## 5. 문제 해결

- **Build failed:** Render 로그에서 Node/npm 오류를 확인합니다. 프로젝트는 Node.js 22.5 이상을 요구합니다.
- **서비스는 뜨지만 Roblox 로그인이 안 됨:** OAuth Client ID와 Redirect URI가 한 글자도 다르지 않은지 확인합니다.
- **처음 접속이 오래 걸림:** 무료 서버가 절전 상태에서 깨어나는 중일 수 있습니다.
- **업로드한 영상/데이터가 사라짐:** 무료 인스턴스 로컬 파일이 영구 저장되지 않는 제한입니다. 장기 공개 서비스로 전환하려면 영구 디스크(또는 영구 DB와 객체 스토리지), 백업을 추가해야 합니다. 무료 Render 서비스에서는 영구 디스크를 사용할 수 없습니다.
- **다른 네트워크에서 방송 연결이 안 됨:** 일부 네트워크는 TURN 중계가 필요합니다. TURN은 별도 서비스와 트래픽 비용이 발생할 수 있습니다.
