# System Diagrams — Pub-Sub Channels

Standalone Mermaid diagrams for the system architecture and SQLite database schema. Raw `.mmd` sources are also available in [architecture-diagram.mmd](./architecture-diagram.mmd) and [er-diagram.mmd](./er-diagram.mmd).

---

## 1. System Architecture Diagram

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

## 2. Database Entity-Relationship (ER) Diagram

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
