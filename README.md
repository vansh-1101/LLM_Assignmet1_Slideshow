# Visitor Photo Slideshow
Visitors enter their name, consent, and upload photos on their phone. The photo appears **immediately** on a TV/computer display page for a set duration (default 8s). Returning visitors' earlier photos play right after the new one.

**Stack:** Node.js 22.13+ (no native modules to compile), Express, Multer, SQLite (Node built-in `node:sqlite`), Server-Sent Events, vanilla HTML/JS.

## Run
```bash
npm install
cp .env.example .env     # edit if needed
npm start
```
- Visitors: http://localhost:3000/  (use your LAN IP so phones can reach it)
- TV/display: http://localhost:3000/display.html (open full-screen, F11)

## Test
`npm test` (9 automated tests: validation, consent, size, returning visitor, 10 concurrent uploads, deletion, admin).

Deployed link: _add yours here (e.g. Render/Railway; persist `UPLOAD_DIR` and `DB_PATH` on a disk)_.

## Moderation
`DELETE /api/admin/photos/:id` with header `x-admin-token: <ADMIN_TOKEN>` removes any photo and removes it from live screens.
