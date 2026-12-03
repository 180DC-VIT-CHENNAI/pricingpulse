const express = require('express');
const db = require('../db');
const { requireUser } = require('../services/auth');
const router = express.Router();

router.post('/redeem', (req, res) => {
  try {
    const user = requireUser(req);
    const code = String((req.body && req.body.code) || '').trim().toUpperCase();
    if (!code || code.length > 64) return res.status(400).json({ error: 'A valid coupon code is required' });
    const coupon = db.prepare('SELECT code, kind, amount, max_redemptions, expires_on FROM coupons WHERE UPPER(code) = ?').get(code);
    const today = new Date().toISOString().slice(0, 10);
    if (!coupon) return res.status(400).json({ error: 'Unknown coupon' });
    if (coupon.expires_on < today) return res.status(400).json({ error: 'Coupon has expired' });

    const redeem = db.transaction(() => {
      const alreadyRedeemed = db.prepare('SELECT 1 FROM redemptions WHERE UPPER(code) = UPPER(?) AND user_id = ?').get(coupon.code, user.id);
      if (alreadyRedeemed) return { error: 'Coupon already redeemed by this user', status: 409 };
      const used = db.prepare('SELECT COUNT(*) AS count FROM redemptions WHERE UPPER(code) = UPPER(?)').get(coupon.code).count;
      if (used >= coupon.max_redemptions) return { error: 'Coupon fully redeemed', status: 409 };
      db.prepare('INSERT INTO redemptions (code, user_id) VALUES (?, ?)').run(coupon.code, user.id);
      return { code: coupon.code, kind: coupon.kind, amount: coupon.amount };
    });
    const result = redeem();
    if (result.status) return res.status(result.status).json({ error: result.error });
    res.json(result);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Unable to redeem coupon' });
  }
});

module.exports = router;
