# LANTERN : Roblox Live — v1.1.0 패키지 점검 상태

## Moments 화면/상호작용 변경

- Moments 페이지를 9:16 세로형 피드로 변경하고, 현재 화면에 들어온 영상만 자동 재생하도록 했습니다.
- 각 영상에서 좋아요, 댓글, 크리에이터 팔로우, 링크 공유, 음소거 및 신고를 사용할 수 있습니다.
- 댓글 창에는 Roblox 표시 이름과 @사용자 이름을 표시하고 댓글 좋아요/싫어요 반응을 제공합니다.
- 댓글 제출 후 목록 재조회가 끝나면 완료 안내를 표시합니다.

## OBS RTMP 변경

- 새 방송은 OBS 외부 송출(RTMP)을 기본 선택합니다. 방송 방 생성 응답에 서버 주소와 스트림 키를 반환합니다.
- Render 미디어 서버 주소가 아직 등록되지 않아도 키 발급은 막지 않습니다. 이 경우 `rtmp://YOUR_PUBLIC_IP_OR_DOMAIN:1935` 자리표시자를 보여주고 실제 송출을 위해 설정해야 할 사항을 함께 표시합니다.
- 기존 사이트 방송(WebRTC) 세션에서 `방송 설정`을 열어 OBS RTMP 방식으로 전환하고 새 키를 발급할 수 있습니다. 이 전환은 기존 브라우저 송출을 중단하고 OBS 접속을 기다립니다.
- 키 재발급은 이전 키를 즉시 무효화합니다. 키 원문은 해시로만 DB에 저장되며 재표시할 수 없어 새로 발급합니다.
- 방송 설정 화면을 닫아도 방송 방은 유지되며, 방송 종료는 별도 버튼과 확인 단계로만 진행됩니다.

## 실제 송출에 반드시 필요한 설정

- 스트림 키 발급과 외부 미디어 서버 수신은 별개입니다. Render Free 웹 서비스는 공개 RTMP TCP 1935를 직접 받을 수 없으므로 별도 공개 MediaMTX 서버가 필요합니다.
- Windows PC용 `START_PC_MEDIA_SERVER.bat`, HLS HTTPS 터널용 `START_HLS_TUNNEL.bat`, `docker-compose.media-server.yml`, `mediamtx/mediamtx.production.yml`을 포함했습니다. CGNAT 환경에서 사용할 VPS용 Docker Compose와 Caddy 자동 HTTPS 설정도 추가했습니다.
- 실제 송출 전에 Render 환경 변수 `RTMP_SERVER_URL`(공인 IP/DDNS와 TCP 1935) 및 `HLS_BASE_URL`(HTTPS HLS 주소)을 설정하고 재배포해야 합니다. Quick Tunnel은 HLS HTTP만 연결하며 RTMP 포트는 공유기 포트포워딩 또는 공개 VPS가 필요합니다.
- 상세 설명: `OBS_FINAL_SETUP_KO.md`

## Moments 및 저장 데이터

- v0.9.0에서 추가한 Moments 즉시 공개와 `LANTERN_DATA_DIR` 저장 경로 지원을 유지했습니다.
- Render Free는 영구 디스크를 제공하지 않으므로 재배포 후 영상 보존이 보장되지 않습니다. 지속 보존은 별도 영구 저장소가 필요합니다.

## 점검 상태

- v1.1.0에서 `node --check server.js`, `node --check public/app.js` 통과

- `node --check server.js` 통과
- `node --check public/app.js` 통과
- `docker-compose.yml`, `docker-compose.media-server.yml`, `docker-compose.vps.yml`, MediaMTX YAML, Render Blueprint YAML 파싱 통과
- 배포 전 ZIP 내부 파일/설정 점검 수행
- 이 환경에서는 외부 RTMP 송출, OBS 연결, Cloudflare/공유기 포트포워딩, 실제 사이트 계정으로 실시간 송출 테스트를 할 수 없습니다. Docker가 이 빌드 환경에 설치되어 있지 않아 컨테이너 실행 통합 테스트는 하지 못했습니다. 따라서 실제 방송 성공을 검증했다고 주장하지 않습니다.

## 게시

`PUBLISH_TO_GITHUB.bat`을 실행하면 설정된 GitHub 저장소 `main` 브랜치에 프로젝트를 게시할 수 있습니다. GitHub 인증 및 게시 승인이 필요합니다. 새 커밋이 들어가면 Render가 자동 배포를 시작합니다.

`.env`, `.data`, `node_modules`, OAuth 비밀값 및 실제 스트림 키는 ZIP에 포함하지 않습니다.
