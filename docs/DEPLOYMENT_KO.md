# LANTERN 배포 안내

현재 라이브 전송은 브라우저 화면 공유(WebRTC) 방식입니다. 웹사이트/API는 HTTPS로 제공해야 하며, 방송자는 브라우저에서 Roblox 게임 창을 직접 선택합니다.

Render 배포는 저장소의 `render.yaml`을 사용합니다. Roblox OAuth의 Client ID, Client Secret(앱 유형에 따라 필요), Redirect URI와 SESSION_SECRET을 Render 환경 변수로 설정합니다.

## 네트워크

시그널링과 채팅은 HTTPS API/SSE를 사용합니다. 영상과 오디오는 WebRTC P2P로 전송합니다. 기본 STUN 서버를 사용하며, 일부 NAT/회사망/통신사 공유기에서는 TURN 중계 서버가 필요합니다. TURN이 필요한 환경에서는 `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`을 설정하세요. 기본 동시 시청자 수는 3명입니다.

## 데이터 저장

Render Free의 로컬 파일은 영구 저장소가 아닙니다. SQLite와 업로드 영상을 재배포 이후에도 유지하려면 영구 볼륨 또는 외부 데이터베이스/오브젝트 스토리지를 연결해야 합니다.
