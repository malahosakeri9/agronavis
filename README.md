# AgroNavis — AI-Based Crop Disease Detection & Farm Advisory Platform

> **AI-Powered Precision Agriculture & Crop Intelligence Platform**  
> Aligned with **UN SDG 2 (Zero Hunger)**, **SDG 9 (Industry, Innovation & Infrastructure)**, and **SDG 12 (Responsible Consumption & Production)**.

Built as a full-stack monorepo for **Visvesvaraya Technological University (VTU) / BIET Davanagere — Dept. of AI & ML (`BAIPRJ506`, Batch No. 10, 2026–27)**.

---

## 1. Architecture & Monorepo Structure

```text
agronavis/
├── frontend/                  # Next.js 14 (App Router), React 18, TS 5, Tailwind CSS 3, next-pwa, ONNX Web
├── backend/                   # Python 3.11, FastAPI 0.115+, CLIP ViT-B/32, ResNet18 (86 classes), PyJWT
│   └── ml/export_onnx.py      # Exports ResNet18 -> frontend/public/models/resnet18_plant_86.onnx
├── supabase/
│   ├── migrations/            # 001_initial_schema.sql + 002_rls_policies.sql (RLS on all tables)
│   └── seed/                  # seed_diseases.sql (86 classes / 19 crops) + seed_district_soil.sql (162 districts / 5 states)
├── .github/workflows/ci.yml   # GitHub Actions CI (pytest, ESLint, Jest, next build)
├── render.yaml                # Render deployment blueprint for FastAPI backend
└── frontend/vercel.json       # Vercel deployment config + PWA/ONNX/WASM cache headers
```

### Core Capabilities
- **6-Stage CropScan Pipeline**: Camera/upload -> Online/Offline selection -> CLIP ViT-B/32 4-prompt out-of-scope check (`> 0.85` -> `"No Crop Found"`) -> 224×224 ImageNet normalization (`mean=[0.485,0.456,0.406]`, `std=[0.229,0.224,0.225]`) -> ResNet18 (86 classes across 19 crops) + softmax -> Treatment advice, low-confidence caution, and `localForage` offline sync queue.
- **Offline Browser Inference**: Runs `resnet18_plant_86.onnx` locally in WebAssembly via `onnxruntime-web` and caches app shell + assets via `next-pwa` Workbox service worker.
- **Geospatial Field Mapping**: Interactive `leaflet` + `react-leaflet` polygon drawing with `@turf/turf` area computation (hectares & acres) and auto-generated 8-stage crop task timelines.
- **Soil, Fertilizer & Yield Advisory**: 162 districts across 5 Indian states (Karnataka, Madhya Pradesh, Odisha, Punjab, West Bengal), Urea/SSP/MOP calculator in kg and 50 kg bags, and transparent 15-crop rule-based yield estimation.
- **Weather & Agronomy Chatbot**: Local OpenWeatherMap advisories + multilingual Google Gemini proxy (`/api/chat`) in **English (`en`)**, **Hindi (`hi`)**, and **Bengali (`bn`)**.

---

## 2. Beginner-Friendly Local Setup Guide

### Prerequisites
- **Node.js 18+** (tested on Node 22 LTS)
- **Python 3.11** (compatible with 3.9+)
- A free **Supabase** project, plus optional **OpenWeatherMap** and **Google Gemini** API keys

### Step 1: Set Up Supabase Database
1. Open your Supabase project Dashboard → **SQL Editor**.
2. Run the SQL files in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/seed/seed_diseases.sql`
   - `supabase/seed/seed_district_soil.sql`
3. Copy your **Project URL**, **Anon / Publishable Key**, **Service Role Key**, and **JWT Secret** from **Project Settings → API**.

### Step 2: Set Up the FastAPI Backend & Export ONNX Model
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env with your Supabase, OpenWeatherMap, and Gemini keys

# Export ResNet18 86-class ONNX model + metadata to frontend/public/models/
python -m ml.export_onnx

# Run backend automated tests
pytest -v

# Start FastAPI dev server on http://localhost:8000
uvicorn app.main:app --reload --port 8000
```

### Step 3: Set Up the Next.js 14 PWA Frontend
```bash
cd frontend
npm install
cp .env.example .env.local
# Edit frontend/.env.local:
# NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
# NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
# NEXT_PUBLIC_API_URL=http://localhost:8000

# Run frontend tests & lint
npm run lint
npm test

# Start dev server on http://localhost:3000
npm run dev
```

---

## 3. Cloud Deployment Guide

### Frontend → Vercel
1. Push this repository to GitHub.
2. Import the repository in **Vercel** and set **Root Directory** to `frontend`.
3. Add environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_API_URL` (your deployed Render / HF Spaces FastAPI URL)
4. Deploy! `frontend/vercel.json` automatically configures immutable caching for `/models/*` and `/wasm/*`.

### Backend → Render (or Hugging Face Spaces)
- **Render**: Connect your GitHub repo and select **Blueprint** (`render.yaml` is already configured for `backend/Dockerfile`), then fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`, `OPENWEATHERMAP_API_KEY`, `GEMINI_API_KEY`, and `CORS_ORIGINS=https://your-vercel-app.vercel.app`.
- **Hugging Face Spaces**: Create a new **Docker Space** (`PORT=7860` supported via `ENV PORT` override), copy `backend/` files, and add the same Secrets in Space Settings.
