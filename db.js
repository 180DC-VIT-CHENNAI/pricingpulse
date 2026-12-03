const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');

const db = new Database(process.env.DATABASE_PATH || path.join(__dirname, 'pricingpulse.db'));
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS scenarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    inputs TEXT NOT NULL,
    result TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    amount INTEGER NOT NULL,
    max_redemptions INTEGER NOT NULL,
    expires_on TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS redemptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL REFERENCES coupons(code),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS shares (
    token TEXT PRIMARY KEY,
    scenario_id INTEGER NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT
  );
  CREATE TABLE IF NOT EXISTS tiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    config TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS scenarios_user_created ON scenarios(user_id, created_at);
  CREATE INDEX IF NOT EXISTS tiers_user_created ON tiers(user_id, created_at);
  CREATE INDEX IF NOT EXISTS shares_scenario ON shares(scenario_id);
`);

// Add the expiry column when opening databases created by earlier app versions.
const shareColumns = db.pragma('table_info(shares)');
if (!shareColumns.some(column => column.name === 'expires_at')) {
  db.exec('ALTER TABLE shares ADD COLUMN expires_at TEXT');
}

// Upgrade legacy plaintext account records without keeping their readable passwords.
for (const user of db.prepare('SELECT id, password FROM users').all()) {
  if (user.password.startsWith('scrypt$')) continue;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(user.password, salt, 64).toString('hex');
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(`scrypt$${salt}$${hash}`, user.id);
}

const adminUsername = process.env.ADMIN_USERNAME;
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminUsername && adminPassword && adminPassword.length >= 8) {
  const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get(adminUsername);
  if (!existingAdmin) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(adminPassword, salt, 64).toString('hex');
    db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
      .run(adminUsername, `scrypt$${salt}$${hash}`, 'admin');
  }
}

const coupons = db.prepare('SELECT COUNT(*) AS count FROM coupons').get();
if (coupons.count === 0) {
  const add = db.prepare(
    'INSERT INTO coupons (code, kind, amount, max_redemptions, expires_on) VALUES (?, ?, ?, ?, ?)'
  );
  add.run('WELCOME10', 'percent', 10, 1000, '2099-12-31');
  add.run('LAUNCH25', 'percent', 25, 500, '2025-01-01');
  add.run('FLAT500', 'fixed', 50000, 200, '2099-12-31');
  add.run('VIP50', 'percent', 50, 2, '2099-12-31');
}

db.exec(`
  CREATE TRIGGER IF NOT EXISTS redemptions_once_per_user
  BEFORE INSERT ON redemptions
  WHEN EXISTS (
    SELECT 1 FROM redemptions
    WHERE UPPER(code) = UPPER(NEW.code) AND user_id = NEW.user_id
  )
  BEGIN
    SELECT RAISE(ABORT, 'coupon already redeemed by this user');
  END;
`);

module.exports = db;
