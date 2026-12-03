const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const databasePath = path.join(os.tmpdir(), `pricingpulse-test-${process.pid}-${crypto.randomUUID()}.sqlite`);
process.env.DATABASE_PATH = databasePath;
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.ADMIN_USERNAME = 'test-admin';
process.env.ADMIN_PASSWORD = 'test-admin-password';
process.env.ELEVENLABS_API_KEY = 'test-elevenlabs-key';
process.env.NODE_ENV = 'test';

const app = require('../server');
const db = require('../db');
let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise(resolve => server.close(resolve));
  db.close();
  for (const suffix of ['', '-shm', '-wal']) {
    try { fs.unlinkSync(databasePath + suffix); } catch (_) { /* file may not exist */ }
  }
});

async function request(route, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  return response;
}

async function createAccount(username, password = 'a-long-test-password') {
  const response = await request('/api/auth/register', { method: 'POST', body: { username, password } });
  assert.equal(response.status, 201);
  const login = await request('/api/auth/login', { method: 'POST', body: { username, password } });
  assert.equal(login.status, 200);
  return login.headers.get('set-cookie').split(';')[0];
}

test('PricingPulse challenge flows validate calculations, scope user data, and call ElevenLabs safely', async () => {
  const home = await request('/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /id="tier-comparison"/);
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  const browserScript = await request('/app.js');
  assert.equal(browserScript.status, 200);

  const unauthorizedTiers = await request('/api/tiers');
  assert.equal(unauthorizedTiers.status, 401);

  const invalidElasticity = await request('/api/elasticity/simulate', {
    method: 'POST', body: { oldPrice: -10, oldVolume: 100, elasticity: -1, newPrice: 11 }
  });
  assert.equal(invalidElasticity.status, 400);

  const priceUp = await request('/api/elasticity/simulate', {
    method: 'POST', body: { oldPrice: 100, oldVolume: 200, elasticity: -1, newPrice: 110 }
  });
  assert.equal(priceUp.status, 200);
  assert.deepEqual(await priceUp.json(), { newVolume: 180, revenue: 19800 });
  const priceDown = await request('/api/elasticity/simulate', {
    method: 'POST', body: { oldPrice: 100, oldVolume: 200, elasticity: -1, newPrice: 90 }
  });
  assert.ok(Math.abs((await priceDown.json()).newVolume - 220) < 1e-9);
  const negativeDemand = await request('/api/elasticity/simulate', {
    method: 'POST', body: { oldPrice: 100, oldVolume: 100, elasticity: -2, newPrice: 200 }
  });
  assert.equal(negativeDemand.status, 400);

  const invalidDiscount = await request('/api/discounts/calculate', {
    method: 'POST', body: { price: 80, cost: 20, discountPercent: 101 }
  });
  assert.equal(invalidDiscount.status, 400);
  const discount = await request('/api/discounts/calculate', {
    method: 'POST', body: { price: 100, cost: 40, discountPercent: 10, expectedVolumeLift: 20, volume: 100 }
  });
  assert.equal(discount.status, 200);
  const discountResult = await discount.json();
  assert.equal(discountResult.after.realisedPrice, 90);
  assert.equal(discountResult.after.revenue, 10800);
  assert.equal(discountResult.after.cost, 4800);
  assert.equal(discountResult.after.margin, 6000);

  const billing = await request('/api/billing/quote', {
    method: 'POST', body: { monthlyPrice: '100.00', seats: 10, currency: 'INR', startDate: '2024-02-29' }
  });
  assert.equal(billing.status, 200);
  assert.deepEqual(await billing.json(), {
    currency: 'INR', days: 1, daysInMonth: 29, prorated: 3448,
    volumeDiscount: 345, couponDiscount: 0, subtotal: 3103, tax: 559, total: 3662
  });
  const invalidBilling = await request('/api/billing/quote', {
    method: 'POST', body: { monthlyPrice: 20, seats: 0, currency: 'INR', startDate: '2026-13-01' }
  });
  assert.equal(invalidBilling.status, 400);
  const couponQuote = await request('/api/billing/quote', {
    method: 'POST', body: { monthlyPrice: '3100.00', seats: 1, currency: 'INR', startDate: '2026-12-31', coupon: 'welcome10' }
  });
  assert.deepEqual(await couponQuote.json(), {
    currency: 'INR', days: 1, daysInMonth: 31, prorated: 10000,
    volumeDiscount: 0, couponDiscount: 1000, subtotal: 9000, tax: 1620, total: 10620
  });
  const expiredCouponQuote = await request('/api/billing/quote', {
    method: 'POST', body: { monthlyPrice: 100, seats: 1, currency: 'USD', startDate: '2026-12-01', coupon: 'LAUNCH25' }
  });
  assert.equal(expiredCouponQuote.status, 400);

  const userCookie = await createAccount('pricing-user');
  const savedTier = await request('/api/tiers', {
    method: 'POST', cookie: userCookie,
    body: { name: 'Launch plans', tiers: [
      { name: 'Free', price: 0, features: ['Analytics'] },
      { name: 'Pro', price: 29, features: ['Analytics', 'API access'] },
      { name: 'Enterprise', price: 99, features: ['Analytics', 'API access', 'Priority support'] }
    ] }
  });
  assert.equal(savedTier.status, 201);
  const tierId = (await savedTier.json()).id;
  assert.equal((await request('/api/tiers', { cookie: userCookie })).status, 200);

  const savedScenario = await request('/api/scenarios', {
    method: 'POST', cookie: userCookie,
    body: { name: 'Price increase', type: 'elasticity', inputs: { newPrice: 110 }, result: { revenue: 19800 } }
  });
  assert.equal(savedScenario.status, 201);
  const scenarioId = (await savedScenario.json()).id;
  const scenarioSearch = await request('/api/scenarios?search=Price', { cookie: userCookie });
  assert.equal(scenarioSearch.status, 200);
  assert.equal((await scenarioSearch.json()).length, 1);
  const shared = await request(`/api/scenarios/${scenarioId}/share`, { method: 'POST', cookie: userCookie });
  assert.equal(shared.status, 201);
  const shareDetails = await shared.json();
  const sharedBody = await (await request(shareDetails.url)).json();
  assert.deepEqual(Object.keys(sharedBody).sort(), ['inputs', 'name', 'result', 'type']);
  db.prepare('UPDATE shares SET expires_at = ? WHERE token = ?').run(new Date(Date.now() - 1000).toISOString(), shareDetails.token);
  assert.equal((await request(shareDetails.url)).status, 404);

  const otherCookie = await createAccount('other-pricing-user');
  assert.equal((await request(`/api/tiers/${tierId}`, { cookie: otherCookie })).status, 404);
  assert.equal((await request(`/api/scenarios/${scenarioId}`, { cookie: otherCookie })).status, 404);
  assert.equal((await request(`/api/scenarios/${scenarioId}/share`, { method: 'POST', cookie: otherCookie })).status, 404);

  const redeem = await request('/api/coupons/redeem', { method: 'POST', cookie: userCookie, body: { code: 'welcome10' } });
  assert.equal(redeem.status, 200);
  const duplicateRedeem = await request('/api/coupons/redeem', { method: 'POST', cookie: userCookie, body: { code: 'WELCOME10' } });
  assert.equal(duplicateRedeem.status, 409);

  const forbiddenAdmin = await request('/api/admin/users', { cookie: userCookie });
  assert.equal(forbiddenAdmin.status, 403);
  const adminLogin = await request('/api/auth/login', {
    method: 'POST', body: { username: 'test-admin', password: 'test-admin-password' }
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0];
  const adminUsers = await request('/api/admin/users', { cookie: adminCookie });
  assert.equal(adminUsers.status, 200);
  assert.equal(JSON.stringify(await adminUsers.json()).includes('password'), false);

  const originalFetch = global.fetch;
  let elevenLabsRequest;
  global.fetch = async (url, options) => {
    if (String(url).includes('api.elevenlabs.io')) {
      elevenLabsRequest = { url: String(url), options };
      return new Response(Buffer.from('fake-mp3'), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
    }
    return originalFetch(url, options);
  };
  try {
    const voice = await request('/api/voice/narrate', {
      method: 'POST', cookie: userCookie, body: { text: 'Estimated revenue is 19800.' }
    });
    assert.equal(voice.status, 200);
    assert.equal(voice.headers.get('content-type').startsWith('audio/mpeg'), true);
    assert.equal(elevenLabsRequest.options.headers['xi-api-key'], 'test-elevenlabs-key');
    assert.deepEqual(JSON.parse(elevenLabsRequest.options.body), {
      text: 'Estimated revenue is 19800.', model_id: 'eleven_multilingual_v2'
    });
  } finally {
    global.fetch = originalFetch;
  }

  const logout = await request('/api/auth/logout', { method: 'POST', cookie: userCookie });
  assert.equal(logout.status, 200);
  assert.equal((await request('/api/auth/me', { cookie: userCookie })).status, 401);
});
