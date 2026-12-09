# OBS 방송 설정 안내

최신 v1.0.0 스트림 키 발급, OBS RTMP 연결, Windows MediaMTX 실행 및 Render 환경 변수 설정은 프로젝트 루트의 [`OBS_FINAL_SETUP_KO.md`](../OBS_FINAL_SETUP_KO.md)를 확인하세요.

핵심: LANTERN은 방송 세션을 만들고 스트림 키를 발급합니다. OBS RTMP 송출 수신과 HLS 재생에는 공개 MediaMTX 서버가 별도로 필요합니다. Render Free 웹 서비스는 RTMP TCP 1935 인입을 직접 제공하지 않습니다.
