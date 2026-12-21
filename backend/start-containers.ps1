# start-containers.ps1
# Starts the CampusPay backend container with Podman.
# Run from the repo root: .\backend\start-containers.ps1

$ErrorActionPreference = "Stop"

$containerName = "campuspay-backend"
$imageName = "campuspay-backend"
$hostPort = "3000"
$containerPort = "3000"
$jwtSecret = $env:JWT_SECRET
if ([string]::IsNullOrWhiteSpace($jwtSecret)) { $jwtSecret = "campuspay-dev-secret-change-me" }

Write-Host "==> Checking Podman..." -ForegroundColor Cyan
if (-not (Get-Command podman -ErrorAction SilentlyContinue)) {
    Write-Error "Podman is not installed or not on PATH."
    exit 1
}

# Stop and remove any existing container with the same name
$existing = podman ps -a --filter "name=$containerName" --format "{{.Names}}" 2>$null
if ($existing) {
    Write-Host "==> Removing existing container '$containerName' ..." -ForegroundColor Gray
    podman rm -f $containerName 2>$null | Out-Null
}

Write-Host "==> Starting container '$containerName' on port $hostPort ..." -ForegroundColor Cyan
podman run -d `
    --name $containerName `
    -p ${hostPort}:${containerPort} `
    -e PORT=$containerPort `
    -e NODE_ENV=production `
    -e JWT_SECRET=$jwtSecret `
    $imageName

if ($LASTEXITCODE -ne 0) {
    Write-Error "Podman run failed."
    exit 1
}

Write-Host "==> Container '$containerName' started." -ForegroundColor Green
Write-Host "    Backend API: http://localhost:$hostPort" -ForegroundColor Gray
Write-Host "    Health:      http://localhost:$hostPort/health" -ForegroundColor Gray
Write-Host "    Logs:        podman logs -f $containerName" -ForegroundColor Gray
