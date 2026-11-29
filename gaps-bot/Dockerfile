FROM python:3.11-slim

WORKDIR /app

# Dependencies systeme pour lxml
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libxml2-dev libxslt1-dev && \
    rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Volume pour la persistance (state.json, backups, DB)
VOLUME ["/data"]

ENV PYTHONUNBUFFERED=1

CMD ["python", "main.py"]
