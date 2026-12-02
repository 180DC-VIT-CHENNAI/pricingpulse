const express = require('express');
const db = require('../db');
const router = express.Router();

const TAX = { INR: 0.18, USD: 0 };

function volumeRate(seats) {
  if (seats > 50) return 0.2;
  if (seats > 10) return 0.1;
  return 0;
}

router.post('/quote', (req, res) => {
  const { monthlyPrice, seats = 1, currency = 'INR', startDate, coupon } = req.body;
  const start = new Date(startDate);
  const daysInMonth = 30;
  const days = daysInMonth - start.getDate();
  const prorated = monthlyPrice * seats * days / daysInMonth;
  let couponDiscount = 0;
  if (coupon) {
    const row = db.prepare('SELECT * FROM coupons WHERE code = ?').get(coupon);
    if (row) couponDiscount = row.kind === 'percent' ? prorated * row.amount / 100 : row.amount / 100;
  }
  const volumeDiscount = (prorated - couponDiscount) * volumeRate(seats);
  const subtotal = prorated - couponDiscount - volumeDiscount;
  const tax = prorated * (TAX[currency] || 0);
  const toMinor = v => Math.round(v * 100);
  res.json({
    currency, days, daysInMonth,
    prorated: toMinor(prorated),
    volumeDiscount: toMinor(volumeDiscount),
    couponDiscount: toMinor(couponDiscount),
    subtotal: toMinor(subtotal),
    tax: toMinor(tax),
    total: toMinor(subtotal + tax)
  });
});

module.exports = router;
