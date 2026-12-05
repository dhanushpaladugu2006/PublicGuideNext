# PublicGuide Next — Setup and Troubleshooting Guide

This guide provides step-by-step instructions for running, testing, and debugging **PublicGuide Next** on Windows using PowerShell.

---

## 1. Prerequisites

Ensure the following runtimes are installed on your system:
- **Python**: Version 3.10 or newer (tested and verified on Python 3.14).
- **Node.js**: Version 18.0 or newer (tested and verified on Node v20).
- **npm**: Version 9.0 or newer (tested on npm 10.8).
- **PowerShell**: Windows standard PowerShell 5.1 or PowerShell 7.

---

## 2. Quick Start (One Command)

The easiest way to launch the entire application is via our automated PowerShell script:

```powershell
cd F:\PG2\PublicGuideNext
powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1
```

This script will:
1. Verify the Python virtual environment in `backend/.venv`.
2. Check for `backend/.env` (creating it from `.env.example` if missing).
3. Start the FastAPI backend on `http://localhost:8000`.
4. Start the Vite React development server on `http://localhost:5173`.
5. Display live access links.

---

## 3. Manual Step-by-Step Launch

If you prefer to run the backend and frontend in separate terminals:

### Terminal 1: Backend Setup & Launch
```powershell
cd F:\PG2\PublicGuideNext\backend

# 1. Create Python virtual environment (if not already created)
python -m venv .venv

# 2. Activate virtual environment
.\.venv\Scripts\Activate.ps1

# 3. Install backend dependencies
pip install -r requirements.txt

# 4. Create environment configuration
if (-not (Test-Path .env)) { copy .env.example .env }

# 5. Start FastAPI application
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- Backend will be live at: `http://localhost:8000`
- Interactive API Docs will be live at: `http://localhost:8000/docs`

### Terminal 2: Frontend Setup & Launch
```powershell
cd F:\PG2\PublicGuideNext\frontend

# 1. Install dependencies
npm install

# 2. Start Vite development server
npm run dev
```
- Frontend UI will be live at: `http://localhost:5173`

---

## 4. Configuring Google Gemini API Key (Optional)

> **Important**: PublicGuide Next is designed to work **out-of-the-box without an API key** by utilizing its local verified BM25 retrieval fallback. You do **not** need a credit card or commercial subscription to demonstrate the application.

If you have a Google AI Studio API key:
1. Open `backend/.env`.
2. Set your key:
   ```env
   PUBLICGUIDE_GEMINI_API_KEY=AIzaSy...your_actual_key_here
   PUBLICGUIDE_GEMINI_MODEL=gemini-3.8-flash
   ```
3. Restart the backend server. The Status Pill in the frontend will immediately change from `Local Fallback Ready` to `Gemini 3.8 Active`.

---

## 5. Running Automated Tests

To run the complete 23-test automated backend test suite:
```powershell
cd F:\PG2\PublicGuideNext\backend
.\.venv\Scripts\pytest.exe -v
```

To run the full pre-viva project check:
```powershell
cd F:\PG2\PublicGuideNext
powershell -ExecutionPolicy Bypass -File scripts\check-project.ps1
```

To run live API smoke tests:
```powershell
cd F:\PG2\PublicGuideNext
powershell -ExecutionPolicy Bypass -File scripts\smoke-test.ps1
```

---

## 6. Troubleshooting Common Issues

### Issue 1: PowerShell Script Execution Policy Restricted
- **Symptom**: `File ... cannot be loaded because running scripts is disabled on this system.`
- **Fix**: Run PowerShell with bypass flag:
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1
  ```
  Or run once in PowerShell as Administrator:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
  ```

### Issue 2: Port 8000 Already in Use
- **Symptom**: `ERROR: [Errno 10048] error while attempting to bind on address ('0.0.0.0', 8000): only one usage of each socket address is normally permitted`
- **Fix**: Find and terminate the process using port 8000:
  ```powershell
  Get-Process -Id (Get-NetTCPConnection -LocalPort 8000).OwningProcess | Stop-Process -Force
  ```

### Issue 3: Port 5173 Already in Use
- **Symptom**: Vite chooses port 5174 instead of 5173.
- **Fix**: Either allow Vite to run on 5174, or stop the existing Vite process:
  ```powershell
  Get-Process -Name "node" | Stop-Process -Force
  ```

### Issue 4: "Local Fallback Ready" shown instead of "Gemini 3.8 Active"
- **Explanation**: This is normal and expected behavior if no API key is placed in `backend/.env`. The application remains fully functional using local BM25 knowledge retrieval.
- **Fix**: To enable Gemini generation, obtain a free API key at [https://aistudio.google.com/](https://aistudio.google.com/) and paste it into `backend/.env`.
