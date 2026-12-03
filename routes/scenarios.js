const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const { HttpError, requireUser } = require('../services/auth');
const router = express.Router();
const SCENARIO_TYPES = new Set(['elasticity', 'discount', 'billing']);

function parseStored(row) {
  return { ...row, inputs: JSON.parse(row.inputs), result: JSON.parse(row.result) };
}

router.get('/', (req, res) => {
  try {
    const user = requireUser(req);
    const search = String(req.query.search || '').slice(0, 100);
    const rows = db.prepare(`
      SELECT id, name, type, inputs, result, created_at
      FROM scenarios
      WHERE user_id = ? AND name LIKE ? ESCAPE '\\'
      ORDER BY created_at DESC
    `).all(user.id, `%${search.replace(/[\\%_]/g, character => `\\${character}`)}%`);
    res.json(rows.map(parseStored));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to load scenarios' });
  }
});

router.post('/', (req, res) => {
  try {
    const user = requireUser(req);
    const { name, type, inputs, result } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
      throw new HttpError(400, 'Scenario name must be 1–120 characters');
    }
    if (!SCENARIO_TYPES.has(type)) throw new HttpError(400, 'Unsupported scenario type');
    if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs) || !result || typeof result !== 'object' || Array.isArray(result)) {
      throw new HttpError(400, 'Scenario inputs and result must be objects');
    }
    const saved = db.prepare('INSERT INTO scenarios (user_id, name, type, inputs, result) VALUES (?, ?, ?, ?, ?)')
      .run(user.id, name.trim(), type, JSON.stringify(inputs), JSON.stringify(result));
    res.status(201).json({ id: saved.lastInsertRowid, message: 'Scenario saved' });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to save scenario' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const user = requireUser(req);
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid scenario id' });
    const row = db.prepare('SELECT id, name, type, inputs, result, created_at FROM scenarios WHERE id = ? AND user_id = ?')
      .get(id, user.id);
    if (!row) return res.status(404).json({ error: 'Scenario not found' });
    res.json(parseStored(row));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to load scenario' });
  }
});

router.post('/:id/share', (req, res) => {
  try {
    const user = requireUser(req);
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid scenario id' });
    const scenario = db.prepare('SELECT id FROM scenarios WHERE id = ? AND user_id = ?').get(id, user.id);
    if (!scenario) return res.status(404).json({ error: 'Scenario not found' });

    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO shares (token, scenario_id, expires_at) VALUES (?, ?, ?)').run(token, id, expiresAt);
    res.status(201).json({ token, url: `/api/shared/${token}`, expiresAt });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to create share link' });
  }
});

module.exports = router;
