<<<<<<< HEAD
# Krikbuzz Live

A full-stack live cricket match centre built with React, Node.js, Express, PostgreSQL, Prisma, native WebSockets and optional Gemini AI.

## Features
- JWT signup/login with fan/admin roles
- Persistent match and ball delivery storage with monotonically increasing `seq`
- Always-running `demo` simulator (one delivery every 3 seconds)
- Standard WebSocket endpoint: `/ws?matchId=demo&since=0`
- Reconnect replay: historical balls after `since` are sent before live deliveries
- Live scoreboard and ball feed
- Over predictions, locking, scoring and leaderboard
- Fan chat, 5 messages per 10 seconds rate limit, optional AI moderation
- Grounded Ask the Match answers based on database aggregates
- Admin-only manual simulation endpoint
- Basic responsive React UI

## Requirements
- Node.js 20+
- PostgreSQL 14+
- npm

## Setup

### 1. Database
Create a PostgreSQL database, for example `krikbuzz`.

### 2. Backend
```bash
cd backend
cp .env.example .env
# Set DATABASE_URL and JWT_SECRET in .env
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```
The API runs on `http://localhost:5000`. The demo simulator starts automatically.

To make the first user an admin, sign up normally and then update the role in PostgreSQL:
```sql
UPDATE "User" SET role = 'admin' WHERE email = 'your-email@example.com';
```
Never expose an admin signup option publicly.

### 3. Frontend
In another terminal:
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open the Vite URL (normally `http://localhost:5173`).

## API contract
- `GET /api/health`
- `POST /api/auth/signup` `{ email, password, name }`
- `POST /api/auth/login` `{ email, password }`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>`
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }`
- `POST /api/matches/:id/chat` `{ text }`
- `POST /api/matches/:id/ask` `{ question }`
- `POST /api/matches/:id/simulate` (admin only; optional `{ runs, isWicket, ... }`)
- Native WebSocket: `ws://localhost:5000/ws?matchId=demo&since=0`

WebSocket messages:
```json
{ "type": "ball", "seq": 1, "innings": 1, "over": 0, "ball": 1, "runs": 1, "isWicket": false }
```
Chat events are sent as `{ "type": "chat", "message": { ... } }`.

## Environment
See `backend/.env.example`. Gemini is optional; without a key, the app uses deterministic fallback commentary and a safe moderation fallback. Ask-the-match answers are computed from stored match data, not free-form model guesses.

## Important engineering notes
- Delivery writes are serialized per match in this single-process starter. For multiple backend instances, use a database transaction/advisory lock or dedicated sequencer and Redis Pub/Sub; see `docs/scaling.md`.
- Replay is sent before the socket is registered for live events. A per-match queue and sequence watermark avoid the replay/live gap in this single-instance implementation.
- The simulator is a demo generator, not an official cricket data feed.
- Before public deployment, add HTTPS/WSS, stronger abuse controls, observability, migrations in CI, load tests and secret management.
=======
# krikbuzz-live
>>>>>>> ec280881f05291ee68075b2abac2225f241fbfeb
