// GET /api/subscription-status?session_id=cs_...   (right after checkout)
// GET /api/subscription-status?sub=sub_...         (later checks)
// Asks Stripe whether this washer is trialing, paying, or cancelled.
// The app unlocks tracking only when Stripe says "active" (paid, trial over).

const STRIPE = "https://api.stripe.com/v1";

export default async function handler(req, res) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(503).json({ error: "Not set up" });
  const auth = { Authorization: `Bearer ${key}` };
  const q = req.query || {};
  const sessionId = String(q.session_id || "");
  let subId = String(q.sub || "");

  try {
    if (/^cs_[\w]+$/.test(sessionId)) {
      const r = await fetch(`${STRIPE}/checkout/sessions/${sessionId}`, { headers: auth });
      const s = await r.json();
      if (!r.ok) return res.status(404).json({ error: "Checkout not found" });
      subId = typeof s.subscription === "string" ? s.subscription : (s.subscription && s.subscription.id) || "";
    }
    if (!/^sub_[\w]+$/.test(subId)) return res.status(400).json({ error: "Missing subscription" });

    const r = await fetch(`${STRIPE}/subscriptions/${subId}`, { headers: auth });
    const sub = await r.json();
    if (!r.ok) return res.status(404).json({ error: "Subscription not found" });

    const priceId = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price && sub.items.data[0].price.id;
    const plan = priceId === process.env.STRIPE_WASHPRO_BRAND_PRICE_ID ? "brand"
      : (sub.metadata && sub.metadata.plan === "brand" ? "brand" : "pro");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      sub: sub.id,
      status: sub.status,            // trialing | active | past_due | canceled | unpaid | incomplete
      plan,
      trialEnd: sub.trial_end ? sub.trial_end * 1000 : null
    });
  } catch (e) {
    return res.status(502).json({ error: "Could not reach Stripe" });
  }
}
