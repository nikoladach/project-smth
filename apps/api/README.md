# @app/api

Node + Express + Postgres backend.

## Dev

```bash
cp .env.example .env      # set DATABASE_URL to your local Postgres
pnpm install              # from repo root
# make sure a local Postgres 16 + PostGIS is running
pnpm db:migrate           # apply migrations
pnpm dev:api              # http://localhost:3000/healthz
```

## Endpoints (v1 — current)

- `GET /healthz` — liveness
- `GET /readyz` — readiness (pings DB)


## Migrations

SQL files in `./migrations`, applied with [`node-pg-migrate`](https://salsita.github.io/node-pg-migrate/).

```bash
pnpm migrate              # apply
pnpm migrate down         # rollback last
```
