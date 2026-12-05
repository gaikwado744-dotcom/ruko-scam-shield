FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PORT=8080
WORKDIR /app
COPY app.py heuristics.py ./
COPY static ./static

RUN useradd --create-home ruko
USER ruko

EXPOSE 8080
CMD ["python", "app.py"]
