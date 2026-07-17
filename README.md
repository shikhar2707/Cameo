# Cameo

Cameo is a 3–6 player online card game. Everyone holds hidden cards, peeks at two of
them at setup, then trades, matches, and discards to **minimize the total value of their
hand**. When you think you are lowest, you call **"Cameo"** to end the round.

Built as an npm-workspaces monorepo:

- `shared/` — a pure, deterministic, UI-free game engine + types (the source of truth for
  all rules) with an exhaustive Vitest suite.
- `server/` — Express + Socket.io, fully **server-authoritative**. Clients send actions;
  the server validates every one against the engine and broadcasts **redacted** views.
- `client/` — React + TypeScript + Vite + Tailwind. A felt-green card table with peek,
  reactions, powers, Cameo, and showdown.

---

## Quick start

Requires **Node.js 18+** (developed on Node 24).

```bash
npm install      # installs all three workspaces
npm run dev      # starts server (http://localhost:3001) + client (http://localhost:5173)
```

Open http://localhost:5173 in **3+ browser tabs** (use separate tabs/incognito so each
gets its own guest session), log in with a username, create a room in one tab, and join
with the room code (or the shareable `/room/CODE` link) in the others. The host starts the
game when 3–6 players are present.

### Other scripts

```bash
npm test                 # run the engine test suite (all rules)
npm run build            # build the client (and typecheck the server)
npm start                # run the server only (serves client/dist if it was built)
```

### Environment variables

| Variable          | Where   | Default                 | Purpose                                  |
| ----------------- | ------- | ----------------------- | ---------------------------------------- |
| `PORT`            | server  | `3001`                  | HTTP/Socket.io port                      |
| `CLIENT_URL`      | server  | `http://localhost:5173` | Allowed CORS origin for the client       |
| `VITE_SERVER_URL` | client  | `http://localhost:3001` | Server URL the client connects to        |

---

## How to play (rules summary)

- **Deck:** 54 cards (standard 52 + 2 Jokers). Cards match by **rank** only.
- **Values:** A=1, 2–9 = face value, **10 = 0**, J=11, Q=12, K=13, **Joker = 0.5**.
- **Setup:** each player is dealt 5 face-down cards and privately **peeks at 2** of them.
  One card is flipped to start the discard pile.
- **Your turn:**
  1. **Pick** — take the top of the **discard** pile, or **draw** from the draw pile.
     (Taking from discard opens **no** reaction window.)
  2. **Resolve** one of:
     - **Replace** a hand card with the pick (replaced card goes face-up → reaction window).
     - **Reject** the pick straight to discard (→ reaction window).
     - **Match** — discard **all** hand cards of the pick's rank **plus the pick** (no
       refill, hand shrinks → reaction window). A wrong match **misfires**: you keep your
       hand and the pick is added to it (hand can grow past 5, no cap; no reaction).
     - **Power** (only for **J/Q/K drawn from the draw pile**): discard the face card
       first (→ reaction window), then **J** peek one of your own cards, **Q** peek an
       opponent's card, **K** blind-swap one of your cards with an opponent's. No
       replace/match after a power.
  3. **Cameo** — optionally call Cameo at the end of your turn. If your hand hits **0**,
     Cameo is called automatically.
- **Reaction (5s):** whenever a card of rank R is **placed face-up**, every other player
  holding rank R has 5 seconds to throw one matching card. **First valid reaction wins.**
  The active player can't react, and picking a card up never triggers a reaction.
- **Cameo end:** the first Cameo locks the round. Play continues until the player
  **immediately before the caller** finishes, then everyone reveals for the **showdown**.
- **Scoring:** lowest total wins; ties **share** the win (including 0 vs 0). Optional host
  setting: if the Cameo caller isn't the lowest, add **+5** to their total that round.

Full authoritative rules live in the engine: [shared/src/engine.ts](shared/src/engine.ts).

---

## Architecture

```
shared/src
  rng.ts            seedable mulberry32 RNG + shuffle
  cards.ts          deck, card values, hand totals
  types.ts          Card, GameState, Action, PlayerView, ...
  engine.ts         createGame, applyAction, getLegalActions, getPlayerView,
                    computeHandTotal, computeShowdown, forfeitPlayer, shouldEndRound
  protocol.ts       lobby / socket payload types
  engine.test.ts    exhaustive rule tests (Vitest)

server/src
  db.ts             node:sqlite (built-in) tables: sessions, rooms
  auth.ts           guest username -> session token
  rooms.ts          in-memory room store + lobby view
  gameManager.ts    validates actions, runs the engine, reaction timers,
                    redacted broadcasts, private reveals, disconnect handling
  index.ts          Express REST (/api/login, /api/rooms/:code) + Socket.io

client/src
  api.ts            login + session persistence (localStorage)
  socket.ts         Socket.io client (token auth)
  hooks/useGame.tsx React context: connection, lobby, view, reveal, actions
  components/        Card, Hand seats, ReactionOverlay, PowerModal, RevealModal, Toast
  screens/          Login, Home, Lobby, RoomPage, Game (+ Peek), Showdown
```

Data flow: the **client only ever sends actions**. The server injects the trusted player
id, checks the action with `getLegalActions`, applies it with `applyAction`, then sends
each player their own `getPlayerView` — so **private hands and private peeks never leak**.
Reaction windows are 5s timers owned by the server, which then applies `CLOSE_REACTION`.

---

## Assumptions & MVP notes

- **Guest-only auth** (no passwords/OAuth). Sessions are tokens stored in SQLite and
  `localStorage`. Open separate tabs/browsers to simulate multiple players.
- **Persistence:** guest sessions and room records use Node's built-in `node:sqlite`
  (file `server/data/cameo.db`, created automatically — no native build tooling needed).
  Live game state and room membership are kept **in memory**; a server restart ends
  in-progress games.
- **Disconnect = forfeit.** A disconnected player is marked forfeited and excluded from
  scoring; their turn is skipped and any in-hand pick is returned to the discard pile to
  preserve the 54-card invariant. If fewer than 3 active players remain, the round ends in
  a showdown. There is **no reconnect** for the MVP.
- **Memory mechanic:** your own cards are **always shown face-down during play** — even
  the two you peek at setup only flash briefly (a few seconds) and then hide again.
  Remembering each card and its position is entirely up to you. Transient reveals (the
  setup peek, the J-power peek) are shown only for a moment; hands are fully revealed only
  at the showdown.
- **Reactions do not cascade** (a reaction discard does not open a new reaction window),
  and a player may react by throwing "any" matching card — the server picks the slot.
- After a power, the turn still offers the end-of-turn Cameo option before advancing (no
  further replace/match), consistent with "Cameo at the end of every turn".
- No turn timer, AI bots, chat, or matchmaking (out of scope for the MVP).

---

## Music

A menu theme loops on Login/Home/Lobby, and a quiet background track loops once a
round starts (fading out/in between the two, plus a mute button in the bottom-right
corner). See [client/src/hooks/useMusic.tsx](client/src/hooks/useMusic.tsx).

Audio files are **not included in the repo** — only add files you have the rights to
use, especially since this repo may be public. Drop your own MP3s here:

```
client/public/audio/
  menu.mp3          <- main menu theme
  game/
    track-1.mp3      <- in-game background track (looped at low volume)
```

To add more in-game tracks (picked randomly at the start of each round), drop e.g.
`track-2.mp3` in `client/public/audio/game/` and add `/audio/game/track-2.mp3` to the
`GAME_TRACKS` array in `useMusic.tsx`. Missing files fail silently — the app just stays
quiet instead of erroring, so it runs fine without any audio files present.

---

## Testing

```bash
npm test
```

The suite in [shared/src/engine.test.ts](shared/src/engine.test.ts) covers all 17
required rule cases (card values, 54-card deck, match-from-draw and match-from-discard,
misfire growth, powers, the 5s first-wins reaction, no-reaction-on-take, Cameo timing and
round-end order, one-Cameo-per-round, auto-Cameo at 0, the optional +5 penalty, shared
wins on ties, and the 54-card conservation invariant) plus a view-redaction check.
```
