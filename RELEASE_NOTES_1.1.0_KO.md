# LANTERN : Roblox Live — v1.1.0 수정 내역

## Moments

- 세로형 9:16 영상 피드, 위/아래 스크롤 스냅, 현재 보이는 영상 자동 재생을 적용했습니다.
- 영상별 좋아요, 댓글, 크리에이터 팔로우, 공유, 음소거, 신고 버튼을 추가했습니다.
- 댓글은 Roblox 표시 이름과 사용자명을 보여주며 좋아요/싫어요 반응을 지원합니다.
- 댓글 등록 후 서버 응답과 목록 재조회가 끝나면 완료 안내를 띄웁니다.
- 업로드 완료 후 Moments 페이지로 이동하며 목록을 다시 불러옵니다. 업로드 시간은 파일 크기, 네트워크, 영상 검사 시간에 따라 달라질 수 있습니다.

## OBS / 실제 송출에 필요한 외부 미디어 서버

LANTERN 서버는 OBS 스트림 키를 발급하고 MediaMTX 인증을 검증합니다. 하지만 웹앱 호스팅(Render Free) 자체는 RTMP 1935 포트를 열어 OBS 송출을 받는 미디어 서버가 아닙니다. 실제 송출에는 공인 주소로 접근할 수 있는 MediaMTX 서버가 별도로 필요합니다.

Render 서비스의 현재 확인된 환경 변수에는 `RTMP_SERVER_URL`, `HLS_BASE_URL`이 없습니다. 두 값을 임의로 채우면 안 되므로 이 소스에서는 기본 주소를 만들어 성공한 것처럼 표시하지 않습니다. 미디어 서버를 실제로 가동한 뒤 다음 값을 Render 환경 변수에 넣어야 합니다.

```env
RTMP_SERVER_URL=rtmp://공인-미디어-서버-주소:1935
HLS_BASE_URL=https://HLS-도메인
```

MediaMTX HLS 도메인은 HTTPS로 공개하고 8888 포트 자체는 인터넷에 직접 노출하지 않는 구성을 권장합니다. 공식 MediaMTX 문서의 HTTP 인증 payload 방식(`user`, `password`, `action`, `path`, `protocol`, `query`)을 기준으로 인증 라우트를 유지했습니다.

## Moments / 댓글 데이터 보존

현재 Render 서비스는 Free 플랜이며 persistent disk가 연결되어 있지 않습니다. 이 상태에서는 재배포/재시작 때 SQLite DB와 업로드 파일이 사라질 수 있어 업데이트 뒤 모먼츠가 삭제되는 현상을 코드만으로 없앨 수 없습니다. 영구 보존을 위해서는 Render의 유료 서비스에 persistent disk를 연결하거나, 영구 DB와 오브젝트 스토리지를 사용해야 합니다. 이 릴리스는 요금이 발생하는 리소스를 임의로 생성하거나 플랜을 변경하지 않았습니다.

Render 문서: https://render.com/docs/disks · https://render.com/docs/free
MediaMTX 인증 문서: https://mediamtx.org/docs/features/authentication

## 배포 상태

이 ZIP은 수정된 소스 묶음입니다. GitHub `main` 반영 및 Render 새 배포는 GitHub 쓰기 권한 연결과 미디어 서버 주소 설정이 필요하며, 이 패키지 생성만으로 원격 저장소/운영 사이트가 변경되지는 않습니다.
