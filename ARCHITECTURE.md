# Architecture
## Stack & reasons
- **Node + Express** – small, fast to build, one language for server and pages.
- **SQLite** – zero-setup, ACID, WAL mode handles concurrent writers; ideal for single-venue scale.
- **Multer (memory storage)** – lets us validate magic bytes *before* anything touches disk; size/count limits built in.
- **SSE** – one-way server→display push; simpler than WebSockets and auto-reconnects.
- **Vanilla HTML/JS** – no build step.

## Data model
```
visitors(id UUID PK, name, consent_at, created_at)
photos(id PK, visitor_id FK -> visitors.id, filename (random UUID.ext), created_at)
```
One visitor has many photos. Files live in `UPLOAD_DIR`; DB stores only filenames.

## Upload & display flow
```mermaid
sequenceDiagram
  participant V as Visitor phone
  participant S as Server
  participant D as Display (TV)
  D->>S: GET /api/events (SSE)
  V->>S: POST /api/upload (name, consent, photos, cookie)
  S->>S: validate consent, size, magic bytes
  S->>S: save files + DB (transaction), find previous photos by cookie
  S-->>V: 201 + Set-Cookie
  S-->>D: event {name, new photos, previous photos}
  D->>D: show new photos, then previous, N sec each
```
