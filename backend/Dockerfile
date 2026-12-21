FROM python:3.12-slim

WORKDIR /app

# HuggingFace Spaces Docker SDK executes as non-root UID 1000;
# direct caches and home into writable /tmp (or mounted /data).
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOME=/tmp \
    HF_HOME=/tmp/chronos_cache \
    HUGGINGFACE_HUB_CACHE=/tmp/chronos_cache \
    CHRONOS_CACHE_DIR=/tmp/chronos_cache \
    CHRONOS_DEVICE=cpu \
    CHRONOS_MAX_LOADED_MODELS=1 \
    INFERENCE_TIMEOUT_SECONDS=55

RUN mkdir -p /tmp/chronos_cache && chmod -R 777 /tmp/chronos_cache

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend ./backend

EXPOSE 7860 8000

CMD ["sh", "-c", "uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
