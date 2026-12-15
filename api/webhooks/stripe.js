// POST /api/webhooks/stripe   (Stripe calls this, not the app)
// Checks Stripe's signature so nobody can fake an event, then logs it.
// Wash Pro has no database yet: each phone asks /api/subscription-status for the
// live answer, so trial ending, upgrades and cancels already show up on their own.
// When you add a database, save the status here.
//
// Setup in Stripe: Developers > Webhooks > Add endpoint
//   URL:    https://washpro.seemydriver.com/api/webhooks/stripe
//   Events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted
// Then copy the "Signing secret" (whsec_...) into Vercel env as STRIPE_WEBHOOK_SECRET.

import crypto from "node:crypto";

export const config = { api: { bodyParser: false } }; // signature needs the exact raw body

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(typeof c === "string" ? Buffer.from(c) : c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export function verifyStripeSignature(raw, header, secret, toleranceSec = 300, now = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  const parts = Object.create(null);
  const sigs = [];
  String(header).split(",").forEach((kv) => {
    const i = kv.indexOf("=");
    if (i < 0) return;
    const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim();
    if (k === "v1") sigs.push(v); else parts[k] = v;
  });
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(now - t) > toleranceSec) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.`).update(raw).digest("hex");
  const exp = Buffer.from(expected, "utf8");
  return sigs.some((s) => {
    const got = Buffer.from(s, "utf8");
    return got.length === exp.length && crypto.timingSafeEqual(got, exp);
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).send("POST only");
  }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return res.status(503).send("Webhook secret not set");

  const raw = await readRaw(req);
  if (!verifyStripeSignature(raw, req.headers["stripe-signature"], secret)) {
    return res.status(400).send("Bad signature");
  }

  let event;
  try { event = JSON.parse(raw.toString("utf8")); } catch (_) { return res.status(400).send("Bad JSON"); }
  const o = (event.data && event.data.object) || {};

  switch (event.type) {
    case "checkout.session.completed":
      console.log("[washpro] checkout done", { sub: o.subscription, customer: o.customer, plan: o.metadata && o.metadata.plan });
      break;
    case "customer.subscription.updated":
      console.log("[washpro] subscription updated", { sub: o.id, status: o.status, cancel_at_period_end: o.cancel_at_period_end });
      break;
    case "customer.subscription.deleted":
      console.log("[washpro] subscription cancelled", { sub: o.id });
      break;
    default:
      break; // other events are fine to ignore
  }
  return res.status(200).json({ received: true });
}
