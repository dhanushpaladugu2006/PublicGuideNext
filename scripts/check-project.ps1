<#
.SYNOPSIS
    Quality Assurance and Health Check Script for PublicGuide Next.
.DESCRIPTION
    Runs the complete backend test suite and builds the frontend production bundle.
#>

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  PublicGuide Next - Pre-Review Project Verification" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

# 1. Run Backend Pytest Suite
Write-Host "`n[1/3] Running Backend Automated Tests (pytest)..." -ForegroundColor Yellow
$PytestExe = Join-Path $BackendDir ".venv\Scripts\pytest.exe"
if (Test-Path $PytestExe) {
    Set-Location $BackendDir
    & $PytestExe -v
    if ($LASTEXITCODE -ne 0) {
        Write-Host "`n[FAIL] Backend tests failed with exit code $LASTEXITCODE" -ForegroundColor Red
        exit $LASTEXITCODE
    }
    Write-Host "[PASS] All backend unit and integration tests passed!" -ForegroundColor Green
} else {
    Write-Host "[FAIL] Python venv pytest not found at $PytestExe" -ForegroundColor Red
    exit 1
}

# 2. Build Frontend Production Bundle
Write-Host "`n[2/3] Building Frontend Production Bundle (Vite + TypeScript)..." -ForegroundColor Yellow
Set-Location $FrontendDir
& cmd.exe /c "npm run build"
if ($LASTEXITCODE -ne 0) {
    Write-Host "`n[FAIL] Frontend build failed with exit code $LASTEXITCODE" -ForegroundColor Red
    exit $LASTEXITCODE
}
Write-Host "[PASS] Frontend TypeScript compile and production build succeeded!" -ForegroundColor Green

# 3. Verify Critical Project Artifacts
Write-Host "`n[3/3] Checking Required Files and Knowledge Repositories..." -ForegroundColor Yellow
$CriticalFiles = @(
    "backend\app\main.py",
    "backend\app\core\config.py",
    "backend\app\services\llm\orchestrator.py",
    "backend\app\services\retrieval\search.py",
    "backend\app\data\schemes.json",
    "backend\app\data\legal_resources.json",
    "frontend\src\App.tsx",
    "frontend\src\pages\ChatPage.tsx",
    "frontend\src\pages\SchemesPage.tsx",
    "frontend\src\pages\LegalGuidePage.tsx",
    "frontend\src\pages\DocumentsPage.tsx",
    "frontend\src\pages\TranslationPage.tsx"
)

$AllPresent = $true
foreach ($file in $CriticalFiles) {
    $fullPath = Join-Path $ProjectRoot $file
    if (-not (Test-Path $fullPath)) {
        Write-Host "  [MISSING] $file" -ForegroundColor Red
        $AllPresent = $false
    } else {
        Write-Host "  [OK] $file" -ForegroundColor DarkGray
    }
}

if ($AllPresent) {
    Write-Host "`n==================================================================" -ForegroundColor Green
    Write-Host "  ALL CHECKS PASSED: Project is 100% verified and ready for review!" -ForegroundColor Green
    Write-Host "==================================================================" -ForegroundColor Green
} else {
    Write-Host "`n[FAIL] Some critical project files are missing!" -ForegroundColor Red
    exit 1
}
