---
title: AgroNavis Precision Agriculture API
emoji: 🌱
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 8000
pinned: false
---

# AgroNavis Backend (Hugging Face Spaces Docker Space)

FastAPI + PyTorch + CLIP ViT-B/32 + ResNet18 (86 classes) + Supabase JWT middleware + OpenWeatherMap + Google Gemini proxy.

Set Space Secrets:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_JWT_SECRET`
- `OPENWEATHERMAP_API_KEY`
- `GEMINI_API_KEY`
- `CORS_ORIGINS` (your Vercel frontend URL)
