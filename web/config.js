// Motion web app configuration. No secrets belong here: this file is public.
// `checkoutEndpoint` is the deployed stripe-checkout edge function URL.
// Leave it empty to run without payments (buy buttons explain that checkout
// is not connected; on localhost they unlock a demo instead).
window.MOTION_CONFIG = {
  checkoutEndpoint: '',

  plans: {
    pro_annual: { label: 'Annual', price: '$59.99', cadence: '/year', note: '$5 a month, billed yearly', badge: 'Best value' },
    pro_monthly: { label: 'Monthly', price: '$9.99', cadence: '/month', note: 'Billed monthly, cancel anytime' },
  },

  // Camera listing. Only describe the real product you will ship.
  // Leave `price` empty to show "Price shown at checkout"; the amount charged is
  // always the Stripe price behind STRIPE_PRICE_CAMERA, so keep them in step.
  camera: {
    name: 'Training camera',
    price: '',
    tagline: 'A dedicated camera for your training space, so your laptop can stay out of the way.',
    points: [],
  },
};
