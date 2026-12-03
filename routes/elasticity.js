const express = require('express');
const router = express.Router();

function finiteNumber(value, name) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') {
    throw new Error(`${name} must be a finite number`);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${name} must be a finite number`);
  return number;
}

router.post('/simulate', (req, res) => {
  try {
    const { oldPrice, oldVolume, elasticity, newPrice } = req.body || {};
    const basePrice = finiteNumber(oldPrice, 'oldPrice');
    const baseVolume = finiteNumber(oldVolume, 'oldVolume');
    const coefficient = finiteNumber(elasticity, 'elasticity');
    const targetPrice = finiteNumber(newPrice, 'newPrice');
    if (basePrice <= 0 || targetPrice <= 0) throw new Error('Prices must be greater than zero');
    if (baseVolume < 0) throw new Error('oldVolume must be zero or greater');

    // Linear constant-elasticity approximation around the starting price.
    const newVolume = baseVolume * (1 + coefficient * (targetPrice - basePrice) / basePrice);
    if (!Number.isFinite(newVolume) || newVolume < 0) {
      throw new Error('These inputs predict negative demand; adjust the price change or elasticity');
    }
    const revenue = newVolume * targetPrice;
    if (!Number.isFinite(revenue)) throw new Error('The resulting revenue is outside the supported range');
    res.json({ newVolume, revenue });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
