const express = require('express'), multer = require('multer'), { openDb } = require('./db');
const fs = require('fs'), path = require('path'), crypto = require('crypto');

// Detect real image type from magic bytes (never trust extension / client MIME type)
function sniff(b) {
  if (b.length > 12 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'png';
  if (b.length > 12 && b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}
const cookie = (req, k) => (req.headers.cookie || '').split(';').map(s => s.trim().split('=')).find(p => p[0] === k)?.[1];

function createApp(o = {}) {
  const env = process.env;
  const cfg = {
    uploadDir: o.uploadDir || env.UPLOAD_DIR || './uploads',
    dbPath: o.dbPath || env.DB_PATH || './data.db',
    maxMb: +(o.maxMb || env.MAX_FILE_MB || 5),
    maxFiles: +(o.maxFiles || env.MAX_FILES_PER_UPLOAD || 10),
    slide: +(o.slideSeconds || env.SLIDE_SECONDS || 8),
    admin: o.adminToken || env.ADMIN_TOKEN || '',
    retentionDays: +(o.retentionDays || env.RETENTION_DAYS || 30),
    maxInFlight: +(o.maxInFlight || env.MAX_CONCURRENT_UPLOADS || 20),
    ratePerMin: +(o.ratePerMin || env.RATE_PER_MIN || 30),
  };
  fs.mkdirSync(cfg.uploadDir, { recursive: true });
  const db = openDb(cfg.dbPath);
  db.pragma('journal_mode = WAL'); db.pragma('busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS visitors(id TEXT PRIMARY KEY, name TEXT NOT NULL, consent_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY AUTOINCREMENT, visitor_id TEXT NOT NULL REFERENCES visitors(id), filename TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_photos_visitor ON photos(visitor_id);`);

  const app = express();
  app.disable('x-powered-by');
  const clients = new Set();
  const hits = new Map();
  let inFlight = 0;
  const url = f => '/uploads/' + f;
  const removePhoto = row => { try { fs.unlinkSync(path.join(cfg.uploadDir, row.filename)); } catch {} db.prepare('DELETE FROM photos WHERE id=?').run(row.id); };

  function purge() {
    const old = db.prepare('SELECT * FROM photos WHERE created_at < ?').all(Date.now() - cfg.retentionDays * 864e5);
    old.forEach(removePhoto); return old.length;
  }
  purge();
  const timer = setInterval(purge, 36e5); timer.unref();

  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
  app.use('/uploads', express.static(cfg.uploadDir, { maxAge: '1h' }));
  app.use(express.static(path.join(__dirname, 'public')));

  const rate = (req, res, next) => {
    const now = Date.now(), arr = (hits.get(req.ip) || []).filter(t => now - t < 6e4);
    if (arr.length >= cfg.ratePerMin) return res.status(429).json({ error: 'Too many uploads, slow down.' });
    arr.push(now); hits.set(req.ip, arr); next();
  };
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: cfg.maxMb * 1048576, files: cfg.maxFiles } }).array('photos', cfg.maxFiles);

  app.get('/api/config', (_, res) => res.json({ slideSeconds: cfg.slide, maxMb: cfg.maxMb, maxFiles: cfg.maxFiles }));

  app.post('/api/upload', rate, (req, res) => {
    // Back-pressure: bound memory used by concurrent uploads
    if (inFlight >= cfg.maxInFlight) return res.status(503).set('Retry-After', '2').json({ error: 'Server busy, retry shortly.' });
    inFlight++;
    let done = false; const finish = () => { if (!done) { done = true; inFlight--; } };
    res.on('close', finish);
    upload(req, res, err => {
      if (err) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `File too large (max ${cfg.maxMb} MB)` : err.message });
      const name = String(req.body.name || '').trim().slice(0, 60);
      if (!name) return res.status(400).json({ error: 'Name is required' });
      if (req.body.consent !== 'true') return res.status(400).json({ error: 'You must consent to your photos being displayed publicly' });
      if (!req.files?.length) return res.status(400).json({ error: 'At least one photo is required' });
      const types = req.files.map(f => sniff(f.buffer));
      if (types.includes(null)) return res.status(415).json({ error: 'Only real JPEG, PNG or WebP images are allowed' });

      let vid = cookie(req, 'vid');
      const existing = vid && db.prepare('SELECT id FROM visitors WHERE id=?').get(vid);
      const returning = !!existing;
      if (!existing) vid = crypto.randomUUID();
      const previous = db.prepare('SELECT filename FROM photos WHERE visitor_id=? ORDER BY id').all(vid).map(r => url(r.filename));
      const written = req.files.map((f, i) => { const fn = crypto.randomUUID() + '.' + types[i]; fs.writeFileSync(path.join(cfg.uploadDir, fn), f.buffer); return fn; });
      const now = Date.now();
      db.transaction(() => {
        if (existing) db.prepare('UPDATE visitors SET name=? WHERE id=?').run(name, vid);
        else db.prepare('INSERT INTO visitors VALUES(?,?,?,?)').run(vid, name, now, now);
        written.forEach(fn => db.prepare('INSERT INTO photos(visitor_id,filename,created_at) VALUES(?,?,?)').run(vid, fn, now));
      })();
      const payload = { name, returning, photos: written.map(url), previous };
      clients.forEach(c => c.write(`data: ${JSON.stringify(payload)}\n\n`));
      res.set('Set-Cookie', `vid=${vid}; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`).status(201).json(payload);
    });
  });

  app.get('/api/me', (req, res) => {
    const v = db.prepare('SELECT * FROM visitors WHERE id=?').get(cookie(req, 'vid') || '');
    if (!v) return res.json({ returning: false, photos: [] });
    res.json({ returning: true, name: v.name, photos: db.prepare('SELECT id, filename FROM photos WHERE visitor_id=?').all(v.id).map(p => ({ id: p.id, url: url(p.filename) })) });
  });
  app.delete('/api/photos/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM photos WHERE id=? AND visitor_id=?').get(req.params.id, cookie(req, 'vid') || '');
    if (!row) return res.status(404).json({ error: 'Not found' });
    removePhoto(row); res.json({ ok: true });
  });
  app.delete('/api/admin/photos/:id', (req, res) => {
    if (!cfg.admin || req.headers['x-admin-token'] !== cfg.admin) return res.status(401).json({ error: 'Unauthorized' });
    const row = db.prepare('SELECT * FROM photos WHERE id=?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Not found' });
    removePhoto(row); clients.forEach(c => c.write(`data: ${JSON.stringify({ removed: url(row.filename) })}\n\n`)); res.json({ ok: true });
  });
  app.get('/api/photos/recent', (_, res) => res.json(db.prepare('SELECT filename FROM photos ORDER BY id DESC LIMIT 50').all().map(r => url(r.filename))));
  app.get('/api/events', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }).flushHeaders();
    res.write(': connected\n\n'); clients.add(res);
    const ka = setInterval(() => res.write(': ka\n\n'), 25000);
    req.on('close', () => { clients.delete(res); clearInterval(ka); });
  });
  app.close = () => { clearInterval(timer); clients.forEach(c => c.end()); db.close(); };
  app.purge = purge;
  return app;
}
module.exports = { createApp, sniff };
