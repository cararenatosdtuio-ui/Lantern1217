# LANTERN Moments 영구 보관 설정

## 왜 배포할 때 영상이 사라졌나요?

현재 앱은 SQLite 데이터베이스(`lantern.sqlite`)와 업로드 영상(`uploads/`)을 하나의 데이터 디렉터리에 저장합니다. 기본 경로는 프로젝트의 `.data`입니다. Render Free 웹 서비스의 파일 시스템은 임시(ephemeral)이므로 서비스가 재시작·재배포·절전되면 이 데이터가 사라집니다. 소스코드만 고쳐서는 Free 플랜에 영구 저장을 만들 수 없습니다.

Render 공식 안내: https://render.com/docs/free · https://render.com/docs/disks

## 이 버전의 저장 경로 변경

서버는 `LANTERN_DATA_DIR` 환경 변수가 있으면 해당 절대 경로 아래에 DB와 업로드 파일을 저장합니다. 예를 들어 `/var/data/lantern`을 사용하면 다음과 같습니다.

- 데이터베이스: `/var/data/lantern/lantern.sqlite`
- 영상 파일: `/var/data/lantern/uploads/`
- 세션 서명 키: `/var/data/lantern/.session-secret`

환경 변수가 없으면 로컬 개발을 위해 기존 `.data` 경로를 사용합니다. Production 환경에서 변수가 없으면 서버 로그에 데이터가 임시 저장된다는 경고가 표시됩니다. `/api/health`의 `storage.persistentPathConfigured`로 경로 설정 여부도 확인할 수 있습니다. 이 값은 경로가 설정되었는지를 나타내며, Render Dashboard에서 실제 Disk가 부착되었는지는 별도로 확인해야 합니다.

## Render에서 영구 저장소 사용하기

Render 공식 문서 기준으로 Persistent Disk는 유료 Web Service에만 부착할 수 있고 Free Web Service에는 부착할 수 없습니다. 유료 플랜 비용이 발생하므로 이 프로젝트가 임의로 플랜을 변경하지 않습니다.

현재 확인된 운영 서비스는 Render Free 플랜이며 디스크가 없습니다. 이 상태에서는 Moments와 댓글 데이터가 재배포/재시작 후 보존되지 않을 수 있습니다. 아래 설정은 유료 서비스 비용이 발생할 수 있으며 사용자의 비용 승인이 필요합니다.

1. Render Dashboard에서 `lantern-roblox-live` 서비스를 엽니다.
2. 서비스의 **Disks** 페이지에서 **Add Disk**를 선택합니다.
3. 최소 필요한 크기를 선택하고 Mount Path를 `/var/data`로 지정합니다.
4. 서비스의 **Environment**에 `LANTERN_DATA_DIR=/var/data/lantern`을 추가합니다. 기존 `SESSION_SECRET`, Roblox OAuth 변수는 그대로 둡니다.
5. 저장 후 배포가 Live가 될 때까지 기다립니다.
6. `https://lantern-roblox-live.onrender.com/api/health`에서 `storage.persistentPathConfigured: true`를 확인하고 Render Disks 화면에서 실제 디스크 상태도 확인합니다.

주의: 기존 Free 인스턴스의 `.data` 파일은 디스크가 없으면 영구 보관되지 않습니다. 이전 배포에서 이미 지워진 영상은 이 프로그램이 복구할 수 없습니다. 현재 실행 중인 데이터의 디스크 이전이 필요하다면 **디스크를 먼저 부착한 다음** 기존 데이터를 복사하는 작업을 별도로 진행해야 합니다.

## 배포할 때 데이터 보호

- 소스 배포 스크립트는 `.data`, `.env`, `node_modules`, Git 인증정보를 GitHub에 복사하지 않습니다.
- DB와 업로드 파일을 코드 저장소와 분리하므로, 앱 코드 업데이트가 영상 저장 폴더를 덮어쓰지 않습니다.
- 한 개의 Render 서비스 인스턴스가 SQLite 디스크를 사용하도록 유지하세요. Persistent Disk는 여러 인스턴스에서 동시에 공유하는 용도가 아닙니다.
- 디스크는 백업 정책도 함께 운영하세요. Render는 디스크 스냅샷과 복구 기능을 안내하지만, 업로드 원본의 별도 백업을 권장합니다.
