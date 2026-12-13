WASH PRO QUOTE - how to put it live

Put this whole folder in your GitHub repo (or drag it into Vercel) and deploy.

  index.html               the sales page, with the 1-minute demo playing on it
  demo/index.html          the demo on its own page  ->  yoursite.com/demo/  (the link you post on Facebook)
  app/index.html           the app itself  ->  yoursite.com/app/
  app/confirm.html         the page your customer opens from the quote text
  manifest.json            makes the app installable (name, icons, screenshots)
  sw.js                    lets it install and open like a real app
  icons/  img/             app icon and preview pictures
  api/create-checkout-session.js   starts the Stripe 14-day trial
  api/subscription-status.js       asks Stripe if a washer is trialing / paying / cancelled
  api/customer-portal.js           the "Manage subscription / Cancel" button
  api/webhooks/stripe.js           Stripe tells the site about payments (signature checked)
  api/parse-quote.js               AI cleanup of slang, with the pressure washing dictionary

New version later? Bump the number in sw.js (now "washpro-v12") so phones grab it.

ALL THE KEYS GO IN VERCEL, NEVER IN THE PAGES
Vercel > your project > Settings > Environment Variables:
  STRIPE_SECRET_KEY              sk_test_... to test, sk_live_... for real
  STRIPE_WASHPRO_PRICE_ID        price_... of your $29/month price
  STRIPE_WASHPRO_BRAND_PRICE_ID  price_... of your $39/month price
  STRIPE_WEBHOOK_SECRET          whsec_... (step 3 below)
  ANTHROPIC_API_KEY              turns on the AI slang cleanup. Without it the app still
                                 works on its own built-in parser.
Redeploy after adding or changing any of them.
Use price IDs (price_...), not product IDs (prod_...).

STRIPE, 3 ONE-TIME CLICKS
1. Checkout already works (you tested it).
2. Manage / Cancel button: Stripe > Settings > Billing > Customer portal > Activate.
   Turn on "Cancel subscriptions" and "Update payment methods". If you want washers to
   upgrade $29 -> $39 there, add both prices under "Switch plans".
3. Webhook: Stripe > Developers > Webhooks > Add endpoint
     URL:    https://YOUR-DOMAIN.com/api/webhooks/stripe
     Events: checkout.session.completed
             customer.subscription.updated
             customer.subscription.deleted
   Copy the "Signing secret" (whsec_...) into Vercel as STRIPE_WEBHOOK_SECRET.
When you switch from test to live mode, do steps 2 and 3 again in live mode and
swap all the keys and price IDs for the live ones.

FACEBOOK PREVIEW
Find YOUR-DOMAIN.com and replace it with your real web address:
  index.html       6 spots near the top
  demo/index.html  3 spots near the top
After you deploy, paste each link (your site, and yoursite.com/demo/) into
https://developers.facebook.com/tools/debug/ and hit "Scrape Again" so
Facebook grabs the new preview picture.

THE DEMO
Plays by itself with a voice and captions. People tap Play once (phones need one tap
before any sound). Sound off still works: the captions tell the whole story.
?lang=es on the link opens it in Spanish:  yoursite.com/demo/?lang=es
