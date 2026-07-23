# Arena — Real-time Quiz Platform (MERN MVP)

A live multiplayer quiz app in the spirit of Kahoot/Gimkit, built as a working MVP on top of the [Arena design doc](https://example.com).
Stack: **MongoDB · Express · React · Node.js · Socket.IO · Tailwind · Vite**.

## ✨ What's in this MVP

- **Auth** — register / log in / JWT access + refresh-token rotation, password hashing with Argon2id
- **Quiz authoring** — create, edit, delete quizzes with multiple-choice questions, time limits, points, tags, cover color
- **Live multiplayer games** — host generates a 6-digit PIN, players join from any browser with a nickname
- **Real-time engine** — Socket.IO with separate host/player events, server-authoritative scoring, speed-weighted points + streak bonus
- **Gamification core** — XP curve, levels, coins, win/accuracy stats persisted per user
- **Reactive UI** — Tailwind + Zustand, responsive (works on mobile for players, big-screen for host)

Architecture mirrors the design doc — routes, models, services, sockets are split so the rest of the spec (more question types, Redis adapter, MMR, Battle Pass, friends, tournaments) can be layered on without restructuring.

## 🚀 Quickstart

### Prereqs
- **Node.js ≥ 20**
- **MongoDB** (local install, or use the included `docker-compose.yml`)
- npm 10+

### 1. Install
```bash
git clone <your-repo>   # or unzip this folder
cd arena
npm install             # installs workspaces (server + client)
```

### 2. Start MongoDB
Either start your local Mongo, or:
```bash
docker compose up -d
```

### 3. Configure environment
```bash
cp server/.env.example server/.env
# Edit server/.env and set JWT secrets (any long random strings work for dev)
```

A quick way to generate secrets:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. (Optional) Seed demo data
```bash
npm run seed -w server
# Creates demo@arena.dev / demopass123 with a "World Capitals" quiz
```

### 5. Run both apps
```bash
npm run dev
```
- Client: http://localhost:6060
- Server: http://localhost:8000  (health: `/health`, API: `/api/v1`)

You can also run them separately:
```bash
npm run dev:server
npm run dev:client
```

## 🕹️ Try it end-to-end

1. **Browser tab 1 (host):** open http://localhost:6060, register or log in as demo, click **Host** on the seeded "World Capitals" quiz.
2. **Browser tab 2/3 (players):** open `/join` (incognito tabs work great for separate players), enter the PIN shown on the host screen, pick a nickname, join.
3. On the host tab, click **Start game**. Players see questions appear; tap an answer.
4. Host advances each question; final scoreboard shows on both ends.

## 🗂️ Project layout

```
arena/
├─ package.json            # npm workspaces root
├─ docker-compose.yml      # local MongoDB
├─ server/
│  ├─ src/
│  │  ├─ index.js          # entry, attaches Socket.IO
│  │  ├─ app.js            # Express assembly
│  │  ├─ config/           # env + mongoose
│  │  ├─ models/           # User, Quiz, Session
│  │  ├─ routes/           # auth, quizzes, sessions
│  │  ├─ middleware/       # auth, validation, errors
│  │  ├─ services/         # game.service.js (in-memory game state)
│  │  ├─ sockets/          # host.handler.js, play.handler.js
│  │  ├─ utils/            # scoring, pin, jwt
│  │  └─ scripts/seed.js
│  └─ .env.example
└─ client/
   ├─ index.html
   ├─ vite.config.js       # proxies /api + /socket.io → :8000
   ├─ tailwind.config.js
   └─ src/
      ├─ main.jsx, App.jsx
      ├─ components/       # Layout, Avatar, ProtectedRoute
      ├─ pages/            # Landing, Login, Register, Dashboard
      │   ├─ quiz/         # QuizList, QuizEditor
      │   ├─ host/         # HostStart, HostRoom
      │   └─ play/         # Join, PlayRoom
      ├─ lib/              # api (axios) + socket (singleton)
      └─ store/            # auth (zustand + persist)
```

## 🔌 API surface

All endpoints are prefixed `/api/v1`.

| Method | Route                         | Auth   | Notes                              |
| ------ | ----------------------------- | ------ | ---------------------------------- |
| POST   | `/auth/register`              | —      | returns user + tokens              |
| POST   | `/auth/login`                 | —      | email **or** username + password   |
| POST   | `/auth/refresh`               | —      | rotates refresh token              |
| POST   | `/auth/logout`                | Bearer | revokes a refresh token            |
| GET    | `/auth/me`                    | Bearer |                                    |
| GET    | `/quizzes`                    | Bearer | my quizzes                         |
| GET    | `/quizzes/public?q=`          | —      | text search across public quizzes  |
| GET    | `/quizzes/:id`                | Bearer | mine, or public                    |
| POST   | `/quizzes`                    | Bearer | create                             |
| PUT    | `/quizzes/:id`                | Bearer | owner only                         |
| DELETE | `/quizzes/:id`                | Bearer | owner only                         |
| POST   | `/sessions`                   | Bearer | host creates session, returns PIN  |
| GET    | `/sessions/by-pin/:pin`       | —      | players verify a PIN before join   |

## 📡 Socket events

Connection is at the root namespace. Auth token (optional for players) is sent in the handshake `auth.token`.

### Host → Server (with ack)
- `host:join { pin }`
- `host:start`
- `host:next`
- `host:reveal`
- `host:end`
- `host:kick { participantId }`

### Player → Server (with ack)
- `play:join { pin, nickname }`
- `play:answer { choiceId }`
- `play:leave`

### Server → Clients
- `lobby:update { participants }`
- `question:start { question, startedAt }`
- `question:progress { questionIndex, answeredCount, totalParticipants }` (host only)
- `question:reveal { ... }` (different payload for host vs. player)
- `game:end { leaderboard }`
- `reward:granted { xp, coins, level }` (per logged-in player)
- `player:kicked { reason }`

## 🧠 Scoring

`server/src/utils/scoring.js`

- Correct + fast = up to **1.5×** base points; wrong = 0
- Streak bonus: +10% per consecutive correct, capped at +50% (5+ in a row)
- End-of-game XP: `100 + 50 × correctAnswers + (winner ? 200 : 0)`
- Level curve: level `n` requires `250 × n^1.5` cumulative XP
- Coins: +10 per game played, +50 for a win

## 🔒 Security notes

- Passwords hashed with **Argon2id** (`argon2` package, default params)
- Access tokens (15 min) + refresh tokens (30 days, rotated on use, revocable per device)
- Helmet, CORS allow-list, rate limiting on `/api/*`
- Input validated end-to-end with **Zod** schemas
- Mongo injection protection via Mongoose typed schemas + strictQuery

This MVP omits things you'd want before going to production:
- Email verification + password reset
- CSRF (we use Bearer tokens, not cookies for the JWT, so it's lower-risk, but consider hardening)
- More aggressive rate limiting on auth endpoints specifically
- Audit logging
- Sentry / OpenTelemetry instrumentation

## 📈 Scaling beyond MVP

The in-memory `GameStore` in `game.service.js` is the single hot spot. To scale horizontally:

1. Move active-game state into **Redis** (hash keyed by PIN; participants in a sorted set for the leaderboard).
2. Add the official **Socket.IO Redis adapter** so emits fan out across pods.
3. Pull session lookups (`by-pin`) into Redis with a TTL once the host creates a session.
4. Shard game rooms via consistent hashing on PIN; the cluster auto-balances.

Everything else (REST API, Mongo, JWTs) is already horizontally safe.

## 🛣️ Roadmap parked from the spec

The full design doc covers a lot more than this MVP ships. Likely next steps in priority order:

1. **More question types** — true/false (already in the schema, just needs UI), short-answer, open poll, ordering
2. **Redis adapter** + horizontal scaling
3. **Power-ups / cosmetics**, coin store
4. **Friends + DMs**, party system, tournaments
5. **MMR / Glicko-2** competitive mode
6. **AI quiz generation** (paste text → quiz)
7. **Mobile native** wrappers

## 📜 License

MIT — do whatever you want with it.

**Avatar art credit:** the 102 player avatars in `client/public/avatars` are game-character
icons by [max.icons](https://www.flaticon.com/authors/maxicons) under the
[Flaticon Free License](https://www.flaticon.com/legal#nav-flaticon-agreement) (free for
personal and commercial use **with attribution** — keep the credit line shown in the
avatar picker if you redistribute).
