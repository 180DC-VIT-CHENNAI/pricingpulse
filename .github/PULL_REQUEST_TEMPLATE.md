<!--
  DOOMFORGE PR FORM - fill every field marked (required). Sections marked
  (required for the final PR) can be left empty on working PRs.
  DoomBot reads this form. PRs with empty required fields or unticked
  declarations are marked "Form incomplete" and cannot be submitted for
  final evaluation. Do not delete the headings or the hidden field markers.
-->

<img src="https://doombot.180dcvitc.org/icon-192.png" width="64" height="64" alt="DoomForge logo">

## 1. Team (required)
- **Team code:** <!-- field:team_code -->
- **Team name:** <!-- field:team_name -->
- **GitHub usernames of contributors in this PR:** <!-- field:contributors -->

## 2. Summary (required)
<!-- field:summary -->
PricingPulse now validates and calculates price elasticity, discount impact, and configurable Free / Pro / Enterprise plans with a live feature and price comparison. It also adds signed-in ElevenLabs audio summaries and secures account, scenario, tier, coupon, and billing flows. The billing quote follows the documented calendar proration, volume discount, coupon, tax, and rounding rules.

## 3. Issues addressed (required)
<!-- field:issues -->
none

## 4. How to run (required)
<!-- field:run_steps -->
1. Run `npm install` (Node.js 18 or newer).
2. Copy `.env.example` to `.env` and set a strong `JWT_SECRET`. Set `ELEVENLABS_API_KEY` to enable audio summaries. Keep `.env` private.
3. Run `npm test` for the automated integration tests.
4. Run `npm start` and open `http://localhost:3000`.

## 5. Challenge checklist (required)
<!-- field:challenge -->
- [x] Price Elasticity Simulator - demand responds to price up/down
- [x] Tier Builder - Free / Pro / Enterprise can be configured and compared
- [x] Discount Impact - discount changes realised price, revenue, cost and margin
- **Elasticity model used and its assumptions:** Linear approximation: `newVolume = oldVolume * (1 + elasticity * (newPrice - oldPrice) / oldPrice)`. Assumes other demand drivers stay constant and is used only when the inputs predict non-negative demand.
- **Where price, demand, revenue, cost and margin are defined in code:** `routes/elasticity.js` defines price, demand and revenue; `routes/discounts.js` defines realised price, volume, revenue, total cost and gross margin; `routes/billing.js` defines prorated prices and billed totals.
- **Invalid inputs handled (e.g. negative price, >100% discount):** Simulator routes reject non-finite values, non-positive prices, negative volumes or costs, discounts outside 0-100%, demand below zero, invalid dates/currencies/seats, and unknown or expired coupons.

## 6. ElevenLabs integration (required for the final PR)
<!-- field:elevenlabs -->
- **What it does in this product:** Reads a short simulator result summary aloud as MP3 audio after the user selects "Listen to summary".
- **File(s) where it is called:** `public/app.js` calls `routes/voice.js`, which calls `services/voice.js`.
- **Env variable that holds the key:** `ELEVENLABS_API_KEY` (configured in the server environment; the key is never sent to the browser).

## 7. Design notes (required)
<!-- field:design -->
Pricing calculations stay in server routes, with input checks before arithmetic. SQLite keeps the local challenge app self-contained; using multiple app replicas is outside this implementation. User data is scoped to the signed-in account; passwords use scrypt hashes, cookies are HTTP-only and same-site, logout revokes the server-side session, share tokens are random and expire after seven days, and admin routes require an admin session. Same-origin access, a content security policy, and standard browser security headers reduce the public surface. ElevenLabs credentials are read from environment variables and API errors do not include the key. OpenAI Codex assisted with implementation; the DoomForge team should review the changes and confirm this attribution.

## 8. Tests (required)
<!-- field:tests -->
Ran `npm test`: the integration test passed. It covers elasticity up/down and invalid inputs, discount price/revenue/cost/margin calculations and validation, billing proration and validation, tier/scenario ownership, coupon redemption, session revocation, admin authorization, static UI delivery, and the ElevenLabs request with a mocked response. `npm audit` reported zero vulnerabilities. Live ElevenLabs playback with a real key was not tested; verify it locally after setting `ELEVENLABS_API_KEY`.

## 9. Declarations (all required)
- [ ] No API keys, tokens or secrets are committed; all keys are read from environment variables.
- [x] I did not delete, skip or weaken existing tests to make them pass.
- [ ] This work was done by our team during DOOMFORGE; any AI tool or external code used is credited above.
- [ ] I understand only ONE PR per team is submitted for final evaluation from the DoomForge dashboard, and that submission is locked.
