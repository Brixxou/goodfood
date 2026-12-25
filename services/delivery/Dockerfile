FROM python:3.13.18-alpine AS construction
RUN pip install --no-cache-dir uv==0.11.32
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

FROM python:3.13.18-alpine
# Correctifs de sécurité d'Alpine, et retrait de pip : l'application n'en a pas besoin.
RUN apk upgrade --no-cache && pip uninstall --yes --root-user-action=ignore pip
WORKDIR /app
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY --from=construction /app/.venv ./.venv
COPY migrations ./migrations
COPY delivery ./delivery
USER nobody
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=4s --retries=10 CMD wget -q -O /dev/null http://127.0.0.1:3000/health/ready
CMD ["uvicorn", "--factory", "delivery.app:creer_application", "--host", "0.0.0.0", "--port", "3000", "--no-access-log", "--no-server-header", "--timeout-graceful-shutdown", "10"]
