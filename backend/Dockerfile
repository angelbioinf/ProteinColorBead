FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MPLCONFIGDIR=/tmp/mpl WEB_CONCURRENCY=3
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core fonts-liberation \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/backend
COPY requirements.prod.txt requirements.lock.txt ./
RUN pip install --no-cache-dir -r requirements.prod.txt -c requirements.lock.txt
COPY msa_core ./msa_core
COPY server.py .
RUN useradd --system --uid 1001 pcb
USER pcb
EXPOSE 8001
# Worker count comes from WEB_CONCURRENCY (read by gunicorn).
CMD ["gunicorn", "server:app", "-k", "uvicorn.workers.UvicornWorker", "-b", "0.0.0.0:8001", "--timeout", "180", "--max-requests", "500", "--max-requests-jitter", "50"]
