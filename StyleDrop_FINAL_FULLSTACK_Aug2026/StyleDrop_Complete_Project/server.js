const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Pool } = require('pg');
const { OAuth2Client } = require('google-auth-library');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE_NAME = 'styledrop_session';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false }) : null;
let memoryDb = null;

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

const defaultCategories = [
  { id: 'outerwear', label: 'Outerwear' }, { id: 'dresses', label: 'Dresses' },
  { id: 'footwear', label: 'Footwear' }, { id: 'tops', label: 'Tops & Shirts' },
  { id: 'bottoms', label: 'Bottoms & Pants' }, { id: 'accessories', label: 'Accessories' }
];
const defaultItems = [
  { id: 1, name: 'Oversized Denim Jacket', category: 'outerwear', price: 120, deliveryTime: '60 min', image: 'https://images.unsplash.com/photo-1544441893-675973e31985?w=600', stock: 20 },
  { id: 2, name: 'Silk Wrap Midi Dress', category: 'dresses', price: 165, deliveryTime: '45 min', image: 'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?w=600', stock: 20 },
  { id: 3, name: 'Retro High-Top Sneakers', category: 'footwear', price: 110, deliveryTime: '90 min', image: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600', stock: 20 },
  { id: 4, name: 'Minimalist Leather Tote', category: 'accessories', price: 195, deliveryTime: '30 min', image: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=600', stock: 20 },
  { id: 5, name: 'Graphic Streetwear Tee', category: 'tops', price: 55, deliveryTime: '25 min', image: 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=600', stock: 20 },
  { id: 6, name: 'Tailored Cargo Trousers', category: 'bottoms', price: 135, deliveryTime: '40 min', image: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?w=600', stock: 20 }
];
const defaultOrder = {
  id: 749201, userId: 2, customerName: 'John Doe', phone: '+1 (555) 234-5678', email: 'john@example.com',
  location: 'New York, USA', address: '742 Evergreen Terrace, Apt 4B', paymentMethod: 'Credit Card', total: 285,
  status: 'Processing', paymentStatus: 'Pending', createdAt: new Date().toISOString(),
  items: [
    { id: 1, name: 'Oversized Denim Jacket', price: 120, qty: 1, image: defaultItems[0].image },
    { id: 2, name: 'Silk Wrap Midi Dress', price: 165, qty: 1, image: defaultItems[1].image }
  ], statusHistory: [{ status: 'Processing', at: new Date().toISOString() }]
};

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, derived) => err ? reject(err) : resolve(`${salt}:${derived.toString('hex')}`)));
}
function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return Promise.resolve(false);
  const [salt, key] = stored.split(':');
  return new Promise((resolve, reject) => crypto.scrypt(password, salt, 64, (err, derived) => {
    if (err) return reject(err);
    const a = Buffer.from(key, 'hex'), b = Buffer.from(derived.toString('hex'), 'hex');
    resolve(a.length === b.length && crypto.timingSafeEqual(a, b));
  }));
}
function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');
}
function makeSession(user) {
  const payload = Buffer.from(JSON.stringify({ id: user.id, role: user.role, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
function readSession(req) {
  const raw = req.headers.cookie?.split(';').map(x => x.trim()).find(x => x.startsWith(`${COOKIE_NAME}=`))?.split('=').slice(1).join('=');
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(sign(payload)))) return null;
  try { const p = JSON.parse(Buffer.from(payload, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}
function setSession(res, user) {
  const token = makeSession(user);
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
}
function clearSession(res) { res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`); }
function safeUser(u) { if (!u) return null; const { passwordHash, ...safe } = u; return safe; }
function emptyDb() { return { users: [], items: defaultItems, categories: defaultCategories, orders: [], verification: {}, reset: {} }; }
function loadDb() {
  if (memoryDb) return memoryDb;
  try { memoryDb = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); return memoryDb; }
  catch { memoryDb = emptyDb(); return memoryDb; }
}
async function saveDb(db) {
  memoryDb = db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); } catch {}
  if (pool) {
    try { await pool.query('INSERT INTO styledrop_state (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data', [JSON.stringify(db)]); }
    catch (e) { console.error('Database save failed:', e.message); }
  }
}
async function initDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (pool) {
    await pool.query('CREATE TABLE IF NOT EXISTS styledrop_state (id integer PRIMARY KEY, data jsonb NOT NULL)');
    const r = await pool.query('SELECT data FROM styledrop_state WHERE id = 1');
    memoryDb = r.rows[0]?.data || emptyDb();
  }
  let db = loadDb();
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.items) || !db.items.length) db.items = defaultItems;
  if (!Array.isArray(db.categories) || !db.categories.length) db.categories = defaultCategories;
  if (!Array.isArray(db.orders)) db.orders = [];
  db.verification ||= {}; db.reset ||= {};
  if (!db.users.some(u => u.role === 'admin')) {
    const adminPassword = process.env.ADMIN_PASSWORD || 'zack45opoku';
    db.users.push({ id: 1, firstName: 'Kelvyn', lastName: 'Admin', username: process.env.ADMIN_USERNAME || 'kelvyn', email: process.env.ADMIN_EMAIL || 'admin@styledrop.local', phone: '', role: 'admin', status: 'approved', passwordHash: await hashPassword(adminPassword), emailVerified: true, createdAt: new Date().toISOString() });
  }
  if (!db.users.some(u => u.email === 'user1@styledrop.local')) {
    db.users.push({ id: 2, firstName: 'John', lastName: 'Doe', username: 'user1', email: 'user1@styledrop.local', phone: '+1 (555) 234-5678', role: 'user', status: 'approved', passwordHash: await hashPassword('password'), emailVerified: true, location: 'New York, USA', address: '742 Evergreen Terrace, Apt 4B', createdAt: new Date().toISOString() });
  }
  if (!db.orders.length) db.orders.push(defaultOrder);
  await saveDb(db);
}
function auth(req, res, next) {
  const s = readSession(req); if (!s) return res.status(401).json({ error: 'Authentication required' });
  const db = loadDb(); const user = db.users.find(u => u.id === s.id);
  if (!user || user.status === 'banned' || user.status === 'suspended') return res.status(401).json({ error: 'Account is not allowed to sign in' });
  req.user = user; next();
}
function admin(req, res, next) { auth(req, res, () => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Administrator access required' })); }
function code() { return String(crypto.randomInt(100000, 1000000)); }
async function sendEmail(to, subject, html) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return false;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html }) });
  if (!r.ok) throw new Error(`Email provider returned ${r.status}`);
  return true;
}

app.get('/api/health', (_req, res) => res.json({ ok: true, app: 'StyleDrop', node: process.version, productionAuth: true, databaseConfigured: !!pool, emailConfigured: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM), googleConfigured: !!GOOGLE_CLIENT_ID }));
app.get('/api/config', (_req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID || null }));
app.get('/api/auth/me', (req, res) => { const s = readSession(req); if (!s) return res.status(401).json({ error: 'Not signed in' }); const u = loadDb().users.find(x => x.id === s.id); return u ? res.json({ user: safeUser(u) }) : res.status(401).json({ error: 'Session invalid' }); });

app.post('/api/auth/login', async (req, res) => {
  const { identifier, password } = req.body || {}; const db = loadDb();
  const u = db.users.find(x => x.username === identifier || x.email?.toLowerCase() === String(identifier || '').toLowerCase());
  if (!u || !(await verifyPassword(String(password || ''), u.passwordHash))) return res.status(401).json({ error: 'Invalid credentials' });
  if (u.status === 'pending') return res.status(403).json({ error: 'Pending admin approval' });
  if (u.status === 'rejected') return res.status(403).json({ error: 'Access request rejected' });
  if (u.status === 'suspended' || u.status === 'banned') return res.status(403).json({ error: `Account is ${u.status}` });
  if (!u.emailVerified && u.role !== 'admin') return res.status(403).json({ error: 'Email not verified', code: 'EMAIL_NOT_VERIFIED' });
  setSession(res, u); res.json({ user: safeUser(u) });
});

app.post('/api/auth/register', async (req, res) => {
  const { firstName, lastName, email, phone, dob, location, address, password } = req.body || {};
  if (![firstName,lastName,email,phone,dob,location,address,password].every(Boolean)) return res.status(400).json({ error: 'All registration fields are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Valid email required' });
  if (String(password).length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const db = loadDb(); if (db.users.some(x => x.email?.toLowerCase() === email.toLowerCase())) return res.status(409).json({ error: 'An account with this email already exists' });
  const u = { id: Date.now(), firstName, lastName, username: email, email: email.toLowerCase(), phone, dob, location, address, role: 'user', status: 'pending', passwordHash: await hashPassword(password), emailVerified: false, createdAt: new Date().toISOString() };
  db.users.push(u); const c = code(); db.verification[u.id] = { code: c, expires: Date.now() + 15 * 60 * 1000 }; saveDb(db);
  let sent = false; try { sent = await sendEmail(u.email, 'StyleDrop email verification', `<p>Your StyleDrop verification code is <strong>${c}</strong>. It expires in 15 minutes.</p>`); } catch (e) { console.error(e.message); }
  res.status(201).json({ message: sent ? 'Account created. Check your email for the verification code.' : 'Account created. Email provider is not configured; use the development verification code shown below.', verificationRequired: true, ...(sent ? {} : { developmentCode: c }) });
});

app.post('/api/auth/verify-email', (req, res) => {
  const { email, code: input } = req.body || {}; const db = loadDb(); const u = db.users.find(x => x.email === String(email || '').toLowerCase()); const v = u && db.verification[u.id];
  if (!u || !v || v.expires < Date.now() || v.code !== String(input || '')) return res.status(400).json({ error: 'Invalid or expired verification code' });
  u.emailVerified = true; u.status = 'approved'; delete db.verification[u.id]; saveDb(db); setSession(res, u); res.json({ user: safeUser(u) });
});

app.post('/api/auth/resend-verification', async (req, res) => {
  const email = String(req.body?.email || '').toLowerCase(); const db = loadDb(); const u = db.users.find(x => x.email === email); if (!u) return res.status(404).json({ error: 'Account not found' });
  const c = code(); db.verification[u.id] = { code: c, expires: Date.now() + 15 * 60 * 1000 }; saveDb(db); let sent = false; try { sent = await sendEmail(email, 'StyleDrop verification code', `<p>Your new verification code is <strong>${c}</strong>.</p>`); } catch {}
  res.json({ message: sent ? 'Verification code sent.' : 'Email provider is not configured.', ...(sent ? {} : { developmentCode: c }) });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').toLowerCase(); const db = loadDb(); const u = db.users.find(x => x.email === email); if (!u) return res.status(404).json({ error: 'Account not found' });
  const c = code(); db.reset[u.id] = { code: c, expires: Date.now() + 15 * 60 * 1000 }; saveDb(db); let sent = false; try { sent = await sendEmail(email, 'StyleDrop password reset code', `<p>Your StyleDrop password reset code is <strong>${c}</strong>.</p>`); } catch {}
  res.json({ message: sent ? 'Reset code sent.' : 'Email provider is not configured.', ...(sent ? {} : { developmentCode: c }) });
});
app.post('/api/auth/reset-password', async (req, res) => {
  const { email, code: input, password } = req.body || {}; const db = loadDb(); const u = db.users.find(x => x.email === String(email || '').toLowerCase()); const r = u && db.reset[u.id];
  if (!u || !r || r.expires < Date.now() || r.code !== String(input || '')) return res.status(400).json({ error: 'Invalid or expired reset code' });
  if (String(password || '').length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  u.passwordHash = await hashPassword(password); delete db.reset[u.id]; saveDb(db); res.json({ message: 'Password changed successfully' });
});

app.post('/api/auth/google', async (req, res) => {
  if (!GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google OAuth is not configured on this server' });
  const credential = req.body?.credential; if (!credential) return res.status(400).json({ error: 'Google credential is required' });
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    if (!p || !p.sub || !p.email || p.email_verified !== true || !['accounts.google.com', 'https://accounts.google.com'].includes(p.iss)) return res.status(401).json({ error: 'Invalid Google credential' });
    const db = loadDb(); let u = db.users.find(x => x.googleSub === p.sub || x.email?.toLowerCase() === p.email.toLowerCase());
    if (!u) { u = { id: Date.now(), firstName: p.given_name || p.name?.split(' ')[0] || 'Google', lastName: p.family_name || '', username: p.email, email: p.email.toLowerCase(), phone: '', role: 'user', status: 'approved', emailVerified: true, authProvider: 'Google', googleSub: p.sub, picture: p.picture || '', createdAt: new Date().toISOString() }; db.users.push(u); }
    else { u.googleSub = p.sub; u.emailVerified = true; u.status = u.status === 'pending' ? 'approved' : u.status; }
    saveDb(db); setSession(res, u); res.json({ user: safeUser(u) });
  } catch { res.status(502).json({ error: 'Google authentication service unavailable' }); }
});
app.post('/api/auth/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

app.get('/api/products', (_req, res) => res.json({ items: loadDb().items, categories: loadDb().categories }));
app.get('/api/orders', auth, (req, res) => { const db = loadDb(); res.json({ orders: req.user.role === 'admin' ? db.orders : db.orders.filter(o => o.userId === req.user.id) }); });
app.post('/api/orders', auth, (req, res) => {
  if (req.user.role === 'admin') return res.status(403).json({ error: 'Administrators cannot place customer orders' });
  const { customerName, phone, email, address, paymentMethod, items, total } = req.body || {};
  if (!customerName || !phone || !email || !address || !Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Complete customer and order details are required' });
  const db = loadDb();
  for (const line of items) { const p = db.items.find(x => x.id === line.id); if (!p) return res.status(400).json({ error: `Product ${line.id} not found` }); if ((p.stock ?? 0) < Number(line.qty || 0)) return res.status(400).json({ error: `${p.name} is out of stock` }); }
  const id = crypto.randomInt(100000, 1000000); const now = new Date().toISOString();
  const order = { id, userId: req.user.id, customerName, phone, email, address, location: address, paymentMethod, items, total: Number(total || 0), status: 'Order Received', paymentStatus: 'Pending', createdAt: now, statusHistory: [{ status: 'Order Received', at: now }] };
  db.orders.push(order); for (const line of items) { const p = db.items.find(x => x.id === line.id); p.stock = Math.max(0, (p.stock ?? 0) - Number(line.qty || 0)); } saveDb(db); res.status(201).json({ order });
});
app.patch('/api/orders/:id/status', admin, (req, res) => { const db = loadDb(); const o = db.orders.find(x => x.id === Number(req.params.id)); if (!o) return res.status(404).json({ error: 'Order not found' }); o.status = String(req.body?.status || o.status); o.statusHistory ||= []; o.statusHistory.push({ status: o.status, at: new Date().toISOString() }); saveDb(db); res.json({ order: o }); });
app.get('/api/admin/users', admin, (_req, res) => res.json({ users: loadDb().users.map(safeUser) }));
app.patch('/api/admin/users/:id', admin, (req, res) => { const db = loadDb(); const u = db.users.find(x => x.id === Number(req.params.id)); if (!u) return res.status(404).json({ error: 'User not found' }); if (['approved','pending','rejected','suspended','banned'].includes(req.body?.status)) u.status = req.body.status; saveDb(db); res.json({ user: safeUser(u) }); });
app.post('/api/admin/products', admin, (req, res) => { const db = loadDb(); const p = { ...req.body, id: Date.now(), price: Number(req.body.price || 0), stock: Number(req.body.stock ?? 0) }; db.items.push(p); saveDb(db); res.status(201).json({ item: p }); });
app.patch('/api/admin/products/:id', admin, (req, res) => { const db = loadDb(); const p = db.items.find(x => x.id === Number(req.params.id)); if (!p) return res.status(404).json({ error: 'Product not found' }); Object.assign(p, req.body); saveDb(db); res.json({ item: p }); });
app.delete('/api/admin/products/:id', admin, (req, res) => { const db = loadDb(); db.items = db.items.filter(x => x.id !== Number(req.params.id)); saveDb(db); res.json({ ok: true }); });
app.post('/api/admin/categories', admin, (req, res) => { const db = loadDb(); const c = { id: String(req.body?.id || '').trim(), label: String(req.body?.label || '').trim() }; if (!c.id || !c.label) return res.status(400).json({ error: 'Category id and label are required' }); if (db.categories.some(x => x.id === c.id)) return res.status(409).json({ error: 'Category already exists' }); db.categories.push(c); saveDb(db); res.status(201).json({ category: c }); });
app.delete('/api/admin/categories/:id', admin, (req, res) => { const db = loadDb(); db.categories = db.categories.filter(x => x.id !== req.params.id); saveDb(db); res.json({ ok: true }); });

app.use(express.static(ROOT, { extensions: ['html'], index: false, maxAge: 0 }));
app.get(/.*/, (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found' });
  const candidates = ['StyleDrop_implemented.html', 'StyleDrop.html'];
  const file = candidates.map(name => path.join(ROOT, name)).find(fs.existsSync);
  if (!file) return res.status(404).send('StyleDrop storefront file was not found.');
  res.sendFile(file);
});

initDb().then(() => app.listen(PORT, () => console.log(`StyleDrop is running on port ${PORT}`))).catch(err => { console.error(err); process.exit(1); });
