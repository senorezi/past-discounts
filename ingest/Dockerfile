# The scraper as an image. Built by .github/workflows/cd.yml; nothing deploys it yet.
# By hand, from the project folder: docker build --tag past-discounts-ingest ingest
#
# It holds no settings. The database addresses, publish.toml and the Gmail login are given
# when it starts: see "The container images" in docs/discount-tracker.md.

# Stage 1: install the scraper and its packages into /venv.
FROM python:3.14-slim AS build
WORKDIR /build
COPY pyproject.toml ./
COPY src ./src
RUN python -m venv /venv && /venv/bin/pip install --no-cache-dir --disable-pip-version-check .

# Stage 2: the image itself, with only /venv.
FROM python:3.14-slim
LABEL org.opencontainers.image.source=https://github.com/senorezi/past-discounts
# Not root. Python's image has no other account to use, so make one.
RUN useradd --uid 1000 --no-create-home tracker
COPY --from=build /venv /venv
ENV PATH=/venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
USER tracker
# `docker run IMAGE` does the daily run; `docker run IMAGE migrate` runs another command.
ENTRYPOINT ["tracker"]
CMD ["daily"]
