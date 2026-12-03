require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const auth = require('./routes/auth');
const elasticity = require('./routes/elasticity');
const discounts = require('./routes/discounts');
const tiers = require('./routes/tiers');
const scenarios = require('./routes/scenarios');
const admin = require('./routes/admin');
const exportRoute = require('./routes/export');
const billing = require('./routes/billing');
const coupons = require('./routes/coupons');
const shared = require('./routes/shared');
const voice = require('./routes/voice');

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'DENY');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/search', (req, res) => {
  const query = String(req.query.q || '').slice(0, 200);
  const escaped = query.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  res.send(`<html><body><h1>Search results for: ${escaped}</h1><p>Try searching your saved scenarios.</p></body></html>`);
});

app.use('/api/auth', auth);
app.use('/api/elasticity', elasticity);
app.use('/api/discounts', discounts);
app.use('/api/tiers', tiers);
app.use('/api/scenarios', scenarios);
app.use('/api/admin', admin);
app.use('/api/export', exportRoute);
app.use('/api/billing', billing);
app.use('/api/coupons', coupons);
app.use('/api/shared', shared);
app.use('/api/voice', voice);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const message = status === 500
    ? 'Internal server error'
    : status === 413
      ? 'Request body is too large'
      : status === 400
        ? 'Invalid request body'
        : 'Request failed';
  res.status(status).json({ error: message });
});

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`PricingPulse running at http://localhost:${port}`));
}

module.exports = app;
