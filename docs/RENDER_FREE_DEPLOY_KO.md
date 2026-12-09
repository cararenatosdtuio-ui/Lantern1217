# Render Free 배포

1. GitHub 저장소를 Render에 연결하고 `render.yaml`을 Blueprint로 배포합니다.
2. Render 환경 변수에 Roblox OAuth Client ID, Client Secret(해당 앱 유형에서 요구되는 경우), Redirect URI, SESSION_SECRET을 등록합니다.
3. Roblox OAuth Redirect URI는 `https://<서비스도메인>/auth/roblox/callback`과 정확히 일치해야 합니다.
4. 라이브 방송은 브라우저에서 Roblox 게임 창을 공유하는 WebRTC 방식입니다. 방송/시청 네트워크에 따라 TURN 중계 설정이 필요할 수 있습니다.

## 무료 플랜 한계

- Render Free의 파일시스템은 재시작/재배포 시 영구 저장소로 보장되지 않습니다.
- WebRTC는 직접 연결을 우선하므로 모든 NAT/방화벽에서 연결 성공을 보장하지 않습니다.
- 기본 동시 시청자 제한은 3명입니다.
