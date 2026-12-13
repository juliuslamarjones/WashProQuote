// POST /api/customer-portal  { sub: "sub_..." }
// Opens Stripe's own billing page where the washer can change card, switch plans, or cancel.
// Turn the portal on once in Stripe: Settings > Billing > Customer portal > Activate.
// Uses STRIPE_SECRET_KEY from Vercel env (never in the page).

const STRIPE = "https://api.stripe.com/v1";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST only" });
  }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(503).json({ error: "Billing isn't set up yet." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  const subId = String((body && body.sub) || "");
  if (!/^sub_[\w]+$/.test(subId)) return res.status(400).json({ error: "No subscription on this phone yet." });

  const auth = { Authorization: `Bearer ${key}` };
  try {
    const r = await fetch(`${STRIPE}/subscriptions/${subId}`, { headers: auth });
    const sub = await r.json();
    if (!r.ok) return res.status(404).json({ error: "Subscription not found" });
    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer && sub.customer.id;
    if (!customer) return res.status(404).json({ error: "Customer not found" });

    const origin = `https://${req.headers["x-forwarded-host"] || req.headers.host}`;
    const form = new URLSearchParams({ customer, return_url: `${origin}/app/?portal=back` });
    const p = await fetch(`${STRIPE}/billing_portal/sessions`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString()
    });
    const session = await p.json();
    if (!p.ok) {
      const msg = session && session.error && session.error.message || "";
      return res.status(502).json({ error: /configuration/i.test(msg) ? "Turn on the Customer Portal in Stripe first." : "Couldn't open billing." });
    }
    return res.status(200).json({ url: session.url });
  } catch (e) {
    return res.status(502).json({ error: "Couldn't reach Stripe." });
  }
}
