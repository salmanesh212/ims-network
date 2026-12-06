# Local development helper for Windows (not used by CI or Vercel).
#
# Docker Desktop on Windows can crash at start-up with
#   "remove ...\Docker\run\dockerInference: The file cannot be accessed by the system"
# after an unclean shutdown or sleep: AF_UNIX socket files left behind become
# inaccessible reparse points that Docker cannot delete.
#
# This script moves the affected folders aside (it deletes nothing), then starts
# Docker Desktop and waits for the engine. Usage:  npm run local:docker
$ErrorActionPreference = "Stop"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$folders = @(
  (Join-Path $env:LOCALAPPDATA "Docker\run"),
  (Join-Path $env:LOCALAPPDATA "docker-secrets-engine")
)

# Windows PowerShell 5.1 turns native stderr into a terminating error under "Stop",
# so probe the engine with a local "Continue" preference.
function Test-Engine {
  $ErrorActionPreference = "Continue"
  docker info *> $null
  return $LASTEXITCODE -eq 0
}

if (Test-Engine) { Write-Output "Docker engine already running."; exit 0 }

Get-Process | Where-Object { $_.ProcessName -match "^(Docker Desktop|com\.docker\.)" } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

foreach ($folder in $folders) {
  if (-not (Test-Path -LiteralPath $folder)) { continue }
  $stale = Get-ChildItem -LiteralPath $folder -Force -ErrorAction SilentlyContinue | Where-Object { $_.Attributes -match "ReparsePoint" }
  if ($stale) {
    $name = (Split-Path $folder -Leaf) + ".stale-$stamp"
    Rename-Item -LiteralPath $folder -NewName $name
    Write-Output "Moved stale sockets aside: $folder -> $name"
  }
}

$exe = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
if (-not (Test-Path -LiteralPath $exe)) { throw "Docker Desktop not found at $exe" }
Start-Process -FilePath $exe

for ($i = 0; $i -lt 36; $i++) {
  Start-Sleep -Seconds 5
  if (Test-Engine) { Write-Output "Docker engine is running."; exit 0 }
}
throw "Docker engine did not start within 3 minutes. Open Docker Desktop to see the error."
