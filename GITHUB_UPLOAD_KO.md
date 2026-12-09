# GitHub 업로드 안내 (한국어)

1. ZIP 파일을 Windows에서 완전히 압축 해제합니다.
2. 프로젝트 폴더 안의 `PUBLISH_TO_GITHUB.bat`을 더블클릭합니다.
3. Git for Windows가 설치되어 있지 않다면 열리는 공식 설치 페이지에서 설치한 뒤 배치 파일을 다시 실행합니다.
4. GitHub 로그인 창이 뜨면 브라우저에서 직접 로그인하고 권한을 승인합니다.
5. 명령창에 `SUCCESS: Project files uploaded to GitHub.`가 나오면 업로드가 끝난 것입니다.
6. ChatGPT에 `GitHub 업로드 완료`라고 알려주면 Render 무료 배포를 이어서 진행할 수 있습니다.

보안: `.env`, `.data`, `node_modules`는 `.gitignore`에서 제외됩니다. Client Secret, 비밀번호, 쿠키, API 키를 소스 코드에 넣거나 공개 저장소에 올리지 마세요.

이 스크립트는 GitHub 계정에 로그인하거나 보안 승인을 우회하지 않습니다. Git Credential Manager가 공식 로그인 창을 열어 사용자가 직접 인증해야 합니다.
