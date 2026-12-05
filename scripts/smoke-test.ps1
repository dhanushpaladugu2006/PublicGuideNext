<#
.SYNOPSIS
    Live Smoke Testing Script for PublicGuide Next REST Endpoints.
.DESCRIPTION
    Sends test HTTP requests to http://localhost:8000 and validates responses.
#>

$BaseUrl = "http://localhost:8000/api/v1"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host "  PublicGuide Next - Live API Smoke Test" -ForegroundColor Cyan
Write-Host "==================================================================" -ForegroundColor Cyan

try {
    # 1. Health Endpoint
    Write-Host "`n[1] Testing GET /health..." -ForegroundColor Yellow
    $health = Invoke-RestMethod -Uri "$BaseUrl/health" -Method Get -TimeoutSec 5
    Write-Host "  Status:        $($health.status)" -ForegroundColor Green
    Write-Host "  Model:         $($health.ai_provider.model_name)" -ForegroundColor White
    Write-Host "  Schemes count: $($health.local_knowledge_base.schemes_count)" -ForegroundColor White

    # 2. Schemes Listing
    Write-Host "`n[2] Testing GET /schemes..." -ForegroundColor Yellow
    $schemes = Invoke-RestMethod -Uri "$BaseUrl/schemes" -Method Get -TimeoutSec 5
    Write-Host "  Retrieved $($schemes.Count) verified schemes." -ForegroundColor Green

    # 3. Scheme Recommendation
    Write-Host "`n[3] Testing POST /schemes/recommend (Farmer Profile)..." -ForegroundColor Yellow
    $recBody = @{
        age = 35
        gender = "male"
        occupation = "Farmer"
        state = "Andhra Pradesh"
    } | ConvertTo-Json
    $recs = Invoke-RestMethod -Uri "$BaseUrl/schemes/recommend" -Method Post -Body $recBody -ContentType "application/json"
    Write-Host "  Matched $($recs.total) schemes. Top: $($recs.recommendations[0].scheme.title) ($([math]::Round($recs.recommendations[0].match_score * 100))% match)" -ForegroundColor Green

    # 4. Legal Search
    Write-Host "`n[4] Testing POST /legal/search (RTI Query)..." -ForegroundColor Yellow
    $legalBody = @{
        search_term = "RTI"
        category = "All"
    } | ConvertTo-Json
    $legal = Invoke-RestMethod -Uri "$BaseUrl/legal/search" -Method Post -Body $legalBody -ContentType "application/json"
    Write-Host "  Found $($legal.total) matching legal guides. Top: $($legal.resources[0].title)" -ForegroundColor Green

    # 5. Citizen Chat Question
    Write-Host "`n[5] Testing POST /chat (Grounded Question)..." -ForegroundColor Yellow
    $chatBody = @{
        question = "How much assistance do farmers get under PM-KISAN?"
        language = "en"
    } | ConvertTo-Json
    $chat = Invoke-RestMethod -Uri "$BaseUrl/chat" -Method Post -Body $chatBody -ContentType "application/json"
    Write-Host "  Answer Source: $($chat.source_type)" -ForegroundColor Green
    Write-Host "  Answer Excerpt: $($chat.answer.Substring(0, [math]::Min(120, $chat.answer.Length)))..." -ForegroundColor White
    Write-Host "  Sources:       $($chat.sources.Count) attached citations" -ForegroundColor White

    Write-Host "`n==================================================================" -ForegroundColor Green
    Write-Host "  ALL SMOKE TESTS PASSED SUCCESSFULLY!" -ForegroundColor Green
    Write-Host "==================================================================" -ForegroundColor Green
} catch {
    Write-Host "`n[FAIL] Smoke test encountered an error: $_" -ForegroundColor Red
    Write-Host "Ensure the backend server is running on http://localhost:8000 via .\scripts\start-dev.ps1" -ForegroundColor Yellow
}
