// POST /api/create-checkout-session  { plan: "pro" | "brand", userId?, email? }
// Starts a Stripe Checkout subscription with a 14-day free trial.
// Vercel > Settings > Environment Variables needs:
//   STRIPE_SECRET_KEY              sk_live_... (or sk_test_... while testing)
//   STRIPE_WASHPRO_PRICE_ID        price_... for the $29/month plan
//   STRIPE_WASHPRO_BRAND_PRICE_ID  price_... for the $39/month plan
// Uses Stripe's web API directly, so no npm install is needed.

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST only" });
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  body = body || {};

  const plan = body.plan === "brand" ? "brand" : "pro";
  const key = process.env.STRIPE_SECRET_KEY;
  const price = plan === "brand" ? process.env.STRIPE_WASHPRO_BRAND_PRICE_ID : process.env.STRIPE_WASHPRO_PRICE_ID;
  if (!key || !price) return res.status(503).json({ error: "Checkout isn't set up yet. Please try again soon." });

  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const origin = `https://${host}`;
  const userId = String(body.userId || "guest-user").replace(/[^\w.-]/g, "").slice(0, 120) || "guest-user";
  const email = String(body.email || "").trim();

  const params = new URLSearchParams();
  params.append("mode", "subscription");
  params.append("line_items[0][price]", price);
  params.append("line_items[0][quantity]", "1");
  params.append("subscription_data[trial_period_days]", "14");
  params.append("subscription_data[metadata][plan]", plan);
  params.append("metadata[plan]", plan);
  params.append("client_reference_id", userId);
  params.append("allow_promotion_codes", "true");
  params.append("success_url", `${origin}/app/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
  params.append("cancel_url", `${origin}/?checkout=cancelled#pricing`);
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) params.append("customer_email", email);

  try {
    const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString()
    });
    const data = await r.json();
    if (!r.ok || !data.url) return res.status(502).json({ error: (data.error && data.error.message) || "Could not start checkout." });
    return res.status(200).json({ url: data.url });
  } catch (e) {
    return res.status(502).json({ error: "Could not reach Stripe. Try again." });
  }
}
