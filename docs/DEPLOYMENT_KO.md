# 공개 배포 아키텍처

## 추천 구성

- Web/API: Node.js + Express (별도 앱 런타임)
- Database: 개발은 SQLite, 공개 서비스는 PostgreSQL 권장
- Session/Cache: Redis 권장
- Media: MediaMTX RTMP ingest + HLS playback
- Object Storage: Moments 동영상은 S3 호환 저장소
- CDN: HLS 세그먼트 및 Moment 미디어 전송
- Reverse Proxy: Caddy 또는 Nginx + Let's Encrypt TLS
- Observability: 로그 수집, 오류 추적, 방송 상태 모니터링

## 네트워크

- 웹/API: HTTPS 443
- OBS ingest: RTMP 1935 (운영에서는 RTMPS/TLS 또는 보호된 인입 경로 우선)
- HLS: HTTPS 443 reverse proxy 뒤에서 제공
- HLS CORS: 실제 웹 도메인만 허용
- MediaMTX의 관리자/API/메트릭 포트는 인터넷에 공개하지 않음

## 프로덕션 주의

현재 docker-compose는 개발 및 소규모 테스트용입니다. 공개 인터넷으로 그대로 노출하지 마세요. RTMP는 암호화되지 않은 기본 RTMP입니다. 운영 시 RTMPS 또는 안전한 네트워크 경계, HTTPS, 방화벽, 업로드 바이러스 검사, 스팸 방지, 콘텐츠 검토, 개인정보 정책을 추가해야 합니다.

HLS 송출은 시청자 수와 비트레이트에 비례해 트래픽이 증가합니다. 예를 들어 시청자 100명에게 평균 3 Mbps로 송출하면, 순수 영상 트래픽만 초당 약 300 Mbps가 필요할 수 있습니다. 실제 비용은 시청 시간, CDN 요금, 인코딩과 저장 공간에 따라 달라집니다.
