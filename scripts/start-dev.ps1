<#
.SYNOPSIS
    Starts both the FastAPI backend and Vite frontend for PublicGuide Next.
.DESCRIPTION
    Launches the backend on http://localhost:8000 and frontend on http://localhost:5173.
#>

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  Starting PublicGuide Next Development Environment" -ForegroundColor Cyan
Write-Host "  Tagline: Know Your Rights. Discover Your Benefits." -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"

# Check Python virtual environment
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Virtual environment not found. Setting up in backend..." -ForegroundColor Yellow
    Set-Location $BackendDir
    python -m venv .venv
    & ".\.venv\Scripts\pip.exe" install -r requirements.txt
}

# Ensure .env exists in backend
$BackendEnv = Join-Path $BackendDir ".env"
$BackendEnvExample = Join-Path $BackendDir ".env.example"
if (-not (Test-Path $BackendEnv) -and (Test-Path $BackendEnvExample)) {
    Write-Host "[*] Creating backend .env from .env.example..." -ForegroundColor Green
    Copy-Item $BackendEnvExample $BackendEnv
}

Write-Host "`n[*] Starting Backend (FastAPI) on http://localhost:8000..." -ForegroundColor Green
$BackendProcess = Start-Process -FilePath $VenvPython -ArgumentList "-m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload" -WorkingDirectory $BackendDir -PassThru

Start-Sleep -Seconds 2

Write-Host "[*] Starting Frontend (Vite) on http://localhost:5173..." -ForegroundColor Green
$FrontendProcess = Start-Process -FilePath "cmd.exe" -ArgumentList "/c npm run dev" -WorkingDirectory $FrontendDir -PassThru

Write-Host "`n==================================================================" -ForegroundColor Cyan
Write-Host "  PublicGuide Next is now running!" -ForegroundColor Green
Write-Host "  - Frontend UI:     http://localhost:5173" -ForegroundColor White
Write-Host "  - Backend API:      http://localhost:8000" -ForegroundColor White
Write-Host "  - Interactive Docs: http://localhost:8000/docs" -ForegroundColor White
Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "Press Ctrl+C or close this window when done."
