---
name: colyseus-server
description: "Server conventions for Đạp Thiên Lộ (Colyseus): the idle hub room + IdleService, the thin stage room, deterministic battle simulation, ledger/transactions, auth, input validation, rate limits, SQLite/Drizzle. Use when writing or editing code in apps/server or the protocol in packages/shared."
---

# Colyseus server

Current state (2026-12): the game is an idle auto-battler with asynchronous PvP ("Luận Đạo"). The open-world MMORPG rooms (`WorldRoom`, bí cảnh/dungeon channels, độ kiếp, party, duel, teleport) were removed in X1–X3 (archive branch `archive/mmorpg-2026-11-30`); do not reintroduce them. The Sandbox server (`SandboxSim`, `GameRoom`, practice room, `game/`) was removed in W3 (01/12); the only test room is the client-side lab (`?idle=mock&lab=…`, see `playtest`). Read `CLAUDE.md` ("Điều đã rút ra từ lần soát netcode") first: auth in `static onAuth`, no client `create`, `viewSerializer.ts`, rate limit, HTTP try/catch, `AUTH_DEV_BYPASS`.

## Layout (`apps/server/src/`)

| Path | Role |
| --- | --- |
| `rooms/idle.ts` (`IdleRoom`, `ROOM_IDLE`) | **Idle hub**: one room for the whole group; no state schema, only relays messages between the client and `IdleService` (server pushes `S.STATE`/`S.BATTLE`). Every message goes through `parseIdleMsg` + a per-client token bucket (`IDLE_BUCKET` 20 burst, 8/s); too many bad messages (`IDLE_MAX_BAD`) → disconnect; one character = one session (`CLOSE_REPLACED`). Enabled by `config.idle` (see `index.ts`) |
| `rooms/idleStage.ts` (`IdleStageRoom`, `ROOM_IDLE_STAGE`) | **Thin stage room** (W2a): plain Colyseus `Room`, no ticks/monsters/saves. `onJoin` loads the character read-only (`charStore.ts`), builds one `PlayerS` + `StateView`, sends `S.INIT`; every other client message is ignored. The client `Game` still builds the 3D stage from this contract |
| `rooms/joinAuth.ts` | `joinAuth(options)`: shared `static onAuth` logic (login check, first-time character creation, session) used by `IdleRoom` and `IdleStageRoom` |
| `idle/` | `IdleService` (`service.ts`: runs the OFFICIAL simulation and decides everything; knows nothing of Colyseus), `store.ts`/`sqliteStore.ts` (`IdleStore`), `pvp.ts`/`pvpdb.ts` (Luận Đạo), `sect.ts`, `gift.ts`, `towerdb.ts`, shop/tower logic |
| `idledb/` | persistence: `store.ts`, `offline.ts` (offline progress), `audit.ts`, `reset.ts` (`pnpm idle:reset --db <file>`, backs up first) |
| `db.ts`, `charStore.ts`, `auth.ts`, `ratelimit.ts`, `viewSerializer.ts`, `testflags.ts` (`testAccess` only), `config.ts` | infrastructure |
| `log.ts` | the only place that calls `console` (`log.info|warn|error`, `LOG_LEVEL`); ESLint bans `console` elsewhere except `src/tools/` and tests |

Shared logic lives in `packages/shared/src/idle` (`simulateBattle`, formulas, `cc`, `rng`, adapter, gear, economy, PvP, tower, sect, protocol `IDLE_C`/`IDLE_S`, `parseIdleMsg`). Never copy it into client/server.

## Idle rules

- **The server decides everything.** The client sends intent (`IdleClientMsg`: upgrade X, start battle, claim, challenge...). `IdleService` recomputes with the deterministic `simulateBattle` (same seed → same log), applies the result and returns the battle log; the client stage only replays that log. Never accept a battle outcome, damage, reward or timestamp from the client.
- **Every state change** follows: clone → apply → `store.commit` (checks `seq`, an idempotency key, writes a `ledger` row). If the commit fails the session is dropped. Items/currency never change outside a transaction. Verify with `pnpm ledger:check` (and `pnpm bots` runs first when load-testing).
- **Offline progress** is computed on the server from stored timestamps (`idledb/offline.ts`), capped; the client never reports elapsed time.
- **Validation**: add a message type to `packages/shared/src/idle/protocol.ts` with a validator in `parseIdleMsg`; unknown/oversized/NaN/negative input is rejected before any handler runs.
- **Dev GM** (`IDLE_DEV_GM=1`, auto-off when `NODE_ENV=production` or `GOOGLE_CLIENT_ID` is set; client `?gm=1`, console `window.__idleGm('level', 30)`, `('gold', 5000)`...): test/QA only; see `docs/handbook/commands.md`.
- `/health` includes `idle: { ...idleService.stats(), pump }` when idle is enabled.

## Authentication

- The client obtains a Google ID token and sends it in the join `options`. `static onAuth` verifies it with `google-auth-library` (`verifyIdToken`, correct `audience`) and checks the email is in `invites`; otherwise reject. Dev login by display name only exists under `AUTH_DEV_BYPASS` (never in production).
- Never trust a `userId` sent by the client.

## State and protocol

- Idle has no synced schema; the stage room's `WorldState` holds only the joining player (`@view()` fields, per-client `StateView` via `viewSerializer.ts`; do not replace the room serializer with a subclass).
- Client messages are typed in `packages/shared/src/idle/protocol.ts`; every message has a validator that runs before handling.
- Per-client rate limit; excess is dropped and counted, repeated excess disconnects.

## Persistence

- SQLite via Drizzle ORM; schema in `apps/server/src/db.ts` (hand-written DDL + Drizzle tables; changing the schema means editing both; adding a column means `ADDED_COLUMNS` and `DATA_VERSION`; no drizzle-kit migrate). Idle tables live under `idledb/`.
- Item/currency changes: one transaction, a unique `idempotency_key`, a `ledger` row (who, what, how much, why, when). Never update a balance without a ledger row.
- Back up before any real DB reset or migration: `pnpm db:backup`, `pnpm idle:reset --db <file>`. `openDb` backs up (VACUUM INTO into `<db dir>/backup/`) before the destructive migrations (`idledb/kiemtuOnly.ts`, `oneOutfit.ts`, `dropMmorpg.ts`, `DATA_VERSION` 12). `items`, `materials`, `blueprints` are LIVE idle tables (idle bag, ores/tickets, blueprint shards) — never drop them.

## Tests and checks

- Pure logic (formulas, validators, the simulation) with vitest in `packages/shared` and `packages/content`; `apps/server/src/idle/*.test.ts` and `idledb/idledb.test.ts` cover the service/store (`pnpm --filter @dtl/server test`).
- Idle balance/progression sims: `pnpm idle:gen|balance|progress|report|pvp` (see `game-content`).
- After touching `rooms/`, `auth.ts`, `index.ts`, `ratelimit.ts`, `idledb/` or the protocol: `pnpm --filter @dtl/bot-client security` (fresh DB via `DB_FILE`, no `RATE_LIMIT_EXEMPT`; suites: http, stage, idle, pvp, rate limit; re-runs need a fresh DB and about a minute between runs).
- Load: `pnpm bots --count 100 --duration 120` must show 0 `refId` lines, then `pnpm ledger:check`; `pnpm perf:server` for idle pump p95, CPU/RSS and response latency (100 bots on one IP need `RATE_LIMIT_EXEMPT=loopback`). Use a private port pair (`PORT=2xxx CLIENT_PORT=5xxx`, see `playtest`).
- After editing, call the `netcode-reviewer` subagent.
