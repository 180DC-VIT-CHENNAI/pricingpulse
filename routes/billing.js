const express = require('express');
const db = require('../db');
const router = express.Router();

const TAX_PERCENT = { INR: 18, USD: 0 };
const roundHalfUp = (numerator, denominator = 1n) => (numerator * 2n + denominator) / (denominator * 2n);
const safeMinorUnits = amount => {
  if (amount < 0n || amount > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Quote is outside the supported range');
  return Number(amount);
};

function numberValue(value, name) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') {
    throw new Error(`${name} is required`);
  }
  const result = Number(value);
  if (!Number.isFinite(result)) throw new Error(`${name} must be a finite number`);
  return result;
}

function toMinorUnits(value) {
  const text = String(value).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error('monthlyPrice must be a non-negative amount with at most two decimal places');
  const whole = Number(match[1]);
  const fraction = Number((match[2] || '').padEnd(2, '0'));
  const minor = whole * 100 + fraction;
  if (!Number.isSafeInteger(minor)) throw new Error('monthlyPrice is outside the supported range');
  return minor;
}

function parseStartDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('startDate must use YYYY-MM-DD format');
  }
  const [year, month, day] = value.split('-').map(Number);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (!daysInMonth || day < 1 || day > daysInMonth) throw new Error('startDate is not a calendar date');
  return { day, daysInMonth };
}

function volumeDiscountPercent(seats) {
  if (seats >= 50) return 20;
  if (seats >= 10) return 10;
  return 0;
}

router.post('/quote', (req, res) => {
  try {
    const { monthlyPrice, seats = 1, currency = 'INR', startDate, coupon } = req.body || {};
    const priceMinor = toMinorUnits(monthlyPrice);
    const seatCount = numberValue(seats, 'seats');
    if (!Number.isSafeInteger(seatCount) || seatCount < 1) throw new Error('seats must be a whole number greater than or equal to 1');
    if (!Object.prototype.hasOwnProperty.call(TAX_PERCENT, currency)) throw new Error('currency must be INR or USD');
    const { day, daysInMonth } = parseStartDate(startDate);
    const days = daysInMonth - day + 1;

    const proratedAmount = roundHalfUp(BigInt(priceMinor) * BigInt(seatCount) * BigInt(days), BigInt(daysInMonth));
    const volumeDiscountAmount = roundHalfUp(proratedAmount * BigInt(volumeDiscountPercent(seatCount)), 100n);
    let couponDiscountAmount = 0n;
    if (coupon !== undefined && coupon !== null && String(coupon).trim() !== '') {
      const code = String(coupon).trim().toUpperCase();
      const row = db.prepare('SELECT kind, amount, expires_on FROM coupons WHERE UPPER(code) = ?').get(code);
      const today = new Date().toISOString().slice(0, 10);
      if (!row || row.expires_on < today) throw new Error('Unknown or expired coupon');
      const remaining = proratedAmount - volumeDiscountAmount;
      if (row.kind === 'percent' && Number.isSafeInteger(row.amount) && row.amount >= 0) {
        couponDiscountAmount = roundHalfUp(remaining * BigInt(row.amount), 100n);
        if (couponDiscountAmount > remaining) couponDiscountAmount = remaining;
      } else if (row.kind === 'fixed' && Number.isSafeInteger(row.amount) && row.amount >= 0) {
        couponDiscountAmount = BigInt(row.amount) > remaining ? remaining : BigInt(row.amount);
      } else {
        throw new Error('Coupon configuration is invalid');
      }
    }

    const subtotalAmount = proratedAmount - volumeDiscountAmount - couponDiscountAmount;
    const taxAmount = roundHalfUp(subtotalAmount * BigInt(TAX_PERCENT[currency]), 100n);
    const prorated = safeMinorUnits(proratedAmount);
    const volumeDiscount = safeMinorUnits(volumeDiscountAmount);
    const couponDiscount = safeMinorUnits(couponDiscountAmount);
    const subtotal = safeMinorUnits(subtotalAmount);
    const tax = safeMinorUnits(taxAmount);
    const total = safeMinorUnits(subtotalAmount + taxAmount);
    res.json({ currency, days, daysInMonth, prorated, volumeDiscount, couponDiscount, subtotal, tax, total });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
