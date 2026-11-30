# SkyControl Academy (Streamlit) container. Build context = the atc/ folder.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 ATC_DB=/data/atc.db
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt && useradd -m -u 1000 atc && mkdir -p /data && chown atc:atc /data
COPY --chown=atc:atc . .
USER atc
EXPOSE 8501
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8501/_stcore/health')"
CMD ["streamlit", "run", "app.py", "--server.port=8501", "--server.address=0.0.0.0"]
