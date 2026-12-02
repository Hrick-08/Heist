# The Last Heist

A GTA VI themed campus heist event built by **GDG Campus Chitkara**.

Crews register and get a **TEAM ID** and passcode, but nobody enters the heist
automatically — control flips each crew's **In heist** switch and sends its
login details. The leader signs in, works a board of targets, buys clues with
cash, and survives three elimination rounds — **20 → 10 → 5** — before the last
crew standing empties the vault.

| | |
| --- | --- |
| **Stack** | Next.js 16 (App Router, Turbopack, Cache Components) · React 19 · Tailwind v4 · MongoDB · `jose` (signed session cookie) |
| **Roles** | Team leader (`/login`) and event control (`/admin/login`) |
| **Currencies** | **Points** drive the leaderboard and survival. **Cash** buys clues, bribes the police and funds the endgame. Cash never appears on the leaderboard. |

---

## Getting started

```bash
npm install
cp .env.example .env     # then fill in your own values
npm run dev              # http://localhost:3000
npm run build && npm start
```

Open the dev server as **`localhost:3000`**, not `127.0.0.1:3000`. The dev HMR
socket and the client hydration of the target page both behave themselves on
`localhost` and not on the IP form; production (`npm start`) does not care.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE` | MongoDB connection string (`mongodb://…` or `mongodb+srv://…`) |
| `DATABASE_NAME` | Database name. Defaults to `last-heist`. |
| `AUTH_SECRET` | Secret used to sign the session cookie (≥ 16 characters). |
| `ADMIN_USERNAME` | Control-room operator username. Defaults to `admin`. |
| `ADMIN_PASSWORD` | Control-room operator password. Defaults to `heist-control`. |

The published pool ships with the code: 32 coding targets in three tiers
(`T-01` → `T-36`, 10 / 15 / 25 points, solved in **JavaScript, Python or SQL**
in the browser) and six physical station games, plus six Dexter missions. It is written to an empty database
automatically, or from **Control room → Settings → Seed the task pool**.

To replace a pool you have already edited with the published one, use
**Control room → Settings → Load published pool**. It clears the old targets and
sets the format to three rounds and twenty crew slots. Targets no crew has
cleared are deleted along with their pending allotments; anything a crew has
already banked stays in the pool switched off, so scoreboards still add up. A
restore point is taken first, so **Undo** puts the old pool back.

Round 2 carries eight targets rather than the sheet's twelve: `T-18` (git
command), `T-19` (Big-O), `T-20` (HTTP status codes) and `T-22` (CSS centring)
were dropped because none of them can be signed off by running the crew's
answer against test cases.

---

## Running the event

### 1. Register the crews

**Control room → Crews → Register a crew.** For every crew enter:

- crew name and the **leader's login email** (the login id),
- leader name, phone and **leader photo** (resized to 480px in the browser and
  stored on the crew record),
- 3–4 further members (4–5 people per crew including the leader),
- an optional passcode — leave it blank and one is generated.

The panel returns the generated **TEAM ID** and **passcode**. New crews start
as **not in the heist** and cannot sign in yet — registration never enters a
crew automatically.

**Control room → Crews → In heist.** Flip the switch for every crew you want in
the heist (up to the slot limit in Settings). Admitting a crew gives it the
current round's board. Click **Login** on the same row to reveal its Team ID,
login email and passcode, then **Copy** or **Email** to send them to the leader
by hand — the control room does not send mail itself. Switching a crew off
signs it out immediately but keeps its score and tasks. If a crew was created
by mistake, **Delete** on the row removes it and returns its sign-up to pending
so you can generate fresh credentials (crews in the heist must be switched out
first).

### 2. Open round 1

**Control room → Overview → Allocate round 1 targets.**

- **Physical** targets go to every crew — they are the same for all.
- **Shared technical tiers** (the published coding targets, flagged `shared`)
  are also dealt to every crew, round-robin, so a tier of twelve still reaches
  twenty crews.
- **Unshared technical** targets keep the older rule: dealt **one crew at a
  time**, never handed to two crews in the same round. A round with no shared
  target falls back to this.

Crews admitted later get the current round's board when their switch is turned on.

### 3. Verify targets at the desk

Crews come to the desk and show their work. Two ways to sign it off:

- **Direct** — open the crew (**Control room → Crews → Verify**) and hit
  **Mark complete**. Points and cash land immediately. **Revert** takes a target
  back and removes the reward.
- **Via a request** — the crew taps **“Done at the desk? Request approval”** on
  the target (or **“Dexter mission done? Request sign-off”** on a Dexter
  mission) and it lands in **Control room → Approvals**. The queue shows the
  crew, the target and the reward, with **Approve & pay** and **Dismiss**.

Approving is what pays out, and it is recorded against the operator who
approved it. Dismissing closes the request without a reward — the crew can
raise it again. Signing a target off directly also closes any request the crew
had queued for it, so the queue never goes stale.

The sidebar shows a live count of requests waiting, and the overview links
straight to the queue.

### 4. Coding targets: the in-browser editor and the grading desk

Crews solve the coding targets in a CodeMirror editor on their own device and get
feedback immediately. Read this before touching the grading code.

**Nothing a crew types is ever executed by this server.** The test cases travel to the
browser and the answer runs in a Web Worker on the crew's machine. Python and SQLite run
there too, using runtimes self-hosted in `public/` (Pyodide, sql.js), because venue Wi-Fi
cannot be trusted and the CSP is `'self'`. This is a friendly 90-minute event, not a
code-evaluation service: the property we protect is *"the crew that gets this to pass
really did solve the task"*, not *"no crew can ever beat the checker"*.

The chain that turns green cases into a leaderboard move:

1. The crew solves a target; all their targets go green on their board.
2. They press **"We're done"** (`/api/team/round-call`). Harmless: nothing is awarded,
   an incomplete call simply has nothing to award, and it can be pressed again.
3. A volunteer opens **Control room → Grading desk**, picks that crew and device, and
   presses **Verify on this device**, which **re-runs the frozen suite**. The desk
   rebuilds the same suite from the same per-crew seed, so nobody has to trust the
   crew's screen. A code-hash check says whether the stored answer is the one that passed.
4. The volunteer presses **Record**, writing an *attested submission* - the only thing
   the browser can send that has any effect on score, and even then only after a human
   at the desk asked for it.
5. An operator confirms it. Points land, and the round's speed bonus is awarded at the
   decayed value for that instant. The button is disabled until every one of the crew's
   targets is verified, so an over-eager volunteer cannot award early.

Deliberate decisions, in case they look like omissions:

* **The editor is typing-only.** The point is not that a paste shortcut cannot be beaten;
  it is that a pasted answer is not silently accepted as "solved at the event". A paste
  attempt is recorded as an anomaly signal for the volunteer. There is no punishment.
* **The bonus decays, it never penalises.** No submission subtracts points, there is no
  ceiling on how long a crew may take, and a resubmit cooldown never costs anything.
* **Case pools are authored in the open** (`scripts/pool-defs-round*.mjs` →
  `lib/case-pools.ts`) and validated by `npm run check`, which runs every reference
  solution against the pool it ships. Visible cases are the practice ones; a handful of
  extra cases are seeded per crew and report **pass/fail only**, never the expected
  value, or the suite would be self-solving.
* **Two checkers must agree.** `scripts/author-case-pools.mjs` compares its own
canonicaliser against the one spliced into the grader workers - the two disagreeing is how
  a suite passes on a crew's laptop and fails at the desk.
* **Every grading change goes through `withRollback()`**, so Undo restores submissions and
  round calls along with everything else.
* **Per-crew seeds make re-runs reproducible** (`lib/dealing.ts`): the same team, target
  and round always produce the same suite, on the crew's device and on the volunteer's.

### Testing the grading path without Atlas

Three helpers exist because the grading path has to work on venue hardware, and
you should not have to trust a shared cluster to prove it does:

```bash
node scripts/local-db.mjs     # throwaway mongod on 127.0.0.1:27077 (data in .cache/mongo)
DATABASE=mongodb://127.0.0.1:27077/last-heist npm run dev
node scripts/add-crews.mjs 3  # three crews with a known passcode, for signing in as a crew
npm run check                 # dealing + checker parity + every reference against its own pool
```

Then **`/dev/lab`** runs the shipped editor against the shipped case pools with no
account and no database: pick a target, type an answer, Run. It also exposes
`window.__heistLab` (`runReference`, `runCode`, `buildCases`) so a browser test can
drive the real engine - workers, Pyodide, sql.js and the CSP included. The page
refuses to render outside development and imports the answer keys only on that
branch, so `npm run build` leaves them out of the client bundle entirely.

### 5. Push Dexter missions

**Control room → Dexter.** Push a mission, choose the round, the difficulty and
whether it targets every crew or selected crews. It appears on the crew
dashboards as a **“Dexter Spotted”** banner. Close it out from the crew page
and the crew banks the extra points and cash. A mistaken sign-off can be
**Revert**ed there too — that removes the claim, the payout and the mission's
completion count.

### 5. Run the rounds

**Control room → Rounds → Advance to round N.** On every round close:

- the bottom half of the standings (ranked on points, then targets cleared) is
  eliminated,
- the survivors move to the next round and get that round's board,
- the **top three crews are posted as wanted** (and can be re-synced manually
  with **Sync wanted (top 3)**).

When the final round is done, hit **Crown the champion**.

### 6. Wanted posters and the endgame

- A crew on the wanted list can **pay a bribe** (cash, price in Settings) to go
  dark. The next round's sync will post them again.
- Cash can **buy a clue** on any pending target — the clue is revealed
  instantly.
- Cash can **fund the endgame**, which opens the vault and deals that crew its
  final, endgame-only target.

---

## Pages

| Route | Who | What |
| --- | --- | --- |
| `/` | everyone | Event briefing and live stats |
| `/login` | crew leader | Team sign-in |
| `/dashboard` | crew | Board, stats, Dexter banners, wanted posters, leaderboard |
| `/tasks` | crew | Every target, grouped by round |
| `/endgame` | crew | Fund and open the final vault |
| `/leaderboard` | everyone | Public standings (points only) |
| `/admin/login` | operator | Control-room sign-in |
| `/admin` | operator | Overview, round control, desk activity |
| `/admin/approvals` | operator | Approve or dismiss mission/target requests |
| `/admin/teams` | operator | Register crews, search, post wanted posters |
| `/admin/teams/[teamId]` | operator | Crew record, verification desk, Dexter payouts |
| `/admin/tasks` | operator | Target pool CRUD |
| `/admin/dexter` | operator | Dexter mission CRUD |
| `/admin/rounds` | operator | Advance rounds, elimination history, wanted board |
| `/admin/settings` | operator | Slots, target counts, prices, seeding, published pool |

---

## Project structure

```text
app/
  page.tsx                    event briefing (public)
  login/                      team login
  leaderboard/                public standings
  (team)/                     crew area: dashboard, tasks, endgame
  admin/
    login/                    control-room login (outside the panel layout)
    (panel)/                  guarded control room
  not-found.tsx
components/                   UI, crew dashboard widgets, admin widgets
lib/
  db.ts                       Mongo connection (+ io() so the driver stays out of prerender)
  token.ts                    signed session cookie
  auth.ts                     password hashing (scrypt) + session helpers
  game.ts                     all game logic: crews, targets, rounds, money, wanted
  seed.ts                     starter target pool and Dexter missions
  session.ts                  requireTeam() / requireAdmin() guards
  actions/                    server actions (auth, team, admin)
proxy.ts                      route guards for /dashboard, /tasks, /endgame, /admin
```

### Data model (MongoDB)

| Collection | Contents |
| --- | --- |
| `teams` | Crew record, login email, passcode, leader photo, status (`registered` = not in the heist), points, cash, wanted flag, round, completed Dexter missions |
| `tasks` | Target pool — type (`physical` / `technical`), round, points, cash, hint and hint price, `shared` tier flag, code `snippet`, endgame flag |
| `teamTasks` | Allotments — one row per crew per target, with completion and payout state |
| `dexterMissions` | Dexter missions — reward, round, difficulty, target crews, completions |
| `approvals` | Crew requests waiting on the desk, with who approved or dismissed them |
| `eventState` | Current round, slot count, prices, target counts, live/closed flag, champion |
| `admins` | Control-room operators |

---

## The look (Night City)

The crew-facing screens - login, dashboard, mission log, job brief, ranks,
public pages - are skinned once, in two files:

- `app/(team)/night-city.css` restyles the class names `player.css` already
  uses. It does not fork them: same markup, hard slabs, condensed caps, one
  amber accent. Import it after `player.css` and nothing else changes.
- `app/auth-night.css` does the same for the two doors (`app/auth.css`), on top
  of a photograph instead of the drawn skyline.
- `app/globals.css` is only what shows through: asphalt on `html` (an opaque
  `body` background would paint over the fixed city layer), amber selection,
  the scrollbar, no white flash on overscroll.
- The control room is `.ad`, a separate sheet: `app/admin/admin.css` uses the
  same palette and ends with a short "Control room at night" block, so the
  operators are looking at the same city as the crews.
- `components/player/grounds.tsx` picks the still per route and cross-fades
  between two layers. The scrim lives on the shell, never on the photo, so a
  route change swaps the picture and body-text contrast stays put.

Everything else about the look is data, not CSS:

| Thing | Where |
| --- | --- |
| Event art (self-hosted, no CDN) | `public/art/*`, mapped by name in `lib/art.ts` |
| Still shown on a mission card | `missionFrame(title, index)` - keyword first, then rotation |
| Crew door / control room still | `ART.sunsetCity` / `ART.nightCity` in `components/auth/auth-shell.tsx` |
| Mission names and city spots | `PHYSICAL` in `lib/seed.ts` (title, description, `station`) |
| Display face | Anton, self-hosted via `@fontsource/anton` in `lib/fonts.ts` |
| Still behind each screen | `SCENES` in `components/player/grounds.tsx` |

Colour is state, not decoration: amber is a live objective, green is banked
money, siren red is police interest, magenta is the last job and nothing else.
Paper survives in exactly two places - the wanted poster and the crew's own row
on the board - and paper always prints in warm ink: the screen palette's cool
grey on cream is 2.2:1 and unreadable, so printed surfaces get `#5f5132`.

Contrast was checked mechanically (WCAG ratio per text node, per page) rather
than by eye, and the three places it failed after the palette swap were fixed in
the night layers: cool grey on paper, white on the bright alarm red, and white
on the old violet button.

## Before this repository is published

Two live secrets were committed early in this repo's history. Both were removed
from the working tree - nothing in the current files holds a credential, and the
CI workflow has a step that fails if one comes back - but they are still reachable
in history and must be treated as public:

| What | In commits | Do this |
| --- | --- | --- |
| Atlas credential for database user `hritabratadas8_db_user` | `0acf41a`, `e8f99ab`, `f3c8361` | Change that user's password in Atlas, then hand Vercel the new string |
| A 64-character `AUTH_SECRET` | `0acf41a`, `e21442e` | Generate a fresh one (`openssl rand -hex 32`). Every cookie signed with the old value stops working, which is the point |

After rotating, decide what the published history should look like:

```bash
# Publish the current tree as a single clean commit (the log goes away):
git checkout --orphan ship
git add -A && git commit -m "Cash, Chaos & Code"
git branch -D main && git branch -m main
git push -f origin main
```

`git filter-repo --replace-text` is the alternative if the commit log matters.
Either way: `backups/` (taken before the redesign) contains the old values and is
git-ignored - never upload that folder.

## Notes

- Sessions are signed with `jose` (`HS256`) and stored in an `httpOnly`
  cookie for 12 hours. Passwords are hashed with `scrypt` and a per-user salt.
- Route protection lives in `proxy.ts`; every server action re-checks the
  session itself before touching data.
- The app is built with **Cache Components** enabled. Data reads call
  `await io()` inside the Mongo layer so the driver never runs during
  prerendering.
- The code editor loads `@uiw/react-codemirror` with a plain dynamic import
  once the component is on screen. If that chunk can never load, the crew gets a
  plain typing box instead of a stuck spinner - nothing in this app may ever
  stop a crew from answering.
