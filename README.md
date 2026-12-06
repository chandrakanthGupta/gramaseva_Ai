# Smart Grama Seva Portal

A bilingual (**English + Telugu**), mobile-first rural community services web platform built with React, Vite, Tailwind CSS, FastAPI, Supabase, and MobileNetV2 (TFLite).

## Open the complete portal locally

From the project directory, run the following commands once the Python dependencies are installed:

```powershell
cd frontend
npm ci
npm run build
cd ../backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. FastAPI serves the website, API and uploaded photos together. Leave `VITE_API_URL` empty for this mode. Rebuild after editing the frontend. For live editing, use the separate development servers below. The footer links to the bilingual About page.

Local reports and quiz scores persist on disk. Run one backend worker when using local storage. Set a unique `ADMIN_KEY` in `backend/.env` to enable report moderation. For shared deployments, use Supabase and keep the admin key on the server.

## Modules

1. **Welfare Scheme Navigator** — Filter 15 central, Andhra Pradesh, and Telangana schemes by age, gender, occupation, annual income, and state with voice input and Read Aloud.
2. **Crop Disease Detector** — Upload or capture a crop leaf photo for disease diagnosis and bilingual treatment advice (with a `< 60%` confidence retake warning and mock development fallback when `model.tflite` is absent).
3. **Waste & Sanitation Hub** — Report sanitation issues with photo, GPS auto-detect (manual fallback), category, and description; filter public reports; update status with an admin key; and read waste segregation & composting guides.
4. **Cyber Safety Game** — Two bilingual ten-question rounds cover suspicious SMS messages, payment claims and requests for personal information on calls. Players get explanations, a score, a badge and a review of missed questions.

## Project Structure

```text
smart-grama-seva/
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/ (Navbar, ModuleCard, LanguageToggle, VoiceButton, Loader, ErrorMessage, shared)
│       ├── i18n/       (en.json, te.json)
│       └── pages/      (Home, Schemes, CropDetector, WasteHub, DigitalLiteracy)
├── backend/
│   ├── data/           (schemes_seed.json, treatments.json, quiz_data.json)
│   ├── models/         (inference.py)
│   ├── routers/        (schemes.py, crop.py, waste.py, literacy.py)
│   ├── main.py
│   └── train_model.py
└── sql/
    ├── schema.sql
    └── schemes_seed.sql
```

## 1. Environment Variables

Copy `.env.example` into `backend/.env` and `frontend/.env`:

- **Frontend (`frontend/.env`)**:
  - `VITE_API_URL` — leave empty for same-origin hosting or the Vite development proxy. For split hosting, set the HTTPS backend address.
- **Backend (`backend/.env`)**:
  - `SUPABASE_URL` — Supabase project URL (optional for local prototype mode; leave empty to use local JSON/file fallback in `backend/data/`)
  - `SUPABASE_SERVICE_ROLE_KEY` — Supabase server-only service role key
  - `ADMIN_KEY` — Admin secret required in `X-Admin-Key` header for `PATCH /reports/{id}/status`
  - `CORS_ORIGINS` — Comma-separated frontend origins (e.g. `http://localhost:5173`)
  - `MODEL_DIR` — Directory holding `model.tflite` and `labels.json` (default `models`)

## 2. Database Setup (Supabase)

1. Create a Supabase project with Data API and Storage enabled.
2. Open the Supabase **SQL Editor** and run [`sql/schema.sql`](sql/schema.sql).
3. Then run [`sql/schemes_seed.sql`](sql/schemes_seed.sql) to seed the 15 bilingual Central, Andhra Pradesh, and Telangana schemes.
4. Put `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` into `backend/.env`.

*(If `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are left blank locally, the backend runs in local prototype mode using `backend/data/` so every module still works end to end.)*

## 3. Run Locally

### Backend (FastAPI)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
python -m pip install -r requirements-model.txt
cp .env.example .env
python -m uvicorn main:app --reload --port 8000
```

- Health check: `http://localhost:8000/health`
- Interactive API docs: `http://localhost:8000/docs`

### Frontend (React + Vite + Tailwind CSS)

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev -- --port 5173
```

Open `http://localhost:5173/`.

## 4. Crop disease model

The portal includes a trained 160 ? 160 MobileNetV2 leaf classifier in `backend/models/`. Use **Crop Disease Detector**, choose a leaf photo, then select the detection button. Training is optional. The model scored 96.54% on 5,370 held-out PlantVillage images across 38 classes. Field-photo accuracy has not been measured. Per-class results are in `backend/models/evaluation.json`.

To reproduce this model locally, install TensorFlow, NumPy and Pillow in an isolated environment and run `python backend/train_local_model.py PATH_TO_PLANTVILLAGE_ZIP OUTPUT_DIRECTORY` using the original unaugmented archive. The script checks its SHA-256 before training.

### Optional Colab training

When `backend/models/model.tflite` is absent, `/predict` returns a mock development prediction so the UI remains usable. To train and install the real MobileNetV2 model on PlantVillage:

1. Open Google Colab with a GPU runtime and upload `backend/train_model.py`.
2. Run:

```python
%pip install -q tensorflow==2.19.1 tensorflow-datasets==4.9.9 tensorflow-metadata==1.16.1
!python train_model.py --epochs 8 --output /content/grama-model
```

3. Download `model.tflite` and `labels.json` from `/content/grama-model` into `backend/models/`.
4. Install `backend/requirements-model.txt` and restart FastAPI.

## 5. API Endpoints

| Method & Path | Purpose |
| --- | --- |
| `GET /health` | Backend status & mode (`supabase` or `local`) |
| `GET /schemes` | Filter schemes by `age`, `gender`, `occupation`, `income`, `state` |
| `POST /predict` | Requires multipart fields `file` and `crop`. Returns no diagnosis for unsupported crops or a crop mismatch. |
| `GET /reports` | List public waste reports (`category`, `status`, `offset` filters) |
| `POST /reports` | Submit a sanitation report with photo |
| `PATCH /reports/{id}/status` | Update status (`Pending` / `Resolved`) using `X-Admin-Key` |
| `GET /quiz-data` | Fetch bilingual phishing & OTP quiz items |
| `POST /scores` | Save a quiz score (`game`, `score`) |

## 6. Deployment

### Backend on Render
1. Create a Web Service with **Root Directory** set to `backend`.
2. **Build Command**: `pip install -r requirements-model.txt`.
3. **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`.
4. **Health Check Path**: `/health`.
5. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_KEY`, and `CORS_ORIGINS` in Render environment variables.

### Frontend on Vercel / Netlify
1. Import the repository with **Root Directory** set to `frontend` and framework preset **Vite**.
2. **Build Command**: `npm run build`, **Output Directory**: `dist`.
3. Set `VITE_API_URL` to your Render HTTPS URL and update `CORS_ORIGINS` on Render to match your deployed frontend origin.

### Resident sanitation reports
Residents verify their phone by SMS before choosing a username and password. Returning residents use those credentials. Forgot password sends a code to the registered phone and replaces the previous session. Enable Phone Auth and configure an SMS provider in Supabase for registration and recovery. A session lasts 12 hours. Each account can file five new complaints per Indian calendar day. The operator can accept a report, request a clearer photo with a reason, request a site check or record resolution. Requested corrections reuse the same report. Suspension applies only to sanitation submissions and can be reversed in the Panchayat dashboard. Existing anonymous reports remain visible and reviewable.

For an existing Supabase database run `sql/resident_reports.sql` in the SQL editor before starting this version. Fresh installations use `sql/schema.sql`. Local mode adds the account records automatically. Serve the portal over HTTPS for shared use.
