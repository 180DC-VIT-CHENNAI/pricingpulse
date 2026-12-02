# PricingPulse

PricingPulse is a dynamic pricing workspace: price-elasticity and discount simulators, a tier builder,
saved scenarios with share links, coupons and billing quotes. It is about to be opened to customers on
the internet. Make it correct, secure and production-ready. Extra features are welcome.

## Run
```bash
npm install
npm start          # http://localhost:3000
```
Configuration comes from environment variables: `PORT`, `JWT_SECRET`, `ADMIN_PASSWORD`,
`ELEVENLABS_API_KEY`, `ELEVENLABS_BASE_URL`.

## Product rules

### Elasticity `POST /api/elasticity/simulate`
`{ oldPrice, oldVolume, elasticity, newPrice }` → `newVolume = oldVolume × (1 + elasticity × (newPrice − oldPrice) / oldPrice)`,
`revenue = newVolume × newPrice`. Prices must be positive numbers and volume non-negative; anything else is a 400.

### Discounts `POST /api/discounts/calculate`
`{ price, cost, discountPercent, expectedVolumeLift, volume = 100 }`. `discountPercent` is 0–100.
Returns margins and profits before and after the discount. Round only for display, never mid-calculation.

### Billing quotes `POST /api/billing/quote`
`{ monthlyPrice, seats, currency, startDate, coupon? }`: `monthlyPrice` per seat in major units (two decimals),
`seats` a whole number ≥ 1, `currency` `INR` or `USD`, `startDate` `YYYY-MM-DD`. Invalid input is a 400.
All amounts in the response are integers in minor units (paise / cents). Rounding is half-up at each step.

1. `days` = days from `startDate` to the end of that calendar month, counting the start day.
   `daysInMonth` = days in that calendar month.
2. `prorated` = monthlyPrice × 100 × seats × days ÷ daysInMonth.
3. `volumeDiscount` = 10% of `prorated` for 10–49 seats, 20% for 50 or more.
4. `couponDiscount`: a percent coupon takes its percentage of (`prorated` − `volumeDiscount`); a fixed coupon
   takes its amount (minor units). Never more than what remains. Unknown or expired coupons are a 400.
5. `subtotal` = `prorated` − `volumeDiscount` − `couponDiscount`.
6. `tax` = 18% of `subtotal` for INR, 0 for USD. `total` = `subtotal` + `tax`.

Response: `{ currency, days, daysInMonth, prorated, volumeDiscount, couponDiscount, subtotal, tax, total }`.

### Coupons `POST /api/coupons/redeem`
Signed-in users only. Codes are case-insensitive. A coupon past its `expires_on` date is refused, each user can
redeem a coupon once, and a coupon is never redeemed more than `max_redemptions` times in total.

### Scenarios and share links
Users only ever see their own scenarios and tier configurations.
`POST /api/scenarios/:id/share` (owner only) returns `{ token, url }`; `GET /api/shared/:token` returns the
scenario's `name`, `type`, `inputs` and `result` and nothing else. Tokens must be unguessable and expire
after 7 days.

### Accounts
Passwords are never stored in readable form. Sign-in issues a session cookie; `POST /api/auth/logout`
ends the session, after which that session's token must no longer work anywhere.
Admin endpoints are for admins only.

## ElevenLabs (required for the final PR)
`services/voice.js` exports `narrate(text) → Promise<Buffer>` that returns MP3 audio from ElevenLabs
text-to-speech, for example a spoken summary of a billing quote. Read the key from `ELEVENLABS_API_KEY` and
the base URL from `ELEVENLABS_BASE_URL` (default `https://api.elevenlabs.io`), POST
`{base}/v1/text-to-speech/{voice_id}` with the `xi-api-key` header and a JSON body containing `text`, and throw
a `VoiceError` on an API error without including the key. Use built-in `fetch` or packages in `package.json`.

Submit through the pull request template.
