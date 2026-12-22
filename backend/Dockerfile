# Production Dockerfile for FastAPI + ONNXRuntime (fits Render Free 512 MB RAM)
# Also supports full PyTorch + CLIP build via: --build-arg REQUIREMENTS_FILE=requirements.txt

FROM python:3.11-slim

ARG REQUIREMENTS_FILE=requirements-render.txt

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

# Minimal system libraries required by Pillow & ONNX Runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements*.txt ./
RUN pip install --upgrade pip && \
    if [ "$REQUIREMENTS_FILE" = "requirements.txt" ]; then \
      pip install --extra-index-url https://download.pytorch.org/whl/cpu -r "$REQUIREMENTS_FILE"; \
    else \
      pip install -r "$REQUIREMENTS_FILE"; \
    fi

COPY . .

# Default non-root user compatible with Render & Hugging Face Spaces
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
