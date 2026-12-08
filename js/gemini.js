// AI layer. Calls the serverless endpoint (/api/analyze) so the Gemini
// key stays server-side in production. Fallback order:
//   1. /api/analyze (Vercel)
//   2. direct Gemini call using local js/config.js (dev only, gitignored)
//   3. offline rule-based analysis

function buildAIPayload(project, estimate, rankedCompanies) {
  return {
    project: project,
    estimate: {
      plotAreaSqft: estimate.plotAreaSqft,
      builtUpSqft: estimate.builtUpSqft,
      materialSubtotalL: estimate.materialSubtotalL,
      laborL: estimate.laborL,
      servicesL: estimate.servicesL,
      soilAdjustmentL: estimate.soilAdjustmentL,
      totalCostL: estimate.totalCostL,
      boqSummary: estimate.boq.map(function (li) {
        return li.label + ": " + li.qtyDisplay + " @ ₹" + li.unitPrice + "/" + li.unit + " = ₹" + Math.round(li.amount / 1000) + "k";
      }),
    },
    topCompanies: rankedCompanies.slice(0, 3).map(function (r) {
      return {
        name: r.company.name,
        rating: r.company.rating,
        quotedCostLakhs: r.costL,
        experienceYears: r.company.experienceYears,
        specialties: r.company.specialties,
      };
    }),
  };
}

function validateAIResult(parsed) {
  if (!parsed || !parsed.summary || !Array.isArray(parsed.suggestions)) {
    throw new Error("Malformed AI response");
  }
  return parsed;
}

// Same prompt the serverless function builds — used only for the
// local-dev direct call when js/config.js is present.
function buildDevPrompt(payload) {
  const p = payload.project, e = payload.estimate;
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
      floors: p.floors, bedrooms: p.bedrooms, bathrooms: p.bathrooms, kitchen: p.kitchen,
      parking: p.parking, garden: p.garden, balcony: p.balcony,
      facingDirection: p.facing, soilType: p.soilLabel,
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

async function callServerless(payload) {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("API error " + res.status);
  return validateAIResult(await res.json());
}

async function callGeminiDirect(payload) {
  if (typeof BUILDAI_CONFIG === "undefined" || !BUILDAI_CONFIG.GEMINI_API_KEY) {
    throw new Error("No local API key");
  }
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    BUILDAI_CONFIG.GEMINI_MODEL +
    ":generateContent?key=" +
    encodeURIComponent(BUILDAI_CONFIG.GEMINI_API_KEY);

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildDevPrompt(payload) }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.4,
        maxOutputTokens: 2048,
      },
    }),
  });
  if (!res.ok) throw new Error("Gemini API error " + res.status);
  const data = await res.json();
  const text =
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0].text;
  if (!text) throw new Error("Empty Gemini response");
  return validateAIResult(JSON.parse(text));
}

// Deterministic fallback used when no AI backend is reachable.
function localAnalysis(project, estimate, rankedCompanies) {
  const biggest = estimate.boq.slice().sort(function (a, b) { return b.amount - a.amount; })[0];
  const soil = SOIL_TYPES[project.soilType] || SOIL_TYPES.unknown;

  const suggestions = [
    "Your largest cost line is " + biggest.label.toLowerCase() + " (₹" +
      Math.round(biggest.amount / 100000 * 10) / 10 + "L) — negotiate bulk rates or lock prices with your builder early.",
    "Keep 8–10% of the total as a contingency reserve for price fluctuations.",
    "A " + (project.facing || "east") + "-facing plot works well with the main entrance and living areas toward that side for light and Vastu alignment.",
    "Get itemized quotations from at least the top 2 recommended companies and compare against this bill of quantities.",
  ];
  if (project.soilType === "unknown") {
    suggestions.push("Get a soil test (₹8,000–15,000) before finalizing the foundation design.");
  }

  const topCo = rankedCompanies[0];
  return {
    source: "local",
    summary:
      "Estimated total cost is ₹" + estimate.totalCostL + "L for " + estimate.builtUpSqft +
      " sq.ft of built-up area across " + project.floors + " floor(s). Materials account for ₹" +
      estimate.materialSubtotalL + "L, with labor at ₹" + estimate.laborL + "L and services at ₹" +
      estimate.servicesL + "L.",
    soilAdvice: soil.label + " soil: " + soil.note +
      (estimate.soilAdjustmentL > 0 ? " This adds about ₹" + estimate.soilAdjustmentL + "L to foundation cost." : ""),
    suggestions: suggestions,
    recommendationReason: topCo
      ? topCo.company.name + " offers the best balance of price (₹" + topCo.company.ratePerSqft +
        "/sq.ft), rating (" + topCo.company.rating + "★) and " + topCo.company.experienceYears +
        " years of experience for a project of this size."
      : "No company in our demo list matches this project profile.",
    timelineMonths: Math.round((topCo ? topCo.company.timelinePerFloorMonths : 6) * project.floors + 2),
  };
}

async function runAIAnalysis(project, estimate, rankedCompanies) {
  const payload = buildAIPayload(project, estimate, rankedCompanies);
  try {
    const result = await callServerless(payload);
    return { source: "gemini", ...result };
  } catch (errServerless) {
    try {
      const result = await callGeminiDirect(payload);
      return { source: "gemini", ...result };
    } catch (errDirect) {
      console.warn("AI unavailable, using local analysis:", errServerless, errDirect);
      return localAnalysis(project, estimate, rankedCompanies);
    }
  }
}
