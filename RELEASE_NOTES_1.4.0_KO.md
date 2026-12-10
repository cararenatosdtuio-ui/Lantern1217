# LANTERN : Roblox Live v1.4.0

## 방송 연결 안정화
- TURN 중계 서버의 동적 ICE credentials API를 서버에서 불러오도록 지원합니다. API key는 브라우저에 전달되지 않습니다.
- `METERED_TURN_CREDENTIALS_URL` Render 환경 변수를 추가했습니다.
- TURN API가 일시적으로 실패하면 마지막 캐시된 ICE 설정 또는 STUN 직접 연결로 fallback합니다.
- 방송자와 시청자 화면에 ICE 연결 실패 원인을 더 구체적으로 표시합니다.
- ICE candidate pooling을 활성화했습니다.

## 방송 시작 절차 안정화
- 방송 자격 확인 후 방송 생성/시작 시 Roblox 팔로워 수를 연속으로 강제 조회하지 않고 기존 1분 캐시를 재사용합니다.
- 불필요한 Roblox API 호출로 방송 생성/시작이 막힐 가능성을 줄였습니다.

## 필수 설정
외부 네트워크에서 안정적으로 시청하려면 Render 환경 변수 `METERED_TURN_CREDENTIALS_URL`에 Metered Open Relay의 credentials endpoint 전체 URL을 등록해야 합니다. 이 값은 비밀값이므로 공개 저장소에 커밋하지 마세요.
