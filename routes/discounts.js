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

router.post('/calculate', (req, res) => {
  try {
    const { price, cost, discountPercent, expectedVolumeLift = 0, volume = 100 } = req.body || {};
    const listPrice = finiteNumber(price, 'price');
    const unitCost = finiteNumber(cost, 'cost');
    const discount = finiteNumber(discountPercent, 'discountPercent');
    const volumeLift = finiteNumber(expectedVolumeLift, 'expectedVolumeLift');
    const startingVolume = finiteNumber(volume, 'volume');

    if (listPrice <= 0) throw new Error('price must be greater than zero');
    if (unitCost < 0) throw new Error('cost must be zero or greater');
    if (discount < 0 || discount > 100) throw new Error('discountPercent must be between 0 and 100');
    if (volumeLift < -100) throw new Error('expectedVolumeLift cannot reduce demand below zero');
    if (startingVolume < 0) throw new Error('volume must be zero or greater');

    const realisedPrice = listPrice * (1 - discount / 100);
    const realisedVolume = startingVolume * (1 + volumeLift / 100);
    const beforeRevenue = listPrice * startingVolume;
    const afterRevenue = realisedPrice * realisedVolume;
    const beforeCost = unitCost * startingVolume;
    const afterCost = unitCost * realisedVolume;
    const beforeGrossMargin = beforeRevenue - beforeCost;
    const afterGrossMargin = afterRevenue - afterCost;
    const beforeMarginPercent = beforeRevenue === 0 ? 0 : beforeGrossMargin / beforeRevenue * 100;
    const afterMarginPercent = afterRevenue === 0 ? 0 : afterGrossMargin / afterRevenue * 100;
    if (![realisedPrice, realisedVolume, beforeRevenue, afterRevenue, beforeCost, afterCost,
      beforeGrossMargin, afterGrossMargin, beforeMarginPercent, afterMarginPercent].every(Number.isFinite)) {
      throw new Error('The resulting impact is outside the supported range');
    }

    const before = {
      realisedPrice: listPrice,
      volume: startingVolume,
      revenue: beforeRevenue,
      cost: beforeCost,
      margin: beforeGrossMargin,
      marginPercent: beforeMarginPercent
    };
    const after = {
      realisedPrice,
      volume: realisedVolume,
      revenue: afterRevenue,
      cost: afterCost,
      margin: afterGrossMargin,
      marginPercent: afterMarginPercent
    };

    res.json({
      before,
      after,
      realisedPrice,
      revenue: afterRevenue,
      cost: afterCost,
      margin: afterGrossMargin,
      beforeMargin: listPrice - unitCost,
      afterMargin: realisedPrice - unitCost,
      beforeProfit: beforeGrossMargin,
      afterProfit: afterGrossMargin,
      profitChange: afterGrossMargin - beforeGrossMargin
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
