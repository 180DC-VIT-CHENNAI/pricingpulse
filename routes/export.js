const express = require('express');
const db = require('../db');
const { requireUser } = require('../services/auth');
const router = express.Router();

router.get('/', (req, res) => {
  try {
    const user = requireUser(req);
    const rows = db.prepare(`
      SELECT name, type, inputs, result, created_at
      FROM scenarios WHERE user_id = ? ORDER BY created_at DESC
    `).all(user.id).map(row => ({
      name: row.name,
      type: row.type,
      inputs: JSON.parse(row.inputs),
      result: JSON.parse(row.result),
      createdAt: row.created_at
    }));
    res.type('application/json').attachment('pricingpulse-scenarios.json').send(JSON.stringify(rows, null, 2));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to export scenarios' });
  }
});

module.exports = router;
