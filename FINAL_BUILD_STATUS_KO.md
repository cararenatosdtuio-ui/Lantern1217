# LANTERN : Roblox Live — v0.9.0 빌드 상태

## 이번 수정

- 새 Moments 업로드는 검증 완료 후 즉시 `approved`로 저장되어 공개 피드에 나타납니다.
- 업로드 완료 후 Moments 화면으로 이동하고, 피드를 캐시 없이 다시 불러옵니다.
- SQLite DB, 업로드 영상, 세션 키 저장 위치를 `LANTERN_DATA_DIR`로 지정할 수 있습니다.
- Render Free에서 데이터가 사라지는 이유와 Persistent Disk 설정법을 한국어 안내에 추가했습니다.
- OBS 스트림 키 요청은 미디어 서버 미설정과 방송 transport 불일치를 구분해 구체적인 오류로 응답합니다.
- OBS 서버가 연결되지 않은 경우 UI에서 스트림 키 발급을 시도하지 않습니다. OBS 미디어 서버가 설정되면 새 방송 생성 시 OBS 방식이 기본 선택됩니다.

## 자동 점검

- `node --check server.js` 통과
- `node --check public/app.js` 통과
- ZIP 생성 전 파일 구조와 주요 변경 지점 검사 필요
- npm 의존성 설치가 이 실행 환경에서 시간 초과되어 Express 통합 테스트는 수행하지 못함

## 현재 공개 서비스에서 확인된 제한

- Render 서비스는 `Free` 플랜이며 persistent disk가 없습니다. 환경 변수 이름 목록에도 `RTMP_SERVER_URL`, `HLS_BASE_URL`, `LANTERN_DATA_DIR`이 없습니다. 따라서 현재 운영 사이트에서 OBS 외부 방송과 배포 후 Moments 영구 보존은 아직 활성화되어 있지 않습니다.
- Render Free의 파일 시스템은 재시작/재배포/절전 때 사라집니다. 무료 상태로는 소스 코드만 수정해서 영구 보존을 보장할 수 없습니다. `docs/PERSISTENT_STORAGE_KO.md` 설정이 필요합니다.
- OBS는 공개 RTMP 인입과 HTTPS HLS를 제공하는 MediaMTX 서버가 필요합니다. `docs/OBS_MIN_100_KO.md` 참고.
- 이 패키지는 아직 GitHub `main`에 게시되지 않았으며 Render 배포에도 반영되지 않았습니다.
- 기존 Free 인스턴스에 이미 없어진 Moments 데이터는 이 소스 패키지에서 복구할 수 없습니다.

## 배포 스크립트

Windows에서 압축을 풀고 `PUBLISH_TO_GITHUB.bat`를 실행하면 등록된 GitHub 저장소의 `main`에 변경사항을 게시합니다. GitHub 인증이 필요하며 Git Credential Manager가 브라우저 인증 창을 띄울 수 있습니다. 게시 성공 후 Render 자동 배포가 진행됩니다. 다만 영구 디스크 설정을 먼저 마친 후 배포해야 Moments 데이터 보존이 가능합니다.

`.env`, `.data`, `node_modules`, OAuth 비밀값, 스트림 키는 패키지에 포함하지 않습니다.
