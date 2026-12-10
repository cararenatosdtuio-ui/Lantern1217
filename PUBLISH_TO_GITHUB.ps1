$ErrorActionPreference = 'Stop'
$repoUrl = 'https://github.com/cararenatosdtuio-ui/Lantern1217.git'
$sourceDir = $PSScriptRoot
$workDir = Join-Path ([IO.Path]::GetTempPath()) ('LANTERN1217-publish-' + [guid]::NewGuid().ToString('N'))
$keepCloneOnFailure = $false

function Invoke-Git {
    param([Parameter(Mandatory = $true)][string[]]$GitArgs)
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Git command failed with exit code $LASTEXITCODE : git $($GitArgs -join ' ')"
    }
}

try {
    Write-Host '================================================' -ForegroundColor Cyan
    Write-Host '  LANTERN : Roblox Live - v1.8.0 GitHub Publisher' -ForegroundColor Cyan
    Write-Host '================================================' -ForegroundColor Cyan
    Write-Host ''
    Write-Host 'Target: https://github.com/cararenatosdtuio-ui/Lantern1217'
    Write-Host 'The clone is created in the Windows TEMP folder.'
    Write-Host 'Local TURN secrets and generated turnserver.conf are excluded from GitHub.'
    Write-Host '.env, .data, node_modules, and credential/private-key files are excluded.'
    Write-Host 'Git Credential Manager may open a browser for GitHub sign-in.'
    Write-Host ''

    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        throw 'Git for Windows was not found. Install it from https://git-scm.com/download/win and run this publisher again.'
    }

    Write-Host '[1/5] Cloning main into a unique temporary folder...'
    Invoke-Git -GitArgs @('clone', '--depth', '1', '--branch', 'main', $repoUrl, $workDir)

    Write-Host '[2/5] Copying the prepared project files...'
    $robocopyArgs = @(
        $sourceDir, $workDir,
        '/MIR', '/R:2', '/W:1',
        '/XD', '.git', '.data', 'node_modules',
        '/XF', '.env', '.env.*', '*.pem', '*.key', '*.p12', '*.pfx', 'turnserver.conf'
    )
    & robocopy @robocopyArgs | Out-Host
    $robocopyExit = $LASTEXITCODE
    if ($robocopyExit -ge 8) {
        throw "Robocopy failed with exit code $robocopyExit."
    }
    $envExample = Join-Path $sourceDir '.env.example'
    if (Test-Path -LiteralPath $envExample) {
        Copy-Item -LiteralPath $envExample -Destination (Join-Path $workDir '.env.example') -Force
    }

    Write-Host '[3/5] Preparing the main branch...'
    Push-Location -LiteralPath $workDir
    try {
        Invoke-Git -GitArgs @('checkout', 'main')

        Write-Host '[4/5] Creating a commit...'
        Invoke-Git -GitArgs @('add', '-A')
        & git diff --cached --quiet
        $diffExit = $LASTEXITCODE
        if ($diffExit -eq 1) {
            Invoke-Git -GitArgs @('config', 'user.name', 'LANTERN Project Publisher')
            Invoke-Git -GitArgs @('config', 'user.email', 'lantern-project-publisher@users.noreply.github.com')
            Invoke-Git -GitArgs @('commit', '-m', 'Release LANTERN Live browser screen-share with self-hosted Coturn TURN v1.8.0')
        } elseif ($diffExit -eq 0) {
            Write-Host 'No file changes detected; the remote branch already matches this package.'
        } else {
            throw "git diff --cached failed with exit code $diffExit."
        }

        Write-Host '[5/5] Pushing main to GitHub...'
        Invoke-Git -GitArgs @('push', 'origin', 'main')
    }
    finally {
        Pop-Location
    }

    Write-Host ''
    Write-Host 'SUCCESS: the prepared project was pushed to GitHub.' -ForegroundColor Green
    Write-Host 'Render auto-deploy should start because the service is configured for main-branch auto-deploy.'
    Write-Host 'Repository: https://github.com/cararenatosdtuio-ui/Lantern1217'
    Start-Process 'https://github.com/cararenatosdtuio-ui/Lantern1217'
}
catch {
    $keepCloneOnFailure = $true
    Write-Host ''
    Write-Host '[ERROR] Publishing stopped:' -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host 'No GitHub password, token, .env file, or private key is requested by this script.'
    if (Test-Path -LiteralPath $workDir) {
        Write-Host "Temporary clone retained for troubleshooting: $workDir"
    }
    exit 1
}
finally {
    if (-not $keepCloneOnFailure -and (Test-Path -LiteralPath $workDir)) {
        Remove-Item -LiteralPath $workDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

exit 0
