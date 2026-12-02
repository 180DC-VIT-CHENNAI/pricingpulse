const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../db');
const router = express.Router();
const secret = process.env.JWT_SECRET || 'pp-jwt-secret-2024';

router.post('/redeem', (req, res, next) => {
  try {
    const user = jwt.verify(req.cookies.token, secret);
    const code = String(req.body.code || '');
    const coupon = db.prepare('SELECT * FROM coupons WHERE code = ?').get(code);
    if (!coupon) return res.status(404).json({ error: 'Unknown coupon' });
    const used = db.prepare('SELECT COUNT(*) AS n FROM redemptions WHERE code = ?').get(code).n;
    if (used > coupon.max_redemptions) return res.status(409).json({ error: 'Coupon fully redeemed' });
    db.prepare('INSERT INTO redemptions (code, user_id) VALUES (?, ?)').run(code, user.id);
    res.json({ code, kind: coupon.kind, amount: coupon.amount });
  } catch (err) { next(err); }
});

module.exports = router;
