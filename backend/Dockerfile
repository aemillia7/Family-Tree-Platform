FROM python:3.11-slim

WORKDIR /app

# Needed for pygraphviz (eralchemy2 dependency): compiler + graphviz headers/libs
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       gcc \
       build-essential \
       pkg-config \
       graphviz \
       libgraphviz-dev \
    && rm -rf /var/lib/apt/lists/*

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the app code
COPY . .

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]