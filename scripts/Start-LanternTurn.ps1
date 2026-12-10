$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$TurnDir = Join-Path $Root 'turn'
$SecretFile = Join-Path $Root '.env.turn'
$RenderEnvFile = Join-Path $Root '.env.turn.render'
$ConfigTemplate = Join-Path $TurnDir 'turnserver.conf.template'
$ConfigFile = Join-Path $TurnDir 'turnserver.conf'
$SiteBase = 'https://lantern-roblox-live.onrender.com'
$RefreshSeconds = 180

function Write-Utf8NoBom([string]$Path, [string]$Content) {
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $encoding)
}

function Get-PublicIPv4 {
    $value = (Invoke-RestMethod -Uri 'https://api.ipify.org' -TimeoutSec 15).ToString().Trim()
    $parsed = $null
    if (-not [System.Net.IPAddress]::TryParse($value, [ref]$parsed) -or $parsed.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) {
        throw '공인 IPv4 주소를 확인하지 못했습니다.'
    }
    return $value
}

function New-TurnSecret {
    $bytes = New-Object byte[] 48
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
}

function Ensure-Secret {
    $secret = $null
    if (Test-Path -LiteralPath $SecretFile) {
        $line = Get-Content -LiteralPath $SecretFile | Where-Object { $_ -match '^TURN_SHARED_SECRET=' } | Select-Object -First 1
        if ($line) { $secret = $line.Substring('TURN_SHARED_SECRET='.Length).Trim() }
    }
    if (-not $secret -or $secret.Length -lt 48) {
        $secret = New-TurnSecret
        Write-Utf8NoBom $SecretFile ("TURN_SHARED_SECRET=$secret`r`n")
        Write-Host '새 TURN 공유 비밀키를 만들었습니다.' -ForegroundColor Green
    }
    Write-Utf8NoBom $RenderEnvFile ("TURN_SHARED_SECRET=$secret`r`n")
    Write-Host "Render에 등록할 파일: $RenderEnvFile" -ForegroundColor Yellow
    Write-Host '이 파일을 GitHub에 올리지 마세요. Render 환경 변수 가져오기에서 이 파일을 사용하세요.' -ForegroundColor Yellow
    return $secret
}

function Ensure-FirewallRules {
    $rules = @(
        @{ Name = 'LANTERN TURN Control UDP 3478'; Protocol = 'UDP'; Port = '3478' },
        @{ Name = 'LANTERN TURN Control TCP 3478'; Protocol = 'TCP'; Port = '3478' },
        @{ Name = 'LANTERN TURN Relay UDP 49160-49200'; Protocol = 'UDP'; Port = '49160-49200' }
    )
    foreach ($rule in $rules) {
        if (-not (Get-NetFirewallRule -DisplayName $rule.Name -ErrorAction SilentlyContinue)) {
            New-NetFirewallRule -DisplayName $rule.Name -Direction Inbound -Action Allow -Protocol $rule.Protocol -LocalPort $rule.Port -Profile Any | Out-Null
        }
    }
}

function Ensure-Docker {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Write-Host 'Docker Desktop이 설치되어 있지 않습니다.' -ForegroundColor Yellow
        Start-Process 'https://www.docker.com/products/docker-desktop/'
        throw 'Docker Desktop을 설치하고 한 번 실행한 뒤 이 파일을 다시 실행하세요.'
    }
    & docker info *> $null
    if ($LASTEXITCODE -ne 0) {
        $candidates = @(
            "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe",
            "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe"
        )
        $desktop = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        if ($desktop) { Start-Process -FilePath $desktop }
        Write-Host 'Docker Desktop 시작을 기다리는 중...' -ForegroundColor Yellow
        $ready = $false
        for ($i = 0; $i -lt 60; $i++) {
            Start-Sleep -Seconds 2
            & docker info *> $null
            if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        }
        if (-not $ready) { throw 'Docker 엔진을 시작하지 못했습니다. Docker Desktop을 열고 다시 실행하세요.' }
    }
}

function Write-TurnConfig([string]$PublicIp, [string]$Secret) {
    $template = Get-Content -LiteralPath $ConfigTemplate -Raw
    $config = $template.Replace('__PUBLIC_IPV4__', $PublicIp).Replace('__TURN_SHARED_SECRET__', $Secret)
    Write-Utf8NoBom $ConfigFile $config
}

function Start-TurnContainer {
    Push-Location $Root
    try {
        & docker compose -f docker-compose.turn.yml up -d
        if ($LASTEXITCODE -ne 0) { throw 'Coturn 컨테이너 시작에 실패했습니다.' }
    } finally { Pop-Location }
}

function Get-LocalIPv4 {
    $route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction Stop | Sort-Object RouteMetric | Select-Object -First 1
    $address = Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction Stop |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        Select-Object -First 1
    if (-not $address) { throw '기본 인터넷 어댑터의 내부 IPv4를 찾지 못했습니다.' }
    return $address.IPAddress
}

function Register-TurnHost([string]$PublicIp, [string]$LocalIp, [string]$Secret) {
    $headers = @{ 'x-lantern-turn-secret' = $Secret }
    $body = @{ host = $PublicIp; localHost = $LocalIp } | ConvertTo-Json -Compress
    try {
        $null = Invoke-RestMethod -Method Post -Uri "$SiteBase/api/internal/turn/register" -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 15
        Write-Host "LANTERN 서버에 TURN 주소를 등록했습니다. (공인: $PublicIp / 내부: $LocalIp)" -ForegroundColor Green
    } catch {
        Write-Host 'LANTERN 등록 대기 중: Render에 TURN_SHARED_SECRET 환경 변수를 먼저 추가해야 합니다.' -ForegroundColor Yellow
    }
}

# Firewall rule creation requires elevation. Relaunch only this setup script as admin.
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    $launchArgs = "-NoLogo -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Elevated"
    Start-Process -FilePath 'powershell.exe' -Verb RunAs -ArgumentList $launchArgs
    exit
}

try {
    Write-Host '==============================================' -ForegroundColor Cyan
    Write-Host ' LANTERN SELF-HOSTED TURN SERVER' -ForegroundColor Cyan
    Write-Host ' Windows 11 + Coturn / No paid relay provider' -ForegroundColor Cyan
    Write-Host '==============================================' -ForegroundColor Cyan

    $secret = Ensure-Secret
    Ensure-Docker
    Ensure-FirewallRules
    $template = Get-PublicIPv4
    Write-TurnConfig $template $secret
    Start-TurnContainer
    $localIp = Get-LocalIPv4
    Register-TurnHost $template $localIp $secret

    Write-Host ''
    Write-Host 'TURN 서버가 실행 중입니다.' -ForegroundColor Green
    Write-Host '이 창을 켜 두세요. 3분마다 공인 IP를 확인하고 LANTERN에 등록합니다.' -ForegroundColor Yellow
    Write-Host '공유기 포트포워딩이 필요합니다: 3478 UDP/TCP, 49160-49200 UDP.' -ForegroundColor Yellow
    Write-Host '중지하려면 이 창에서 Ctrl+C를 누르세요.' -ForegroundColor Yellow

    $lastIp = $template
    while ($true) {
        Start-Sleep -Seconds $RefreshSeconds
        try {
            $currentIp = Get-PublicIPv4
            if ($currentIp -ne $lastIp) {
                Write-Host "공인 IP 변경 감지: $currentIp. TURN 설정을 갱신합니다." -ForegroundColor Yellow
                Write-TurnConfig $currentIp $secret
                Push-Location $Root
                try {
                    & docker compose -f docker-compose.turn.yml restart lantern-turn
                    if ($LASTEXITCODE -ne 0) { throw 'Coturn 재시작 실패' }
                } finally { Pop-Location }
                $lastIp = $currentIp
            }
            $localIp = Get-LocalIPv4
            Register-TurnHost $currentIp $localIp $secret
        } catch {
            Write-Host "주기 점검 실패: $($_.Exception.Message)" -ForegroundColor Red
        }
    }
} catch {
    Write-Host ''
    Write-Host "오류: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host '아무 키나 눌러 종료하세요.'
    $null = $Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown')
    exit 1
}
