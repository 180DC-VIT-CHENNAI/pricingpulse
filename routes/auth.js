const express = require('express');
const db = require('../db');
const {
  cookieOptions,
  hashPassword,
  issueSession,
  requireUser,
  revokeRequestSession,
  verifyPassword
} = require('../services/auth');

const router = express.Router();
const CLEAR_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/'
};

router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: 'Username must be 3–32 letters, numbers, dots, dashes, or underscores' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    const passwordHash = await hashPassword(password);
    const result = db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
      .run(username, passwordHash, 'user');
    res.status(201).json({ id: result.lastInsertRowid, username, role: 'user' });
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'Username is already in use' });
    res.status(500).json({ error: 'Unable to create account' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username and password are required' });
    }
    const user = db.prepare('SELECT id, username, password, role FROM users WHERE username = ?').get(username);
    if (!user || !(await verifyPassword(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const session = issueSession(user);
    res.cookie('token', session.token, cookieOptions());
    res.json({ message: 'Logged in', user: { id: user.id, username: user.username, role: user.role } });
  } catch (_) {
    res.status(500).json({ error: 'Unable to sign in' });
  }
});

router.post('/logout', (req, res) => {
  revokeRequestSession(req);
  res.clearCookie('token', CLEAR_COOKIE_OPTIONS);
  res.json({ message: 'Logged out' });
});

router.get('/me', (req, res) => {
  try {
    const user = requireUser(req);
    res.json(user);
  } catch (error) {
    res.status(error.status || 401).json({ error: error.status ? error.message : 'Not logged in' });
  }
});

module.exports = router;
