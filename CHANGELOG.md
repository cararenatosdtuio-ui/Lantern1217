
## 1.5.0 — OBS RTMP broadcasting restored
- Switched new live sessions to OBS Studio RTMP.
- Restored per-live stream-key issuance and rotation.
- Restored MediaMTX HTTP publish/read authentication.
- Added HLS playback on the live viewer with Hls.js and native Safari HLS.
- Kept live-chat floating messages over the live video.
- Re-added Windows MediaMTX and HTTPS HLS tunnel setup assets.
# LANTERN : Roblox Live - 변경 기록

## v1.3.0
- 새 방송은 브라우저의 Roblox 게임 화면 공유(WebRTC)로만 생성하도록 서버 강제
- 방송 생성, 방송 관리, 시청 화면에서 외부 송출 경로와 스트림 키 UI 제거
- 외부 RTMP/HLS 미디어 서버 구성 및 인증 경로 제거
- 시청자 채팅을 방송 영상 위의 실시간 말풍선으로 표시
- TURN 설정 항목을 유지해 직접 연결이 제한된 네트워크에서 중계 서버를 연결할 수 있도록 함

## v1.2.0
- Moments 세로형 피드 및 댓글/반응 상호작용 개선
- 라이브 시청 영상 위 채팅 오버레이 초기 구현

## v1.1.0 이전
- Roblox OAuth 로그인, 영상 업로드/댓글, 채널 공지, WebRTC 시그널링, 라이브 채팅 기능을 추가했습니다.
