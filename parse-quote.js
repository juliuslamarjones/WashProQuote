// Vercel serverless function: POST /api/parse-quote  { text }
// Turns messy spoken job descriptions (English, Spanish, slang) into plain
// job lines that Wash Pro Quote's own pricing code understands.
// It never returns prices — the app's price sheet does all the math.
// Needs ANTHROPIC_API_KEY set in Vercel > Settings > Environment Variables.

const SYSTEM = `You turn a pressure washing contractor's casual spoken notes (English, Spanish, Spanglish, slang, run-on speech-to-text) into clean job lines.

Output ONLY one line: each job as its own sentence starting with "wash", separated by ". ". If there is no washing job at all, output NONE.

Use ONLY these words for surfaces: house, building, roof, metal roof, tile roof, driveway, garage floor, walkway, curb, pea gravel, pool deck, patio, fence, gutters.
Use ONLY these extras when said: one story, two story, soft wash, one car, two car, three car, long, wide, oil stains, algae.
Sizes: write "N sq ft" for area and "N linear feet" for fence length, in digits. Turn spoken numbers into digits ("twenty five hundred" -> 2500, "dos mil" -> 2000). Turn "20 by 40" into "800 sq ft". "3k" -> 3000. Roof squares x100.
Put each size ONLY on the surface it was said about. Never invent a size, story count, or car count that was not said. Never output prices.
Ignore small talk, names, addresses, and anything that is not a job.

Examples:
"yo the crib two stories bout twenty five hundred square feet hit the driveway too two car" -> wash two story house 2500 sq ft. wash two car driveway
"lavar la casa de un piso y la cerca, como cien pies" -> wash one story house. wash fence 100 linear feet
"how much to do the back patio it's like 12 by 20 and the sidewalk" -> wash patio 240 sq ft. wash walkway`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST only" });
  }
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(503).json({ error: "AI not configured" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (_) { body = {}; } }
  const text = String((body && body.text) || "").slice(0, 2000).trim();
  if (!text) return res.status(400).json({ error: "No text" });

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 300,
        temperature: 0,
        system: SYSTEM,
        messages: [{ role: "user", content: text }]
      })
    });
    if (!r.ok) return res.status(502).json({ error: "AI request failed" });
    const data = await r.json();
    const scope = ((data.content || []).find((b) => b.type === "text") || {}).text || "";
    return res.status(200).json({ scope: scope.split("\n")[0].trim() });
  } catch (e) {
    return res.status(502).json({ error: "AI unreachable" });
  }
}
