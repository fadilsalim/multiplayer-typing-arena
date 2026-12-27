# TypeArena — Real-Time Multiplayer Typing Arena

- **Live Demo (Vercel):** [https://multiplayer-typing-arena.vercel.app](https://multiplayer-typing-arena.vercel.app)
- **Backend API (Render):** [https://typearena-api.onrender.com/api/health](https://typearena-api.onrender.com/api/health)

> **Note:** The backend runs on Render's free tier and spins down after 15 minutes of inactivity. The first request may take 30–50 seconds to wake up.

---

## Overview

**TypeArena** is a real-time multiplayer typing race platform where players spin up private lobbies, share a 6-character room code, and compete head-to-head on **English** passages or real **Code** snippets (`JavaScript`, `Python`, `C++`). It runs on a **server-authoritative** Socket.IO architecture with an in-memory room store (no database required) and automatic cleanup of empty rooms.

---

## Features

### Core MVP
- **Instant Private Rooms & Shareable Links** — Generates unique 6-character uppercase alphanumeric codes (`room:create`), supports case-insensitive joining (`room:join`), one-click **Copy Invite Link**, a direct-link quick name prompt for `/room/:code`, and `sessionStorage` display-name persistence.
- **Lobby Management** — Player roster with distinct hex color dots, ready toggles (`room:toggleReady`), host-only **English / Code** mode switching (`room:setMode`), solo or multiplayer launch (`room:start`), and rematch reset with fresh passages (`room:rematch`).
- **Synced Countdown & Official Timing** — Server-driven `3 → 2 → 1` countdown (`race:countdown`) followed by a synchronized `race:start` timestamp (`startTime`). Official finish time is recorded server-side (`Date.now() - startTime`).
- **Net WPM Leaderboard Ranking** — Computes and stores both **Raw WPM** (gross WPM from passage length and elapsed time) and **Net WPM** (`Math.round(grossWpm * accuracy / 100)`). Reaching the end of the passage finishes immediately (with `Backspace` / `Ctrl+Backspace` allowed mid-race to fix typos). The final leaderboard displays **Rank · Player · Raw WPM · Accuracy · Net WPM · Official Time**, sorted by **Net WPM descending** (faster finish time as tiebreaker, `DNF` at the bottom).
- **Graceful Disconnects & Cold-Start UX** — Mid-race disconnects mark racers as disconnected without breaking the race, reassign `hostId` if the host leaves, auto-finish when all remaining active racers complete, and delete empty rooms automatically. Includes a friendly *"Waking up the game server…"* banner for Render free-tier cold starts.

### Brownie Points
1. **120ms Throttled WebSocket Updates** — `race:progress` emissions are throttled to at most once every `120ms` with a trailing flush timer so rapid typing never floods the socket, while `race:finish` fires immediately on passage completion.
2. **Code Mode (`JavaScript`, `Python`, `C++`)** — Real multi-line programming snippets rendered in monospace with language badges, subtle `↵` newline markers, `Enter` auto-indentation across leading spaces, and smooth `Tab` indentation handling that never blurs the editor.
3. **Colored Ghost Cursors & Live Spectator Mode** — Every racer receives a distinct hex color rendered as a live floating name-labeled ghost cursor tracking their `cursorIndex` inside the passage (vertically stacked when cursors overlap). Joining while a room is in `countdown`, `racing`, or `finished` cleanly enters **Spectator Mode** (`isSpectator: true`) with read-only live tracks and ghost cursors, then automatically promotes spectators to active racers on `room:rematch`.

---

## Architecture & Socket.IO Event Lifecycle

```text
+--------------------------+                         +----------------------------------+
|   React Client (/client) |  <=== Socket.IO ===>    |   Express + Socket.IO (/server)  |
|  Vite + Tailwind + RR v7 |                         |     In-Memory Room Store         |
+--------------------------+                         +----------------------------------+
             |                                                        |
             |--- room:create / room:join (with ack) ---------------->| (generates 6-char code,
             |<-- room:state (lobby, or isSpectator: true mid-race) --|  assigns unique hex color)
             |                                                        |
             |--- room:setMode (host) / room:toggleReady ------------>|
             |<-- room:state -----------------------------------------|
             |                                                        |
             |--- room:start (host) --------------------------------->| (solo allowed, or all
             |<-- race:countdown { count: 3 } ------------------------|  guests ready)
             |<-- race:countdown { count: 2 } ------------------------|
             |<-- race:countdown { count: 1 } ------------------------|
             |<-- race:start { startTime, passage, room } ------------| (authoritative startTime)
             |                                                        |
             |=== [RACING: throttled <= 120ms + trailing flush] ====> |
             |--- race:progress { cursorIndex, progress, wpm, acc } ->|
             |<-- race:progress / room:state (tracks + ghost cursors)-|
             |                                                        |
             |=== [ON PASSAGE END: immediate emission] =============> |
             |--- race:finish { accuracy } -------------------------->| (finishTimeMs = now - startTime,
             |<-- race:playerFinished { finishTimeMs, rawWpm,         |  rawWpm, netWpm = gross * acc/100)
             |                          netWpm, accuracy, rank } -----|
             |<-- race:finished { leaderboard, room } ----------------| (once all active racers finish;
             |                                                        |  sorted by netWpm desc, time asc)
             |--- room:rematch (host) ------------------------------->| (promotes spectators,
             |<-- room:rematch / room:state (fresh passage, lobby) ---|  clears disconnected racers)
```

> **Note:** On `disconnect`, spectators are removed immediately; mid-race racers are marked `disconnected: true`, host ownership is reassigned if needed, the race auto-finishes if all remaining active racers have finished, and empty rooms are deleted automatically.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend (`/client`)** | React 19, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, `socket.io-client`, `lucide-react` |
| **Backend (`/server`)** | Node.js (ESM), Express 4, Socket.IO 4, `cors`, `dotenv` |
| **Testing** | Node.js built-in test runner (`node:test`) + `socket.io-client` |
| **Deployment** | Vercel (`/client` SPA) + Render (`/server` WebSocket API) |

---

## Project Structure

```text
multiplayer_typing_arena/
├── .gitignore
├── README.md
├── client/
│   ├── .env.example          # VITE_API_URL=http://localhost:3001
│   ├── vercel.json           # Catch-all SPA rewrite -> /index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── socket.js
│       ├── context/ArenaContext.jsx
│       ├── pages/{HomePage,RoomPage}.jsx
│       ├── components/{Header,ConnectionBanner,LobbyView,CountdownOverlay,RaceTracks,RacingView,FinishedView}.jsx
│       └── utils/format.js
└── server/
    ├── .env.example          # PORT=3001, CLIENT_URL=http://localhost:5173
    ├── package.json
    ├── src/
    │   ├── index.js          # dotenv entrypoint & graceful shutdown
    │   ├── server.js         # Express + Socket.IO factory, CORS & /api/health
    │   ├── data/passages.js  # English & Code (JS, Python, C++) passage bank
    │   ├── store/roomStore.js
    │   ├── socket/registerHandlers.js
    │   └── utils/colors.js
    └── test/server.test.js
```

---

## Local Setup

### Prerequisites
- **Node.js** `18+` (developed on `v22`)
- **npm** `9+`

### 1. Start the Backend (`/server`)

```bash
cp server/.env.example server/.env
npm --prefix server install
npm --prefix server run dev
```

Default environment variables in `server/.env`:
```env
PORT=3001
CLIENT_URL=http://localhost:5173
```
*(In production, `CLIENT_URL` supports comma-separated origins, e.g. `https://your-app.vercel.app,http://localhost:5173`.)*

Verify the health endpoint at `http://localhost:3001/api/health`, or run the automated test suite:

```bash
npm --prefix server test
```

### 2. Start the Frontend (`/client`)

In a second terminal:

```bash
cp client/.env.example client/.env
npm --prefix client install
npm --prefix client run dev
```

Default environment variable in `client/.env`:
```env
VITE_API_URL=http://localhost:3001
```

Open `http://localhost:5173` in two browser tabs (or share the generated `/room/:code` link) to race with live ghost cursors.

To produce a production build:

```bash
npm --prefix client run build
```

---

## Deployment Notes

- **Vercel (`/client`)**: Set the root directory to `client` and configure `VITE_API_URL` to your deployed Render backend URL. [`client/vercel.json`](client/vercel.json) defines a catch-all rewrite (`/(.*)` → `/index.html`) so direct visits and refreshes on shareable `/room/:code` routes resolve to the React SPA instead of returning a `404`.
- **Render (`/server`)**: Set the root directory to `server`, build command to `npm install`, start command to `npm start`, and configure `CLIENT_URL` with your deployed Vercel origin (comma-separated if allowing multiple origins).
