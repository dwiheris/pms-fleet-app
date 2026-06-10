$ErrorActionPreference = 'Stop'

$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$toolsDir = Join-Path $projectDir 'tools'
$cloudflared = Join-Path $toolsDir 'cloudflared.exe'
$python = Join-Path (Split-Path -Parent $projectDir) '.venv\Scripts\python.exe'
$waitress = Join-Path (Split-Path -Parent $projectDir) '.venv\Scripts\waitress-serve.exe'

Set-Location $projectDir

if (-not (Test-Path $python)) {
    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if (-not $pythonCommand) {
        throw 'Python tidak ditemukan. Jalankan run.bat terlebih dahulu.'
    }
    $python = $pythonCommand.Source
}

if (-not (Test-Path $cloudflared)) {
    New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null
    Write-Host 'Mengunduh Cloudflare Tunnel dari GitHub resmi...' -ForegroundColor Cyan
    $downloadUrl = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
    Invoke-WebRequest -Uri $downloadUrl -OutFile $cloudflared
}

Write-Host 'Memastikan server Waitress tersedia...' -ForegroundColor Cyan
& $python -m pip install -r requirements.txt --quiet
if (-not (Test-Path $waitress)) {
    $waitressCommand = Get-Command waitress-serve -ErrorAction SilentlyContinue
    if (-not $waitressCommand) {
        throw 'Waitress tidak ditemukan setelah instalasi dependencies.'
    }
    $waitress = $waitressCommand.Source
}

$username = Read-Host 'Username online (tekan Enter untuk bks)'
if ([string]::IsNullOrWhiteSpace($username)) {
    $username = 'bks'
}

$securePassword = Read-Host 'Buat password online' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
}

if ([string]::IsNullOrWhiteSpace($password) -or $password.Length -lt 8) {
    throw 'Password harus memiliki minimal 8 karakter.'
}

$env:BKS_REPORT_USER = $username
$env:BKS_REPORT_PASSWORD = $password
$env:BKS_SECRET_KEY = [Guid]::NewGuid().ToString('N')

$existingListener = Get-NetTCPConnection -LocalPort 5050 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
if ($existingListener) {
    throw 'Port 5050 sedang digunakan. Tutup server lokal lama, lalu jalankan kembali run_online.bat.'
}

$server = Start-Process `
    -FilePath $waitress `
    -ArgumentList '--listen=127.0.0.1:5050', 'app:app' `
    -WorkingDirectory $projectDir `
    -WindowStyle Hidden `
    -PassThru

try {
    Start-Sleep -Seconds 2
    if ($server.HasExited) {
        throw 'Server aplikasi gagal dijalankan.'
    }

    Write-Host ''
    Write-Host '============================================================' -ForegroundColor DarkBlue
    Write-Host ' BKS Fleet PMS Report ONLINE' -ForegroundColor White
    Write-Host " Username : $username" -ForegroundColor White
    Write-Host ' URL HTTPS akan muncul di bawah dengan akhiran trycloudflare.com' -ForegroundColor Yellow
    Write-Host ' Biarkan jendela ini tetap terbuka selama aplikasi digunakan.' -ForegroundColor Yellow
    Write-Host ' Tekan Ctrl+C untuk menghentikan akses online.' -ForegroundColor Yellow
    Write-Host '============================================================' -ForegroundColor DarkBlue
    Write-Host ''

    & $cloudflared tunnel --url http://127.0.0.1:5050
}
finally {
    if ($server -and -not $server.HasExited) {
        Stop-Process -Id $server.Id -Force
    }
    Remove-Item Env:BKS_REPORT_PASSWORD -ErrorAction SilentlyContinue
}
