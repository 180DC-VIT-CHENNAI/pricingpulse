const Database = require("better-sqlite3");

const db = new Database("pricingpulse.db");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
  );
  CREATE TABLE IF NOT EXISTS scenarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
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
    code TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS shares (
    token TEXT PRIMARY KEY,
    scenario_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS tiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    config TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const seed = db.prepare("SELECT COUNT(*) AS count FROM users").get();
if (seed.count === 0) {
  db.prepare(
    "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
  ).run("demo", "demo123", "user");
  db.prepare(
    "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
  ).run("admin", "PulseAdmin#2024", "admin");
}

const coupons = db.prepare("SELECT COUNT(*) AS count FROM coupons").get();
if (coupons.count === 0) {
  const add = db.prepare(
    "INSERT INTO coupons (code, kind, amount, max_redemptions, expires_on) VALUES (?, ?, ?, ?, ?)",
  );
  add.run("WELCOME10", "percent", 10, 1000, "2099-12-31");
  add.run("LAUNCH25", "percent", 25, 500, "2025-01-01");
  add.run("FLAT500", "fixed", 50000, 200, "2099-12-31");
  add.run("VIP50", "percent", 50, 2, "2099-12-31");
}

module.exports = db;

console.log("Print World");
