# LANTERN : Roblox Live v1.5.0

현재 소스의 새 방송 기본 방식은 OBS Studio RTMP입니다. OBS에서 송출한 영상은 MediaMTX HLS를 통해 LANTERN 시청 페이지에서 재생됩니다. 채팅 말풍선은 플레이어 영상 위에 오버레이됩니다.

실제 운영 전 `OBS_FINAL_SETUP_KO.md`에 따라 공개 MediaMTX 서버를 준비하고 Render 환경 변수 `RTMP_SERVER_URL`, `HLS_BASE_URL`을 설정해야 합니다. Render Free 서비스 자체는 raw RTMP TCP/1935 수신 서버가 아닙니다.
