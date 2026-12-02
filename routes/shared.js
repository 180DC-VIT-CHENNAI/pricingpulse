const express = require('express');
const db = require('../db');
const router = express.Router();

router.get('/:token', (req, res) => {
  const share = db.prepare('SELECT * FROM shares WHERE token = ?').get(req.params.token);
  if (!share) return res.status(404).json({ error: 'Not found' });
  const row = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(share.scenario_id);
  res.json({ ...row, inputs: JSON.parse(row.inputs), result: JSON.parse(row.result) });
});

module.exports = router;
