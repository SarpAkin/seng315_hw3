# Project Overview — Pub-Sub Channels (Current State)

A real-time, social-media-style **Publish–Subscribe (Pub-Sub) Channel Application** (SENG315/451 Homework III) built as a TypeScript npm workspaces monorepo (`@pubsub/shared`, `@pubsub/server`, `@pubsub/client`) with SQLite persistence, user authentication, live follower notifications, a demo-ready Subscribers/Publishers directory, and single-container Docker deployment for Render Free.

---

## 1. Current Status

- **Active Branch & Remote:** Merged `feat/social-channel-app` into `main` and pushed to `origin/main` (`1cfd977`).
- **Deployment Ready:** Single-container multi-stage [Dockerfile](file:///c:/Users/melih/Desktop/HW3/Dockerfile) + [render.yaml](file:///c:/Users/melih/Desktop/HW3/render.yaml) (`runtime: docker`, `plan: free`, `/healthz`, auto-generated `TOKEN_SECRET`) + local [docker-compose.yml](file:///c:/Users/melih/Desktop/HW3/docker-compose.yml) with persistent `pubsub-data` volume.
- **Verification:**
  - `npm.cmd run typecheck` — Passed across `@pubsub/shared`, `@pubsub/server`, and `@pubsub/client`.
  - `npm.cmd test` — **4 test files / 26 tests passed** (`validation.test.ts`, `broker.test.ts`, `storage.test.ts`, `integration.test.ts`).
  - `npm.cmd run build` — Passed (`server/dist/server.js` + `client/dist/`).

---

## 2. What the Project Currently Does

### Accounts & Sessions
- **Register & Log In:** Users create an account (`@username` 1–24 chars, password ≥ 6 chars hashed with `crypto.scryptSync` + 16-byte random salt) and pick initial channels to follow (`#news`, `#sports`, `#weather`, `#tech`, `#alerts`).
- **HMAC Tokens & Session Restore:** Server signs 7-day HMAC-SHA256 tokens verified on REST (`Authorization: Bearer <token>`) and WebSocket (`?token=...`). The client persists tokens in `localStorage`, restores sessions via `GET /api/me`, and supports **Log out / Switch user**.

### Real-Time Channel Pub-Sub & Persistence
- **SQLite Storage (`./data/pubsub.db`, WAL mode):** Automatically migrates `users`, `subscriptions`, and `notifications` tables via `better-sqlite3`.
- **Follower Notifications & Channel Feed:**
  - Publishing a post (`New Post`) validates input, derives `author` from the authenticated user, saves the post in SQLite, fans it out live to channel followers (`replay: false`), and returns an `ack` with `delivered` count.
  - Followers receive both a **floating live notification toast** (top-right, urgent styling for `URGENT` posts) and the post in their **Channel Feed** (with per-channel and `Urgent only` filters).
  - Joining a channel replays up to the latest 20 posts in oldest-first order (`replay: true`, badged `earlier`). Unjoining immediately removes that channel's posts, active toasts, and filter tab from the UI and removes the subscription in SQLite.
- **Demo-Ready Bottom Broker Panel:** Polls `GET /stats` every 2 seconds to display online clients, per-channel live follower handles and stored post counts, plus side-by-side **Available Subscribers** and **Available Publishers** lists.
- **Single-Container Serving:** When `STATIC_DIR` is set (Docker / Render), the Node server serves `client/dist` (with SPA fallback and traversal protection) alongside `/api/*`, `/stats`, `/healthz`, and WebSockets on one origin; the client auto-detects `wss://` / `ws://` from `window.location` in production.
- **Debug Mode & Resilience:** 30s server ping/pong heartbeats, exponential-backoff client reconnect (`1s → 2s → 4s → 8s → 10s`), UUID feed deduplication (50-item cap), and `?debug` raw WebSocket frame box.

---

## 3. Architecture Diagram (Mermaid)

```mermaid
flowchart TB
    subgraph Browser["Browser Clients (Multiple Tabs / Users)"]
        direction TB
        AUTH_UI["AuthPanel\n(Login / Register + Channel Picker)"]
        TOPBAR["Topbar & ConnectionBadge\n(@username · Live Status · Switch User)"]
        PUB_UI["PublisherPanel\n(New Post Composer + ?debug Raw Sender)"]
        SUB_UI["SubscriberPanel & NotificationCard\n(Joined Channels + Filtered Feed)"]
        TOAST_UI["NotificationToasts\n(Live Follower Alerts)"]
        STAT_UI["BrokerStatus\n(Available Subscribers & Publishers)"]
        HOOK["useBroker Hook\n(State, Feed Dedup, Toasts)"]
        WS_CLI["BrokerClient\n(WS + ?token + Backoff Reconnect)"]
        HTTP_CLI["authClient & statsClient\n(REST Fetch Wrappers)"]

        AUTH_UI --> HTTP_CLI
        PUB_UI --> HOOK
        SUB_UI --> HOOK
        TOAST_UI --> HOOK
        TOPBAR --> HOOK
        HOOK --> WS_CLI
        STAT_UI --> HTTP_CLI
    end

    subgraph Shared["@pubsub/shared"]
        PROTO["protocol.ts\n(Topics, Limits, Messages,\nNotification, AuthResponse, BrokerStats)"]
    end

    subgraph Container["Single Docker Container (Node 20 · Render Free / Compose)"]
        subgraph Server["@pubsub/server"]
            HTTP_SRV["httpRoutes.ts\n(/healthz, /stats, /api/auth/*, /api/me,\nStatic client/dist + SPA Fallback)"]
            WS_SRV["server.ts\n(WebSocketServer + ?token Auth +\n30s Ping/Pong Heartbeat)"]
            AUTH_MOD["auth.ts\n(scryptSync + HMAC-SHA256 Tokens)"]
            VAL["validation.ts\n(4KB Cap, JSON & Field Sanitization)"]
            BROKER["broker.ts\n(Pub-Sub Router, Author Derivation,\nReplay & Live Stats)"]
            REG["topicRegistry.ts\n(In-Memory Live Subscriptions Map)"]
            UREPO["UserRepository\n(Users & Persisted Subscriptions)"]
            HREPO["SqliteHistoryRepository\n(Posts, Replay & Publisher Stats)"]
        end
        STATIC[("client/dist\n(Built Vite SPA)")]
        DB[("SQLite WAL\n/app/data/pubsub.db")]
    end

    HTTP_CLI -->|"HTTPS / HTTP REST\n(/api/auth/*, /api/me, /stats)"| HTTP_SRV
    WS_CLI <-->|"WSS / WS JSON\n(subscribe, unsubscribe, publish /\nwelcome, ack, notification, error)"| WS_SRV

    HTTP_SRV --> STATIC
    HTTP_SRV --> AUTH_MOD
    HTTP_SRV --> UREPO
    HTTP_SRV --> BROKER

    WS_SRV --> AUTH_MOD
    WS_SRV --> UREPO
    WS_SRV --> VAL
    WS_SRV --> BROKER

    BROKER --> REG
    BROKER --> UREPO
    BROKER --> HREPO

    UREPO --> DB
    HREPO --> DB

    PROTO -.-> Browser
    PROTO -.-> Server
```

---

## 4. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    USERS {
        TEXT id PK "UUID (crypto.randomUUID)"
        TEXT username UK "Unique handle (1-24 chars)"
        TEXT password_hash "salt:scrypt_hex"
        TEXT created_at "ISO-8601 timestamp"
    }

    SUBSCRIPTIONS {
        TEXT user_id PK, FK "References USERS.id (ON DELETE CASCADE)"
        TEXT topic PK "news | sports | weather | tech | alerts"
    }

    NOTIFICATIONS {
        TEXT id PK "UUID (crypto.randomUUID)"
        TEXT topic "Indexed channel name"
        TEXT author "Publisher handle (1-24 chars)"
        TEXT title "Headline (1-80 chars)"
        TEXT body "Post content (1-500 chars)"
        TEXT priority "normal | urgent"
        TEXT published_at "ISO-8601 timestamp"
    }

    USERS ||--o{ SUBSCRIPTIONS : "follows channels"
    USERS ||--o{ NOTIFICATIONS : "publishes (author = username)"
```

---

## 5. Current File Structure

```text
HW3/
├── Dockerfile                                    # Multi-stage node:20-slim single-container build
├── .dockerignore                                 # Excludes node_modules, dist, data, db, git, docs
├── docker-compose.yml                            # Local Docker Compose with persistent pubsub-data volume
├── render.yaml                                   # Render Free Blueprint (runtime: docker, /healthz, TOKEN_SECRET)
├── netlify.toml                                  # Optional standalone static client config
├── package.json                                  # Root npm workspaces & scripts
├── package-lock.json                             # Locked dependencies (including better-sqlite3)
├── tsconfig.base.json                            # Shared strict TypeScript config
├── README.md                                     # Local run & Render Docker deployment docs
├── .gitignore                                    # Ignores node_modules, dist, data/, *.db*, local docs
│
├── shared/src/
│   ├── index.ts                                  # Re-exports protocol.ts
│   └── protocol.ts                               # TOPICS, PRIORITIES, LIMITS, Notification, UserProfile, AuthResponse,
│                                                 # BrokerStats (+ActiveSubscriberInfo, PublisherInfo), Client/ServerMessage
│
├── server/
│   ├── package.json                              # tsx dev, esbuild bundle (--external:ws --external:better-sqlite3), vitest
│   ├── src/
│   │   ├── config.ts                             # PORT, DB_PATH, STATIC_DIR, HEARTBEAT_INTERVAL_MS, MAX_HISTORY, CORS, TOKEN_SECRET
│   │   ├── auth.ts                               # scryptSync password hashing & HMAC-SHA256 tokens
│   │   ├── server.ts                             # HTTP + WebSocketServer bootstrap, ?token auth, auto-subscribe, heartbeat
│   │   ├── httpRoutes.ts                         # REST (/healthz, /stats, /api/auth/*, /api/me) + static SPA serving
│   │   ├── validation.ts                         # WS frame validation (author, title, body, topic, priority, 4KB limit)
│   │   ├── broker.ts                             # Core Pub-Sub router, author derivation, activeSubscribers & publishers stats
│   │   ├── topicRegistry.ts                      # In-memory Map<Topic, Set<clientId>>
│   │   └── storage/
│   │       ├── database.ts                       # better-sqlite3 init (WAL + FK) & migrations
│   │       ├── historyRepository.ts              # HistoryRepository interface
│   │       ├── sqliteHistoryRepository.ts        # SQLite posts, replay & publisherStats()
│   │       ├── memoryHistoryStore.ts             # In-memory implementation for unit tests
│   │       └── userRepository.ts                 # User CRUD, credential verification & persisted subscriptions
│   └── test/
│       ├── validation.test.ts                    # 10 tests
│       ├── broker.test.ts                        # 8 tests
│       ├── storage.test.ts                       # 5 tests (:memory: SQLite)
│       └── integration.test.ts                   # 3 tests (WS routing, HTTP auth + /stats, static SPA serving)
│
└── client/
    ├── index.html                                # Inter font + SVG broadcast favicon
    └── src/
        ├── main.tsx                              # React 18 StrictMode entry
        ├── config.ts                             # Auto-detects wss/ws from window.location in prod; ws://localhost:8080 in dev
        ├── App.tsx                               # Sticky glass topbar, session restore, auth gate, workspace + toasts + status
        ├── styles.css                            # Modern social-channel design system (channel colors, responsive grid, toasts)
        ├── lib/
        │   ├── authClient.ts                     # registerUser, loginUser, fetchMe
        │   ├── statsClient.ts                    # fetchBrokerStats
        │   ├── brokerClient.ts                   # Framework-agnostic WS client with ?token & backoff reconnect
        │   └── uiHelpers.ts                      # Channel taglines & deterministic author avatar colors/initials
        ├── hooks/
        │   └── useBroker.ts                      # WS React hook (deduped feed, live toasts, immediate unjoin cleanup)
        └── components/
            ├── AuthPanel.tsx                     # Login / Register card + initial channel picker
            ├── ConnectionBadge.tsx               # Live WS status pill + cold-start notice
            ├── PublisherPanel.tsx                # Sticky "New Post" composer + ?debug raw WS box
            ├── SubscriberPanel.tsx               # Joined Channels + filtered Channel Feed
            ├── NotificationCard.tsx              # Post card with avatar, @author · #channel · timestamp, urgent/earlier pills
            ├── NotificationToasts.tsx            # Floating top-right live notification toast stack
            └── BrokerStatus.tsx                  # Bottom Live Broker Overview + Available Subscribers & Publishers lists
```

---

## 6. Commit History on `main`

1. `51e9864` — `feat(shared): add author, BrokerStats, and auth types to protocol`
2. `0072adc` — `feat(server): add SQLite storage layer, config, and auth helpers`
3. `9fabbdf` — `feat(server): add auth HTTP routes and wire SQLite persistence into broker`
4. `6f2b24d` — `feat(client): add auth flow, session restore, and social channel UI`
5. `07da029` — `test(server): update tests for author/auth and add SQLite storage tests`
6. `f68367a` — `feat(server,client): serve static client files and auto-detect production broker URL`
7. `7dcb629` — `chore(deploy): add single-container Dockerfile and switch render.yaml to Docker`
8. `35ab1e0` — `chore(deploy): add docker-compose.yml for local Docker Compose runs`
9. `f1c86ac` — `style(client): redesign frontend with modern social-channel UI and feed filters`
10. `219aafc` — `feat: add live notification toasts and bottom subscribers/publishers demo panel`
11. `1cfd977` — `fix(client): remove unjoined channel posts and filter tab immediately on unsubscribe`
