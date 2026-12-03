# PricingPulse

PricingPulse is a dynamic pricing workspace with a price elasticity simulator, discount impact calculator, a configurable Free / Pro / Enterprise tier builder, saved scenarios, billing quotes, coupons, and ElevenLabs audio summaries.

## Run locally

Use Node.js 18 or newer (the server uses built-in `fetch`). From the project directory:

```bash
npm install
copy .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
npm start                # http://localhost:3000
```

Set `JWT_SECRET` to a long random value before using a deployed instance. `ADMIN_USERNAME` and `ADMIN_PASSWORD` optionally create the first administrator when both are set; the password must have at least 8 characters. Accounts created through the sign-up form always have the regular user role.

ElevenLabs narration is optional. Add `ELEVENLABS_API_KEY` to the local `.env` file to enable it. `ELEVENLABS_BASE_URL` defaults to `https://api.elevenlabs.io`; `ELEVENLABS_VOICE_ID` defaults to the ElevenLabs example voice ID. Never commit `.env` or API keys.

## Pricing simulators

### Price elasticity

`POST /api/elasticity/simulate` accepts `{ oldPrice, oldVolume, elasticity, newPrice }` and returns the estimated `newVolume` and `revenue`.

The model is a linear approximation around the starting price:

```text
newVolume = oldVolume * (1 + elasticity * (newPrice - oldPrice) / oldPrice)
revenue = newVolume * newPrice
```

The coefficient is signed, so a negative coefficient models demand falling as price rises and increasing as price falls. The formula assumes other demand drivers stay constant and is an approximation over the selected price movement. Prices must be finite and greater than zero, starting volume must be finite and non-negative, and the inputs are rejected if they predict negative demand. Calculations keep full precision; the interface formats values for display.

Implementation: `routes/elasticity.js`.

### Discount impact

`POST /api/discounts/calculate` accepts `{ price, cost, discountPercent, expectedVolumeLift, volume }`. `expectedVolumeLift` defaults to `0` and `volume` defaults to `100`.

The calculator returns before-and-after realised price, volume, revenue, total cost, gross margin, and margin percentage. Revenue is realised price times volume; total cost is unit cost times volume; gross margin is revenue minus total cost. The discount is applied to list price and the lift is applied to starting volume. Prices must be greater than zero, cost and volume cannot be negative, discount must be between 0 and 100 percent, and volume lift cannot reduce volume below zero.

Implementation: `routes/discounts.js`.

### Tier builder

Configure a monthly price and included features for Free, Pro, and Enterprise. The live comparison table shows the prices and feature differences. Saving a configuration requires signing in.

Implementation: `public/app.js` renders and compares the plans; `routes/tiers.js` validates and stores each signed-in user's configurations.

## ElevenLabs narration

After running either simulator, sign in and select **Listen to summary**. The browser sends the short result summary to `POST /api/voice/narrate`; the server calls ElevenLabs text-to-speech and returns MP3 audio. The API key stays on the server and is read from `ELEVENLABS_API_KEY`.

Implementation: `public/app.js` calls the product route, `routes/voice.js` protects the endpoint and returns audio, and `services/voice.js` calls the ElevenLabs API. The service uses `ELEVENLABS_BASE_URL` and `ELEVENLABS_VOICE_ID` for configuration.

## Other product rules

### Billing quotes

`POST /api/billing/quote` accepts `{ monthlyPrice, seats, currency, startDate, coupon? }`. `monthlyPrice` is a major-unit amount with up to two decimal places, `seats` is a whole number of at least one, `currency` is `INR` or `USD`, and `startDate` is a real calendar date in `YYYY-MM-DD` format. Invalid values and unknown or expired coupons return HTTP 400.

The response amounts are integer minor units (paise or cents). Each calculation step uses half-up rounding:

1. `days` counts the start date through the final day of its calendar month.
2. `prorated` is monthly price in minor units times seats times days divided by days in the month.
3. `volumeDiscount` is 10% for 10–49 seats and 20% for 50 or more.
4. A percentage coupon applies to the amount after the volume discount. A fixed coupon is already in minor units. A coupon cannot reduce the amount below zero.
5. `subtotal` subtracts both discounts from the prorated amount.
6. INR tax is 18% of subtotal; USD tax is zero. `total` is subtotal plus tax.

Implementation: `routes/billing.js`.

### Coupons, saved scenarios, and accounts

- Coupon codes are case-insensitive. Redemption requires sign-in, checks expiry, allows one redemption per user, and enforces the total redemption limit.
- Signed-in users can only list, read, export, or share their own scenarios and tier configurations. Share tokens are random and expire after seven days; shared scenario responses contain only name, type, inputs, and result.
- Passwords are stored as scrypt hashes. Session cookies are HTTP-only and same-site; logout revokes the current session immediately. Admin routes require an administrator session and never return password hashes.

## Tests

Run the automated integration tests with `npm test` (Node's built-in test runner). The tests cover up/down elasticity, discount arithmetic and invalid input, billing proration and validation, tier/scenario ownership, coupon redemption, session revocation, admin authorization, and the ElevenLabs request without contacting the real service. Run the app with `npm start` for a manual UI check.

## Pull request

Complete every required field in `.github/PULL_REQUEST_TEMPLATE.md`. Team code, team name, contributor usernames, and final declarations must be confirmed by the team before submission.
