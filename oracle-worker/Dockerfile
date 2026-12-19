FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Optional: stellar CLI for on-chain report_and_settle submission.
# If installation fails, API still works for /health, /weather and /settle/dry-run.
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl ca-certificates tar \
  && rm -rf /var/lib/apt/lists/*
RUN (curl -fsSL https://github.com/stellar/stellar-cli/releases/download/v30.0.1/stellar-cli-30.0.1-x86_64-unknown-linux-gnu.tar.gz -o /tmp/stellar.tar.gz \
  && tar -xzf /tmp/stellar.tar.gz -C /tmp \
  && (mv /tmp/stellar /usr/local/bin/stellar || mv /tmp/stellar-cli /usr/local/bin/stellar || true) \
  && chmod +x /usr/local/bin/stellar) || echo "stellar CLI install skipped (on-chain settle may require local CLI)" 

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
