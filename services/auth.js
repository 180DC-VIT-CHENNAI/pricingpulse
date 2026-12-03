const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const db = require('../db');

const scrypt = promisify(crypto.scrypt);
const jwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_DAYS = 30;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash || !/^[0-9a-f]{128}$/i.test(hash)) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = await scrypt(password, salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

function issueSession(user) {
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    jwtSecret,
    { algorithm: 'HS256', expiresIn: `${SESSION_DAYS}d`, jwtid: tokenId }
  );
  db.prepare('INSERT INTO sessions (token_id, user_id, expires_at) VALUES (?, ?, ?)')
    .run(tokenId, user.id, expiresAt.toISOString());
  return { token, expiresAt };
}

function userFromRequest(req) {
  const token = req.cookies && req.cookies.token;
  if (!token) throw new HttpError(401, 'Authentication required');
  let payload;
  try {
    payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
  } catch (_) {
    throw new HttpError(401, 'Authentication required');
  }
  if (!payload.jti) throw new HttpError(401, 'Authentication required');

  const session = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_id = ?').get(payload.jti);
  if (!session || session.user_id !== payload.id || new Date(session.expires_at).getTime() <= Date.now()) {
    throw new HttpError(401, 'Authentication required');
  }
  const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(session.user_id);
  if (!user) throw new HttpError(401, 'Authentication required');
  return user;
}

function requireUser(req) {
  return userFromRequest(req);
}

function requireAdmin(req) {
  const user = userFromRequest(req);
  if (user.role !== 'admin') throw new HttpError(403, 'Admin access required');
  return user;
}

function revokeRequestSession(req) {
  const token = req.cookies && req.cookies.token;
  if (!token) return;
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'], ignoreExpiration: true });
    if (payload.jti) db.prepare('DELETE FROM sessions WHERE token_id = ?').run(payload.jti);
  } catch (_) {
    // An invalid token has no active session to revoke.
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000
  };
}

module.exports = {
  HttpError,
  cookieOptions,
  hashPassword,
  issueSession,
  requireAdmin,
  requireUser,
  revokeRequestSession,
  verifyPassword
};
