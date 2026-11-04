$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$api = Join-Path $root "backend"
$web = Join-Path $root "frontend"
$envFile = Join-Path $api ".env"

if (-not (Test-Path $envFile)) {
  Write-Host "First copy backend\.env.example to backend\.env and add your NEW private Atlas and JWT values." -ForegroundColor Yellow
  Read-Host "Press Enter to close"
  exit 1
}

$apiCommand = "Set-Location -LiteralPath '$api'; npm run dev"
$webCommand = "Set-Location -LiteralPath '$web'; npm run dev -- --host 127.0.0.1 --port 5175 --strictPort"
Start-Process powershell.exe -ArgumentList @("-NoExit", "-Command", $apiCommand)
Start-Process powershell.exe -ArgumentList @("-NoExit", "-Command", $webCommand)
Start-Sleep -Seconds 3
Start-Process "http://127.0.0.1:5175"

