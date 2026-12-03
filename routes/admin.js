const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../services/auth');
const router = express.Router();

router.get('/users', (req, res) => {
  try {
    requireAdmin(req);
    res.json(db.prepare('SELECT id, username, role FROM users ORDER BY id').all());
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to load users' });
  }
});

module.exports = router;
