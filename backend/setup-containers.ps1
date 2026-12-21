# setup-containers.ps1
# Builds the CampusPay backend container image with Podman.
# Run from the repo root: .\backend\setup-containers.ps1

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$repoRoot = Resolve-Path (Join-Path $scriptDir "..")
$containerfile = Join-Path $scriptDir "Containerfile"
$imageName = "campuspay-backend"

Write-Host "==> Checking Podman..." -ForegroundColor Cyan
if (-not (Get-Command podman -ErrorAction SilentlyContinue)) {
    Write-Error "Podman is not installed or not on PATH. Install Podman first."
    exit 1
}

if (-not (Test-Path $containerfile)) {
    Write-Error "Containerfile not found at $containerfile"
    exit 1
}

Write-Host "==> Building image '$imageName' ..." -ForegroundColor Cyan
podman build -t $imageName -f $containerfile $repoRoot

if ($LASTEXITCODE -ne 0) {
    Write-Error "Podman build failed."
    exit 1
}

Write-Host "==> Image '$imageName' built successfully." -ForegroundColor Green
Write-Host "    Next: run .\backend\start-containers.ps1" -ForegroundColor Gray
