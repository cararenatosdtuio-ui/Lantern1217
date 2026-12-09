# GitHub 업로드 안내 (한국어)

1. ZIP 파일을 Windows에서 완전히 압축 해제합니다.
2. 프로젝트 폴더 안의 `PUBLISH_TO_GITHUB.bat`을 더블클릭합니다.
3. 이 배포기는 경로에 공백이나 괄호가 있어도 안전하게 처리하도록 PowerShell 스크립트(`PUBLISH_TO_GITHUB.ps1`)를 사용합니다. 임시 복제 폴더는 Windows TEMP 경로에 고유한 이름으로 생성합니다.
4. Git for Windows가 설치되어 있지 않다면 공식 설치 페이지(https://git-scm.com/download/win)에서 설치한 뒤 배치 파일을 다시 실행합니다.
5. Git Credential Manager가 GitHub 로그인 창을 띄우면 브라우저에서 직접 로그인하고 권한을 승인하세요.
6. `SUCCESS: the prepared project was pushed to GitHub.`가 나오면 업로드가 끝난 것입니다. Render 자동 배포가 켜져 있으면 새 배포가 시작됩니다.

보안: `.env`, `.env.*`(단, 안전한 예시 파일 `.env.example`은 포함), `.data`, `node_modules`, 인증서/키 파일은 복사 대상에서 제외됩니다. Roblox Client Secret, 비밀번호, 쿠키, API 키를 소스 코드나 GitHub에 올리지 마세요.

이 스크립트는 GitHub 계정에 로그인하거나 보안 승인을 우회하지 않습니다. Git Credential Manager가 공식 로그인 창을 열면 사용자가 직접 인증해야 합니다.

문제가 발생하면 창에 표시된 오류 문구를 확인하세요. 인증 정보나 비밀 키를 복사해서 공유하지 마세요. 실패한 경우 임시 복제 폴더는 진단을 위해 남겨 둡니다.
