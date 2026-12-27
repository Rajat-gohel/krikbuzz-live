# Krikbuzz Live — Render + Vercel deployment fix

This repository uses the `backend/` Express + Prisma service and the `frontend/` Vite app.
The `apps/api` and `apps/web` folders are separate/alternate app code; do not point the existing
Render/Vercel services at those folders for this deployment.

## What was fixed

1. Added a new additive Prisma migration, `20261227120000_sync_full_schema`.
   It extends `User`, `Match`, and `Ball`, and creates the 16 missing tables and their indexes
   and foreign keys. It does not drop or reset existing data.
2. Added `IF NOT EXISTS` guards so the migration also tolerates already-added columns such as
   `Match.format`.
3. Fixed the simulator so it uses `ind-aus-t20` when that match is live, otherwise it simulates
   the `demo` match. The default interval is now 3 seconds.
4. Added `/health`, which checks the PostgreSQL connection and returns HTTP 503 if the DB is down.
5. Corrected the backend and frontend `.env.example` files. The frontend must never contain
   `DATABASE_URL` or private API keys.

## Render backend settings

Keep the Render service root directory set to:

```text
backend
```

Build command:

```bash
npm install && npx prisma generate
```

Start command:

```bash
npx prisma migrate deploy && npm start
```

Set these Environment variables in Render (use Render's PostgreSQL **Internal Database URL**
for `DATABASE_URL`):

```env
NODE_ENV=production
CLIENT_ORIGIN=https://krikbuzz-live-jet-kappa.vercel.app
DATABASE_URL=<Render PostgreSQL Internal Database URL>
JWT_SECRET=<new long random secret>
SIMULATOR_INTERVAL_MS=3000
GEMINI_MODEL=gemini-2.0-flash
```

Add `GEMINI_API_KEY`, `CRICKET_API_KEY`, and `CRICKET_API_ID` only when those integrations are
configured. Do not set `PORT` manually; Render provides it.

Before deploying, take a backup/snapshot of the Render PostgreSQL database. Then push the new
migration and backend changes to GitHub. Render should log an application of
`20261227120000_sync_full_schema` before starting the server.

## Vercel frontend settings

Set the Vercel project root directory to:

```text
frontend
```

Build command:

```bash
npm run build
```

Output directory:

```text
dist
```

Set these Vercel Environment variables:

```env
VITE_API_URL=https://krikbuzz-live-5r6x.onrender.com
VITE_WS_URL=wss://krikbuzz-live-5r6x.onrender.com
```

Never set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `CRICKET_API_KEY`, or
`CRICKET_API_ID` in Vercel `VITE_` variables. Vite exposes `VITE_` values to every browser user.

Redeploy the Vercel frontend after changing its environment variables.

## Verify after deployment

1. Open `https://krikbuzz-live-5r6x.onrender.com/health`. Expected JSON includes
   `"status":"ok"` and `"database":"connected"`.
2. Open `https://krikbuzz-live-5r6x.onrender.com/api/matches`. The response should include
   the `demo` match.
3. Open the live match in the frontend. When `ind-aus-t20` is not live, the `demo` match should
   receive a new simulated delivery approximately every 3 seconds.
4. The WebSocket endpoint is `wss://krikbuzz-live-5r6x.onrender.com/ws?matchId=demo&since=0`.

## Important security action

The ZIP supplied for review contained real `.env` files, including backend secrets and a frontend
environment file. Those files have been removed from this cleaned package, but you must rotate
the database password, JWT secret, and any API keys that were present in those files. Update
Render with the new values. Also remove any committed `.env` files from Git history if they were
ever pushed to a public repository. The frontend must use only the API and WebSocket URLs.
