# Arena

Live quizzes for a room full of people. The host puts a question on the big screen, everybody answers
from their own phone, and the standings move after every question.

MongoDB, Express, React, Node.js, Socket.IO, Tailwind and Vite, in one repository and one Docker image.

## What it does

- **Twelve kinds of cards:** multiple choice, true/false, multiple select, typed answer, poll, ordering,
  matching, fill in the blanks, tap a spot on a picture, sorting into categories, drawing, and slides in between.
  Any question can be worth 2X or 3X, carry a picture, sound or video, or show its picture for a few seconds only.
- **Teams:** players pick theirs when they join. In the lobby the host can move anybody, by dragging or by
  tapping. Teams of different sizes are scored fairly (see [Scoring](#scoring)).
- **Power cards:** three random ones per player, out of extra time, 50/50, shield, heist, freeze and double or nothing.
- **The host stays in charge:** open the results early, accept an answer that was marked wrong, rename or
  remove a player, end the game at any moment.
- **The interface in Arabic and English**, from right to left in Arabic. The device decides, until somebody presses the
  button at the top, so the host and every player can each use their own.
- **Questions in both languages, side by side:** every question is laid out in its own reading direction, and typed Arabic
  is accepted however a phone keyboard writes it (hamzas, final ya, ta marbuta, diacritics, Arabic digits).
- **A light and a dark look.** The device decides, until somebody presses the button at the top.
- **Players need no account.** A PIN or the QR code, a name and one of 102 characters is enough. With an account
  they also collect XP, levels and coins.

## Getting started

You need Node.js 20 or newer (CI and the Docker image use 24) and MongoDB.

```bash
npm install
docker compose up -d                     # MongoDB, unless you already run one
cp server/.env.example server/.env       # then set the two JWT secrets
npm run seed -w server                   # optional: demo@arena.dev / demopass123, with two demo quizzes
npm run dev
```

The site is on http://localhost:6060, the server on http://localhost:8000. Any long random string will do as a
secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

To try a game alone, host a quiz in one window and open `/join` in a private window for every player. Phones on the
same wifi can join through your computer's own address, for example `http://192.168.1.20:6060/join`.

## Tests

```bash
npm test                                                 # scoring, game flow, sockets, quiz editor; no database needed
SMOKE_URL=http://localhost:8000 npm run smoke -w server  # one whole game against a running server
```

Every pull request runs the tests and the build, then builds the Docker image, starts it next to a database and
plays a game against it (`.github/workflows/ci.yml`).

## Going live

```bash
docker build -t arena .
docker run -p 8000:8000 -e MONGO_URI=... -e JWT_ACCESS_SECRET=... -e JWT_REFRESH_SECRET=... -e CLIENT_ORIGIN=https://... arena
```

| Variable | |
| --- | --- |
| `MONGO_URI` | Address of the database. Required in production |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two different long random strings. Required. Changing them signs everybody out |
| `CLIENT_ORIGIN` | The public address of the site. Several are separated by commas |
| `PORT` | 8000 unless the hosting service sets it |
| `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Requests per minute and address: 1500 in general, 40 for logging in and signing up. A room full of phones on one wifi counts as one address |

`railway.json` holds the settings for Railway: health check on `/health`, and ten seconds between the stop signal and
the end, in which the server writes down the games that are running.

Run **one instance only**. Live games are held in memory, so a second instance would not know the games of the first.

## How a game survives real life

- **A phone locks, reloads or loses its wifi.** Its seat is kept, together with the score. It comes back by itself with a
  token that only this phone has, and an answer that could not be sent is sent then.
- **Time runs out while somebody is still typing.** The server asks every phone for what it has so far, and shows the
  results as soon as all of them replied, after 0.9 seconds at the latest.
- **The server restarts.** The game is written to the database at every step and picked up again from there. At worst the
  question that was open is played once more.
- **The database goes away.** The game carries on, and the results are saved once it is back.
- **Clocks differ.** Every countdown runs on the server's clock.
- **A hundred phones do something at once.** Joins, progress and reactions are collected and sent in batches, and each
  phone only gets what it shows.

## Scoring

In `server/src/utils/scoring.js`.

- A right answer earns between half and all of the points of the question, depending on how fast it came, times the
  multiplier of the round. Each right answer in a row before it adds 10 %, up to 50 %.
- A partly right answer (multiple select, ordering, matching, blanks, spots, sorting) earns its share of that. It ends a
  streak, and so does letting the time run out.
- Drawings earn all of the points and polls half, for taking part.
- **Teams:** average per player × size of the smallest team. Somebody who joined late, or whose phone died, only counts for
  the questions they were there for.
- The same score is the same place.
- Accounts get `100 + 50 × right answers` XP, and 200 more for a win; 10 coins, or 50 for a win. Level n + 1 takes
  `250 × n^1.5` XP.

## Project layout

```
server/src
  index.js, app.js        start and stop; HTTP, security headers, static files
  routes/                 accounts, quizzes, sessions
  models/                 User, Quiz, Session
  sockets/                what the host and the players may ask for
  services/game/          the live game: store, participants, flow, views, broadcast, persist, housekeeping
  services/powerups...    the power cards
  utils/                  scoring and grading, nicknames, tokens, PINs
server/test               the engine and real socket connections, without a database; smoke.test.js needs a server
client/src
  pages/                  Landing, Login, Register, Dashboard; quiz/, host/, play/
  components/             what the pages share
  lib/                    connection, clock, seat, sound, characters, direction of the text
  lib/i18n.js, arabic.js  the interface in both languages; `npm test -w client` lists what has no Arabic yet
  index.css               the colours of both looks, surfaces, buttons, answer colours, motion
client/tailwind.config.js names those colours, and holds the ones that never change
client/public/start.js    picks the look and the language before the first paint
```

## HTTP API

Under `/api/v1`. "Login" means a `Bearer` access token.

| Method | Route | | |
| --- | --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | | returns the user and two tokens; log in with the email or the username |
| POST | `/auth/refresh` | | a new pair of tokens; the old one stays valid for a minute, in case the reply got lost |
| POST | `/auth/logout` | Login | ends this login only |
| GET | `/auth/me` | Login | |
| GET, POST | `/quizzes` | Login | my quizzes; a new one |
| GET, PUT, DELETE | `/quizzes/:id` | Login | read: mine or public; change: mine |
| POST | `/quizzes/:id/duplicate` | Login | mine or public |
| GET | `/quizzes/public?q=` | | |
| POST | `/sessions` | Login | hosts a quiz, returns the PIN |
| GET | `/sessions/by-pin/:pin` | | 410 once the game has ended |
| GET | `/sessions/:id` | Login | the host's own, with all answers |

## Socket events

Every request is acknowledged, with its result or with `{ error, code }`.

**Players:** `play:peek { pin }`, `play:unpeek`, `play:join { pin, token?, nickname, avatarId, teamId, accessToken? }`,
`play:answer { questionIndex, ... }`, `play:react { emoji }`, `play:leave`, `power:targets`,
`power:activate { cardId, targetId? }`

**Host:** `host:join { pin, token }`, `host:start`, `host:reveal { from }`, `host:next { from }`, `host:end`,
`host:grade { text, correct, blank? }`, `host:rename`, `host:assignTeam`, `host:kick`, `host:leave`. `from` is the number of the
question on screen, so that a double tap cannot skip one.

**From the server:** `room:update`, `lobby:update` (host), `question:start`, `question:progress` (host), `question:closing` (phones
hand in what they have and acknowledge), `question:reveal`, `reveal:update` (host), `grade:update`, `game:end`, `reward:granted`,
`power:effect`, `power:broadcast` (host), `reactions`, `host:presence`, `player:kicked`, `player:renamed`, `player:teamChanged`,
`player:replaced`

Both sides can ask for `time:sync`.

## Security

Argon2id for passwords. Access tokens live 15 minutes; refresh tokens 30 days, change with every use and can be revoked one by
one. Input is checked with Zod, headers are set by Helmet with a strict content policy, requests are rate limited, and what
players and the projected host screen receive never contains the answer to an open question.

Not there yet: confirming email addresses and resetting a forgotten password.

## Credits

- **Characters:** the 102 avatars in `client/public/avatars` are by [max.icons](https://www.flaticon.com/authors/maxicons) under
  the [Flaticon licence](https://www.flaticon.com/legal#nav-flaticon-agreement), free to use **with attribution**: keep the
  credit line in the avatar picker.
- **Fonts:** [Montserrat](https://github.com/JulietaUla/Montserrat) and [Cairo](https://github.com/Gue3bara/Cairo), SIL Open Font License.
- **Icons:** [Lucide](https://lucide.dev), ISC licence.

The code is under the MIT licence.
