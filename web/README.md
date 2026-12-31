# Motion web app

Static site (no build step): landing page, Stripe paywall, camera purchase, and an in-browser rep counter.

Run locally: `cd web && python3 -m http.server 4173`. On localhost with no endpoint set, "Start free trial" unlocks a demo.

Tests: `node web/reps.test.js`

## Going live

1. In Stripe, create prices for Pro monthly, Pro annual and the camera (one-time).
2. Set secrets, then deploy `web-checkout`. It is public by design and can only start or look up a Stripe Checkout, hence `--no-verify-jwt`:
   ```
   supabase secrets set STRIPE_SECRET_KEY=... STRIPE_PRICE_MONTHLY=... STRIPE_PRICE_ANNUAL=... \
     STRIPE_PRICE_CAMERA=... WEB_ORIGIN=https://your-domain CAMERA_SHIP_COUNTRIES=US
   supabase functions deploy web-checkout --no-verify-jwt
   ```
3. In `config.js`, set `checkoutEndpoint`, make the plan prices match Stripe, and fill in the real camera details.
4. Host the `web/` folder on any static host over HTTPS (browsers require it for camera access).

## Limits

- Pro is tied to the browser that paid. There are no web accounts, so it does not follow a customer to another device or to the mobile app.
- The paywall is enforced in the browser, so a technical user could bypass it.
- Camera orders appear in the Stripe dashboard; nothing sends them to fulfilment.
