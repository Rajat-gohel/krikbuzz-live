<img width="1920" height="1200" alt="Screenshot (333)" src="https://github.com/user-attachments/assets/57c9c3ab-bb78-43bd-877e-81884bf9bae2" /><img width="1920" height="1200" alt="Screenshot (338)" src="https://github.com/user-attachments/assets/f9e0632b-d717-4645-9d40-87179ea9f45c" /><img width="1920" height="1200" alt="Screenshot (339)" src="https://github.com/user-attachments/assets/fa004451-b8ba-4797-9bda-c0380594d380" /><img width="1920" height="1200" alt="Screenshot (340)" src="https://github.com/user-attachments/assets/05163a7e-e0e2-4eb7-b565-f6284660d7b1" /><img width="1920" height="1200" alt="Screenshot (341)" src="https://github.com/user-attachments/assets/4205b05d-f782-4b06-a90d-478accb73292" /># Krikbuzz Live

**A real-time cricket match centre built with React, Node.js, Express,
PostgreSQL, Prisma, native WebSockets, and optional Google Gemini AI.**

Krikbuzz Live brings live-style cricket scoring, ball-by-ball updates,
match predictions, fan interaction, and AI-assisted cricket insights
into one responsive web application.

------------------------------------------------------------------------

## Project Overview

Krikbuzz Live is a full-stack cricket platform designed to demonstrate
real-time data delivery and modern web application development. Match
and delivery data are stored in PostgreSQL through Prisma. The backend
exposes REST APIs and a native WebSocket endpoint so connected clients
can receive live match events.

The project includes a simulated demo match for development and
demonstration. The simulator generates sample deliveries; it is **not an
official cricket data feed**.

## Key Features

### Match Centre

-   Match listing and match details
-   Live-style scoreboard and ball-by-ball feed
-   Persistent match and delivery records in PostgreSQL
-   Demo simulator that generates a delivery approximately every three
    seconds
-   WebSocket reconnect support with replay of deliveries after a
    supplied sequence number

### Accounts and Administration

-   JWT-based user signup and login
-   Fan and administrator roles
-   Protected routes and admin-only manual simulation endpoint

### Fan Engagement

-   Over-run predictions, locking, scoring, and leaderboard
-   Match chat with request-rate limiting
-   Optional AI-assisted chat moderation

### Cricket Intelligence

-   Ask the Match answers grounded in stored match statistics
-   Match summaries, player analysis, team comparisons, and match
    insights
-   Optional Gemini-generated commentary with deterministic fallback
    responses

### Technical Features

-   REST API built with Express
-   Native WebSockets for real-time updates
-   PostgreSQL persistence with Prisma ORM
-   Responsive React user interface
-   Environment-based configuration for secrets and service URLs

------------------------------------------------------------------------

## Technology Stack

  -----------------------------------------------------------------------
  Layer                               Technology
  ----------------------------------- -----------------------------------
  Frontend                            React, Vite

  Backend                             Node.js, Express

  Database                            PostgreSQL

  ORM                                 Prisma

  Authentication                      JSON Web Tokens (JWT)

  Real-time communication             Native WebSockets (`ws`)

  AI integration                      Google Gemini API (optional)

  Deployment                          Vercel (frontend) and Render
                                      (backend/database, as configured)
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## Application Architecture

``` text
React + Vite frontend
        |
        | HTTPS REST API
        | WSS real-time connection
        v
Node.js + Express backend
        |
        +---- Prisma ORM ---- PostgreSQL
        |
        +---- WebSocket event broadcaster
        |
        +---- Demo match simulator
        |
        +---- Optional Gemini AI
```

------------------------------------------------------------------------

## Requirements

-   Node.js 20 or later
-   npm
-   PostgreSQL 14 or later
-   Git (recommended)

Use the Node.js version supported by your deployment platform and the
project's `package.json`.

## Local Installation

### 1. Clone the repository

``` bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd krikbuzz-live
```

### 2. Configure PostgreSQL

Create a PostgreSQL database named `krikbuzz`, or use an existing
development database.

Example database URL:

``` env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/krikbuzz?schema=public"
```

Replace `YOUR_PASSWORD` with your local PostgreSQL password. Do not
commit credentials.

### 3. Configure and start the backend

``` bash
cd backend
npm install
```

Create your environment file from the supplied example:

**Windows PowerShell**

``` powershell
Copy-Item .env.example .env
```

**macOS / Linux**

``` bash
cp .env.example .env
```

Set the required values in `backend/.env`. At minimum, configure:

``` env
NODE_ENV=development
PORT=5000
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/krikbuzz?schema=public"
JWT_SECRET="REPLACE_WITH_A_LONG_RANDOM_SECRET"
CLIENT_ORIGIN="http://localhost:5173"
```

Gemini and external cricket API keys are optional unless the
corresponding integrations are being used:

``` env
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-2.0-flash"
CRICKET_API_KEY=""
```

Install dependencies, generate the Prisma client, apply migrations, and
start the backend:

``` bash
npx prisma generate
npx prisma migrate dev
npm run dev
```

If the project does not define a `dev` script, check
`backend/package.json` and use its configured development command. For
production, use the project's production start script and
`npx prisma migrate deploy`.

### 4. Configure and start the frontend

Open a second terminal:

``` bash
cd frontend
npm install
```

Create the frontend environment file:

**Windows PowerShell**

``` powershell
Copy-Item .env.example .env
```

**macOS / Linux**

``` bash
cp .env.example .env
```

Configure the backend URLs:

``` env
VITE_API_URL=http://localhost:5000
VITE_WS_URL=ws://localhost:5000
```

Start the frontend:

``` bash
npm run dev
```

Open the local Vite URL shown in the terminal, normally:

``` text
http://localhost:5173
```

------------------------------------------------------------------------

## API Overview

  --------------------------------------------------------------------------------------
  Method                  Endpoint                               Purpose
  ----------------------- -------------------------------------- -----------------------
  GET                     `/health`                              Backend health check

  GET                     `/api/health`                          API and database health
                                                                 check, if enabled

  POST                    `/api/auth/signup`                     Register a user

  POST                    `/api/auth/login`                      Authenticate a user

  GET                     `/api/matches`                         Retrieve stored matches

  GET                     `/api/matches/:id/balls?since=<seq>`   Retrieve match
                                                                 deliveries

  GET                     `/api/matches/:id/leaderboard`         Retrieve prediction
                                                                 leaderboard

  POST                    `/api/matches/:id/predictions`         Submit an over
                                                                 prediction

  POST                    `/api/matches/:id/chat`                Send a chat message

  POST                    `/api/matches/:id/ask`                 Ask a question about a
                                                                 match

  POST                    `/api/matches/:id/simulate`            Admin-only manual
                                                                 simulation
  --------------------------------------------------------------------------------------

The exact request fields and response shapes are defined by the backend
route implementations.

## WebSocket

Connect to the match event stream using:

``` text
ws://localhost:5000/ws?matchId=demo&since=0
```

For production, use `wss://` with the deployed backend host.

The `since` parameter allows a client to request historical deliveries
after a known sequence number before receiving new live events.

Example ball event:

``` json
{
  "type": "ball",
  "seq": 1,
  "innings": 1,
  "over": 0,
  "ball": 1,
  "runs": 1,
  "isWicket": false
}
```

Example chat event:

``` json
{
  "type": "chat",
  "message": {
    "text": "Great shot!"
  }
}
```

------------------------------------------------------------------------

## Demo Data and Simulator

The `demo` match is intended for development and demonstrations. The
simulator generates sample ball events and stores them in PostgreSQL.
The frontend can receive these updates through the WebSocket connection.

**Important:** Simulated deliveries are sample data. They must not be
presented as official live cricket scores.

External cricket-provider data, when configured, is retrieved through
the separate external cricket matches endpoint. Availability and
freshness depend on the provider, API key, quota, and cache
configuration.

## Testing and Production Build

Run the backend tests from the backend directory if the scripts are
available:

``` bash
npm test
```

Build the frontend:

``` bash
cd frontend
npm run build
```

The production frontend output is normally written to:

``` text
frontend/dist
```

Before deployment, verify the environment variables, database
connection, migrations, API requests, CORS origins, and WebSocket
connection.

## Deployment Configuration

A typical split deployment uses:

-   **Frontend:** Vercel
-   **Backend:** Render
-   **Database:** PostgreSQL hosted by Render or another PostgreSQL
    provider

Example frontend production environment:

``` env
VITE_API_URL=https://YOUR-BACKEND.onrender.com
VITE_WS_URL=wss://YOUR-BACKEND.onrender.com
```

Example backend production environment:

``` env
NODE_ENV=production
CLIENT_ORIGIN=https://YOUR-FRONTEND.vercel.app
DATABASE_URL=YOUR_PRODUCTION_DATABASE_URL
JWT_SECRET=YOUR_PRODUCTION_SECRET
```

Configure these values in the hosting providers' environment settings.
Redeploy the frontend after changing Vite environment variables because
they are embedded during the build.

Never commit `.env` files, database URLs, JWT secrets, Gemini keys, or
external API keys.

------------------------------------------------------------------------

## Engineering Notes and Limitations

-   Delivery writes are serialized per match in the single-process
    starter implementation.
-   Multi-instance deployment requires a shared sequencing/locking
    strategy and a cross-instance event broadcaster such as Redis
    Pub/Sub.
-   WebSocket replay and live delivery ordering must be tested under
    reconnects and concurrent writes.
-   The demo simulator is for demonstration only and is not a source of
    official scores.
-   Gemini is optional. Fallback behavior should remain available when
    the API key is missing, quota is exhausted, or the service is
    unavailable.
-   Before production use, add comprehensive automated tests, stronger
    abuse prevention, structured logging, monitoring, backups, and a
    documented migration process.

## Security

-   Use HTTPS and WSS in production.
-   Use strong, unique secrets and store them only in environment
    variables.
-   Do not expose administrator privileges through public signup.
-   Validate and rate-limit user input on the server.
-   Restrict CORS to trusted frontend origins.
-   Protect database credentials and rotate any credentials that may
    have been exposed.

## Repository Structure

``` text
krikbuzz-live/
├── backend/
│   ├── prisma/
│   └── src/
├── frontend/
│   └── src/
├── docs/
└── README.md
```

The exact folder contents may vary with the current project version.

## Image Gallery
<img width="1920" height="1200" alt="Screenshot (332)" src="https://github.com/user-attachments/assets/24ebca62-27b2-4c88-8a0b-a867157a10db" />
<img width="1920" height="1200" alt="Screenshot (333)" src="https://github.com/user-attachments/assets/f916601f-2ec1-435c-91fe-0b2f5cc58427" />

<img width="1920" height="1200" alt="Screenshot (334)" src="https://github.com/user-attachments/assets/b56dda0e-cec1-413b-93cf-f43f376e5423" />
<img width="1920" height="1200" alt="Screenshot (335)" src="https://github.com/user-attachments/assets/cff05587-9a88-4a80-abe7-d5e7cbf7042c" />

<img width="1920" height="1200" alt="Screenshot (336)" src="https://github.com/user-attachments/assets/d0d4a273-88af-4bcb-b187-78f10c85fba5" />
<img width="1920" height="1200" alt="Screenshot (337)" src="https://github.com/user-attachments/assets/a41e44f4-6ced-436a-b4a4-3498295553e4" />

<img width="1920" height="1200" alt="Screenshot (338)" src="https://github.com/user-attachments/assets/0e16f5c3-6b90-4dd8-afd7-5c46f7684f03" />
<img width="1920" height="1200" alt="Screenshot (339)" src="https://github.com/user-attachments/assets/47f72785-e6cf-4059-b56d-326ba0521ec3" />
<img width="1920" height="1200" alt="Screenshot (340)" src="https://github.com/user-attachments/assets/d56479f2-dea1-4f54-9ba7-a488ae814f57" />
<img width="1920" height="1200" alt="Screenshot (341)" src="https://github.com/user-attachments/assets/3148094e-c9e3-4602-bd9c-52a365c7b06c" />

<img width="1920" height="1200" alt="Screenshot (343)" src="https://github.com/user-attachments/assets/d282d44c-32ec-4495-98d2-969788deb53c" />





------------------------------------------------------------------------

## Project Summary

**Krikbuzz Live** demonstrates a full-stack, real-time cricket
application combining persistent match data, live event streaming, user
engagement, prediction features, and optional AI-powered cricket
assistance.
