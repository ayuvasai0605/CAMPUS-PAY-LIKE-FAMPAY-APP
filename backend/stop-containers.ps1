# stop-containers.ps1
# Stops and removes the CampusPay backend container.
# Run from the repo root: .\backend\stop-containers.ps1

$ErrorActionPreference = "Stop"

$containerName = "campuspay-backend"

Write-Host "==> Checking Podman..." -ForegroundColor Cyan
if (-not (Get-Command podman -ErrorAction SilentlyContinue)) {
    Write-Error "Podman is not installed or not on PATH."
    exit 1
}

Write-Host "==> Stopping container '$containerName' ..." -ForegroundColor Cyan
podman stop $containerName 2>$null | Out-Null

Write-Host "==> Removing container '$containerName' ..." -ForegroundColor Cyan
podman rm -f $containerName 2>$null | Out-Null

Write-Host "==> Container '$containerName' stopped and removed." -ForegroundColor Green
