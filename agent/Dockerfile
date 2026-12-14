FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS builder

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1
ENV UV_LINK_MODE=copy

COPY pyproject.toml uv.lock ./

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project --no-dev

COPY *.py ./
COPY models/ ./models/
COPY nodes/ ./nodes/
COPY utils/ ./utils/

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev

FROM builder AS streamlit
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --extra dev
EXPOSE 8503
CMD ["/app/.venv/bin/streamlit", "run", "main.py", "--server.port=8503", "--server.address=0.0.0.0"]

FROM python:3.12-slim-bookworm AS api

WORKDIR /app

COPY --from=builder /app/.venv /app/.venv

COPY --from=builder /app/*.py /app/
COPY --from=builder /app/models/ /app/models/
COPY --from=builder /app/nodes/ /app/nodes/
COPY --from=builder /app/utils/ /app/utils/

ENV PATH="/app/.venv/bin:$PATH"
ENV PYTHONUNBUFFERED=1

EXPOSE 8002

CMD ["uvicorn", "api:api", "--host", "0.0.0.0", "--port", "8002"]
