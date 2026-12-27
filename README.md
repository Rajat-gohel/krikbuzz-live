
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
# Krikbuzz Live

Live cricket scoring platform: React + Express + Socket.IO + PostgreSQL (Prisma).

This is **batch 1**. See `docs/IMPLEMENTATION_STATUS.md` for what works and what is still to build.

## 1. Install the tools (Windows 10/11, once)

1. **Node.js 24 LTS**: download the Windows installer from https://nodejs.org and keep the default options.
2. **PostgreSQL**: download from https://www.postgresql.org/download/windows/ . Write down the password you give the `postgres` user. Keep port 5432.
3. **VS Code**: open the `krikbuzz-live` folder with File > Open Folder.

Open a terminal (Terminal > New Terminal, PowerShell) and check:

    node -v
    npm -v

If PowerShell says "running scripts is disabled", run this once, then open a new terminal:

    Set-ExecutionPolicy -Scope CurrentUser RemoteSigned

## 2. Create the database

Change `17` below if you installed a different PostgreSQL version.

    & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres

At the `postgres=#` prompt, choose your own password (letters and numbers only, to keep the URL simple):

    CREATE USER krikbuzz WITH PASSWORD 'ChooseYourPassword' CREATEDB;
    CREATE DATABASE krikbuzz OWNER krikbuzz;
    \q

## 3. Backend setup (terminal 1)

    cd backend
    npm install
    Copy-Item .env.example .env
    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
    code .env

In `.env`: put your database password in `DATABASE_URL`, paste the long random text into `JWT_ACCESS_SECRET`, and choose a `SEED_PASSWORD`. Save, then:

    npx prisma migrate dev --name init
    npm run db:seed
    npm run dev

You should see `Krikbuzz API on http://localhost:4000`. Leave this terminal running.

## 4. Frontend setup (terminal 2)

Click the **+** in the terminal panel:

    cd frontend
    npm install
    Copy-Item .env.example .env
    npm run dev

Open http://localhost:5173

## 5. Try it

Log in with your `SEED_PASSWORD`:

| Email | What it can do |
|---|---|
| admin@krikbuzz.local | Start/stop the demo, score any real match |
| scorer@krikbuzz.local | Score the practice match |
| fan@krikbuzz.local | Watch |

- **Demo match**: open Home. A ball arrives about every 3 seconds. It restarts 30 seconds after it finishes.
- **Score yourself**: log in as scorer, open **Score**, start the innings. Open the match in a second window to watch it update.

## 6. Tests (terminal 3, inside `backend`)

    npm test           # scoring rules and match logic, no database needed
    npm run test:api   # real database and sockets; do steps 2 and 3 first

## 7. Production build

    cd frontend
    npm run build      # output goes to frontend/dist
    npm run preview    # check the build locally, with the backend running

    cd ../backend
    npx prisma migrate deploy
    npm start

For a real server, serve `frontend/dist` and forward `/api` and `/socket.io` to the backend on the same HTTPS address, and set `NODE_ENV=production` (this turns off the demo and requires HTTPS for login cookies). This deployment has not been tried.


