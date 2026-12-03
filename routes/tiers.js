const express = require('express');
const db = require('../db');
const { HttpError, requireUser } = require('../services/auth');
const router = express.Router();
const REQUIRED_TIERS = ['Free', 'Pro', 'Enterprise'];

function readTierConfig(value) {
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!name || name.length > 80) throw new HttpError(400, 'Configuration name must be 1–80 characters');
  if (!Array.isArray(value.tiers) || value.tiers.length !== REQUIRED_TIERS.length) {
    throw new HttpError(400, 'Configure Free, Pro, and Enterprise tiers');
  }
  const tiers = REQUIRED_TIERS.map((requiredName, index) => {
    const tier = value.tiers[index];
    if (!tier || tier.name !== requiredName) throw new HttpError(400, 'Tiers must be ordered Free, Pro, Enterprise');
    if ((typeof tier.price !== 'number' && typeof tier.price !== 'string') || String(tier.price).trim() === '') {
      throw new HttpError(400, `${requiredName} price must be a non-negative number`);
    }
    const price = Number(tier.price);
    if (!Number.isFinite(price) || price < 0) {
      throw new HttpError(400, `${requiredName} price must be a non-negative number`);
    }
    if (!Array.isArray(tier.features) || tier.features.some(feature => typeof feature !== 'string' || feature.length > 80)) {
      throw new HttpError(400, `${requiredName} features must be a list of text values`);
    }
    return { name: requiredName, price, features: [...new Set(tier.features)] };
  });
  return { name, tiers };
}

router.get('/', (req, res) => {
  try {
    const user = requireUser(req);
    const rows = db.prepare('SELECT id, name, config, created_at FROM tiers WHERE user_id = ? ORDER BY created_at DESC')
      .all(user.id);
    res.json(rows.map(row => ({ id: row.id, name: row.name, tiers: JSON.parse(row.config), created_at: row.created_at })));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to load tier configurations' });
  }
});

router.post('/', (req, res) => {
  try {
    const user = requireUser(req);
    const config = readTierConfig(req.body || {});
    const result = db.prepare('INSERT INTO tiers (user_id, name, config) VALUES (?, ?, ?)')
      .run(user.id, config.name, JSON.stringify(config.tiers));
    res.status(201).json({ id: result.lastInsertRowid, name: config.name, tiers: config.tiers });
  } catch (error) {
    res.status(error.status || 500)
      .json({ error: error.status ? error.message : 'Unable to save tier configuration' });
  }
});

router.get('/:id', (req, res) => {
  try {
    const user = requireUser(req);
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid tier configuration id' });
    const row = db.prepare('SELECT id, name, config, created_at FROM tiers WHERE id = ? AND user_id = ?')
      .get(id, user.id);
    if (!row) return res.status(404).json({ error: 'Tier configuration not found' });
    res.json({ id: row.id, name: row.name, tiers: JSON.parse(row.config), created_at: row.created_at });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to load tier configuration' });
  }
});

module.exports = router;
