FROM python:3.12-slim-bookworm
COPY --from=ghcr.io/astral-sh/uv:0.13.5 /uv /usr/local/bin/uv
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project --no-cache
ENV PATH="/app/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 HF_HUB_DISABLE_TELEMETRY=1
# Fetch only multilingual weights, at build time. Inference has no network dependency.
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download('Systran/faster-whisper-base', revision='ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66', local_dir='/model', allow_patterns=['config.json','model.bin','tokenizer.json','vocabulary.txt'])"
COPY --chmod=0644 service.py ./
ENV HF_HUB_OFFLINE=1
USER 65532:65532
CMD ["uvicorn", "service:app", "--host", "127.0.0.1", "--port", "8765", "--no-proxy-headers", "--no-access-log"]
