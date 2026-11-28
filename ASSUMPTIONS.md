# Assumptions
| Gap | Choice | Why |
|---|---|---|
| How is a returning visitor identified? | Random UUID in a 1‑year HttpOnly cookie, linked to the visitor record | No login friction at an event; unguessable. **Limitation:** new device/cleared cookies = new visitor. |
| Can someone impersonate a returning visitor by typing a name? | No – the name is a display label only | Otherwise anyone could pull up/see another person's photos. |
| Consent | Required checkbox (server-enforced) stating photos+name are shown publicly; consent timestamp stored | Photos of people are displayed publicly. |
| Withdrawing consent | Visitors can delete their own photos any time; admin can delete any photo | Privacy + moderation. |
| Retention | Photos auto-deleted after 30 days (`RETENTION_DAYS`) | Data minimisation. |
| Collected data | Name + photos only; no email/IP stored | Minimal personal data. |
| Allowed files | Real JPEG/PNG/WebP checked by magic bytes, not extension/MIME | Prevents disguised files (e.g. HTML/script). |
| Limits | 5 MB per file, 10 files per upload (configurable) | Protect memory/disk and keep slideshow quick. |
| Concurrent uploads | SQLite WAL + unique random filenames; max 20 in-flight uploads (503 + Retry-After beyond), 30 uploads/min/IP | No filename collisions, bounded memory, basic abuse control. |
| Slide duration | Default 8s, configurable (`SLIDE_SECONDS`) | "Specific duration" unspecified. |
| Playback order | New upload interrupts and plays first, then that visitor's earlier photos; when idle, loops 50 most recent photos | Matches "as soon as upload completes" + "previous photos". |
| Display security | Display page is open (no login) | It's a public screen; uploads are the controlled part. |
| Image content moderation | Not automated; admin takedown only | Out of scope; documented as a limitation. |
| Hosting | Single server instance (SSE clients held in memory) | Sufficient for one venue. |
