const express = require('express');
const db = require('../db');
const router = express.Router();

router.get('/:token', (req, res) => {
  const share = db.prepare('SELECT scenario_id, expires_at FROM shares WHERE token = ?').get(req.params.token);
  if (!share || !share.expires_at || new Date(share.expires_at).getTime() <= Date.now()) {
    return res.status(404).json({ error: 'Share link not found or expired' });
  }
  const row = db.prepare('SELECT name, type, inputs, result FROM scenarios WHERE id = ?').get(share.scenario_id);
  if (!row) return res.status(404).json({ error: 'Share link not found or expired' });
  try {
    res.json({ name: row.name, type: row.type, inputs: JSON.parse(row.inputs), result: JSON.parse(row.result) });
  } catch (_) {
    res.status(500).json({ error: 'Unable to load shared scenario' });
  }
});

module.exports = router;
