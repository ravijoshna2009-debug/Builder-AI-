// Vercel serverless function — proxies the Gemini call so the API key
// stays server-side. Set GEMINI_API_KEY in Vercel Project Settings →
// Environment Variables.

const GEMINI_MODEL = "gemini-2.5-flash";

function buildPrompt(payload) {
  const p = payload.project || {};
  const e = payload.estimate || {};
  return [
    "You are BUILD AI, a construction planning assistant for Indian home builders.",
    "Analyze this project and respond ONLY with JSON matching this exact shape:",
    '{ "summary": string (2-3 sentences: what this project costs and why, mentioning the biggest cost drivers with numbers),',
    '  "soilAdvice": string (2 sentences: the right foundation type for this soil and its cost impact),',
    '  "suggestions": string[] (4-6 short actionable suggestions; include one savings tip tied to the largest BOQ line and one Vastu/layout tip based on the facing direction),',
    '  "recommendationReason": string (2 sentences on why the top company fits this project),',
    '  "timelineMonths": number }',
    "",
    "PROJECT:",
    JSON.stringify({
      landAreaSqft: e.plotAreaSqft,
      builtUpAreaSqft: e.builtUpSqft,
      floors: p.floors,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      kitchen: p.kitchen,
      parking: p.parking,
      garden: p.garden,
      balcony: p.balcony,
      facingDirection: p.facing,
      soilType: p.soilLabel,
      location: p.location || "not specified",
      materialQuality: p.materials,
      billOfQuantities: e.boqSummary,
      materialSubtotalLakhs: e.materialSubtotalL,
      laborLakhs: e.laborL,
      servicesLakhs: e.servicesL,
      soilAdjustmentLakhs: e.soilAdjustmentL,
      grandTotalLakhs: e.totalCostL,
      topCompanies: payload.topCompanies,
    }),
  ].join("\n");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured" });
  }

  const payload = req.body;
  if (!payload || !payload.project || !payload.estimate) {
    return res.status(400).json({ error: "Missing project/estimate payload" });
  }

  try {
    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      GEMINI_MODEL + ":generateContent?key=" + encodeURIComponent(key);

    const upstream = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildPrompt(payload) }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.4,
          maxOutputTokens: 2048,
        },
      }),
    });

    if (!upstream.ok) {
      return res.status(502).json({ error: "Gemini API error " + upstream.status });
    }

    const data = await upstream.json();
    const text =
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts[0].text;
    if (!text) {
      return res.status(502).json({ error: "Empty Gemini response" });
    }

    const parsed = JSON.parse(text);
    if (!parsed.summary || !Array.isArray(parsed.suggestions)) {
      return res.status(502).json({ error: "Malformed Gemini response" });
    }
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: "Analysis failed" });
  }
};
