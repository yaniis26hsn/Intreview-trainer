# Interview Trainer — Local Development

## Prerequisites

- [Node.js](https://nodejs.org/) 20+
- [pnpm](https://pnpm.io/installation) 9+
- [Docker](https://www.docker.com/) (for PostgreSQL)

## 1. Clone

```bash
git clone <repo>
cd interview-trainer
```

## 2. Install

```bash
pnpm install
```

## 3. Environment

```bash
cp .env.example .env
```

Fill in any values that differ from the defaults. `JWT_SECRET` must be at least 32 characters and `KEY_ENCRYPTION_SECRET` must be exactly 64 hex characters:

```bash
openssl rand -hex 32
```

## 4. Database

Start Postgres and apply migrations:

```bash
docker compose up -d
pnpm db:migrate
```

Optional — seed a demo user and one completed interview:

```bash
pnpm db:seed
```

## 5. Run

```bash
pnpm dev
```

- API: `http://localhost:4000`
- Web: `http://localhost:5173`

Vite proxies `/api` to the API server, so there is no CORS in development.

## Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Run API and web in parallel |
| `pnpm build` | Build both apps |
| `pnpm typecheck` | TypeScript strict check across all workspaces |
| `pnpm lint` | ESLint + Prettier |
| `pnpm test` | Vitest unit/integration tests |
| `pnpm verify` | typecheck + lint + test + build (CI-equivalent) |
| `pnpm db:migrate` | Apply Prisma migrations |
| `pnpm db:seed` | Seed demo data |

## Troubleshooting

**`psql: could not connect to server`**

Make sure Docker is running and Postgres is healthy:

```bash
docker compose ps
```

**`ValidationError: KEY_ENCRYPTION_SECRET`**

Generate a 64-hex-character secret and put it in `.env`:

```bash
openssl rand -hex 32
```

**Tests fail with connection refused**

Tests need a running Postgres. Start it with `docker compose up -d`.
