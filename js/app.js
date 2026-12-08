// ---------------------------------------------------------------
// BUILD AI — app logic: wizard, bill of quantities, company
// scoring, report
// ---------------------------------------------------------------

const STORAGE_KEY = "buildai_project_v2";

const state = {
  user: { name: "", phone: "", email: "" },
  plot: { length: "", width: "", unit: "ft", facing: "East", soil: "normal", location: "" },
  floors: 1, bedrooms: 2, bathrooms: 2, kitchen: 1,
  parking: false, garden: false, balcony: false,
  materials: { cement: "standard", steel: "standard", bricks: "standard", wood: "standard", tiles: "standard", paint: "standard" },
  results: null,
};

// ---------- bill of quantities & cost model ----------

function plotAreaSqft() {
  const l = parseFloat(state.plot.length) || 0;
  const w = parseFloat(state.plot.width) || 0;
  const area = l * w;
  return state.plot.unit === "m" ? area * 10.7639 : area;
}

function toL(rupees) { return Math.round(rupees / 100000 * 10) / 10; }

function computeEstimate() {
  const plotArea = Math.round(plotAreaSqft());
  const builtUp = Math.round(plotArea * GROUND_COVERAGE * state.floors);

  // Quantity-based bill of materials.
  const boq = [];
  for (const key in MATERIAL_PRICES) {
    const m = MATERIAL_PRICES[key];
    const quality = state.materials[key];
    const qty = Math.ceil(builtUp * m.qtyPerSqft);
    const unitPrice = m.prices[quality];
    boq.push({
      key: key, label: m.label, icon: m.icon, quality: quality,
      qty: qty, qtyDisplay: fmt(qty) + " " + (qty === 1 ? m.unit : m.plural),
      unit: m.unit, unitPrice: unitPrice, amount: qty * unitPrice,
    });
  }
  for (const key in FIXED_MATERIALS) {
    const m = FIXED_MATERIALS[key];
    const qty = Math.ceil(builtUp * m.qtyPerSqft);
    boq.push({
      key: key, label: m.label, icon: m.icon, quality: "standard",
      qty: qty, qtyDisplay: fmt(qty) + " " + (qty === 1 ? m.unit : m.plural),
      unit: m.unit, unitPrice: m.price, amount: qty * m.price,
    });
  }

  const materialSubtotal = boq.reduce(function (s, li) { return s + li.amount; }, 0);
  const labor = builtUp * LABOR_RATE_PER_SQFT;
  const services = builtUp * SERVICES_RATE_PER_SQFT;

  let extras = 0;
  if (state.parking) extras += 150000;
  if (state.garden) extras += 80000;
  if (state.balcony) extras += 60000 * state.floors;
  extras += Math.max(0, state.bathrooms - 1) * 90000; // extra bathrooms beyond the first

  const subtotal = materialSubtotal + labor + services + extras;
  const overhead = subtotal * OVERHEAD_PCT;

  const soil = SOIL_TYPES[state.plot.soil] || SOIL_TYPES.normal;
  const soilAdjustment = (subtotal + overhead) * (soil.multiplier - 1);

  const total = subtotal + overhead + soilAdjustment;

  return {
    plotAreaSqft: plotArea,
    builtUpSqft: builtUp,
    boq: boq,
    materialSubtotal: Math.round(materialSubtotal), materialSubtotalL: toL(materialSubtotal),
    labor: Math.round(labor), laborL: toL(labor),
    services: Math.round(services), servicesL: toL(services),
    extras: Math.round(extras), extrasL: toL(extras),
    overhead: Math.round(overhead), overheadL: toL(overhead),
    soilAdjustment: Math.round(soilAdjustment), soilAdjustmentL: toL(soilAdjustment),
    totalCost: Math.round(total), totalCostL: toL(total),
    ratePerSqft: builtUp > 0 ? Math.round(total / builtUp) : 0,
  };
}

// ---------- company scoring ----------

function scoreCompanies(estimate) {
  const loc = (state.plot.location || "").toLowerCase().trim();

  return DEMO_COMPANIES.map(function (co) {
    const coCost = toL(estimate.builtUpSqft * co.ratePerSqft);
    // How the company's all-in rate compares to our BOQ-based estimate.
    const diffPct = estimate.ratePerSqft > 0
      ? Math.round((co.ratePerSqft - estimate.ratePerSqft) / estimate.ratePerSqft * 100)
      : 0;
    const costFit = diffPct <= 0 ? diffPct + "% vs estimate" : "+" + diffPct + "% vs estimate";

    let score = 0;
    score += Math.max(0, 35 - Math.abs(diffPct));            // closeness to our estimate
    if (diffPct < -5) score += 5;                            // cheaper is a small bonus
    score += (co.rating / 5) * 25;
    score += Math.min(co.experienceYears, 25) / 25 * 15;
    score += Math.min(co.completedProjects, 300) / 300 * 10;
    const areaMatch = loc && co.serviceAreas.some(function (a) { return a.toLowerCase().includes(loc) || loc.includes(a.toLowerCase()); });
    if (areaMatch) score += 15;

    let reason;
    if (areaMatch && Math.abs(diffPct) <= 10) reason = "Serves your area and quotes within " + Math.abs(diffPct) + "% of our material-based estimate.";
    else if (Math.abs(diffPct) <= 10) reason = "Rate of ₹" + co.ratePerSqft + "/sq.ft closely matches our estimate of ₹" + estimate.ratePerSqft + "/sq.ft.";
    else if (areaMatch) reason = "Active in your area with " + co.experienceYears + " years of experience.";
    else if (diffPct < 0) reason = "Budget-friendly rate, " + Math.abs(diffPct) + "% below our estimate — verify material specs match your quality choices.";
    else reason = "Premium pricing — expect higher-grade finishes than your selected tiers.";

    return { company: co, costL: coCost, costFit: costFit, diffPct: diffPct, score: Math.round(score), reason: reason, areaMatch: areaMatch };
  }).sort(function (a, b) { return b.score - a.score; });
}

// ---------- wizard ----------

const STEPS = ["landing", "register", "land", "requirements", "materials", "analysis", "results", "report"];
let currentStep = 0;

function showStep(idx) {
  currentStep = idx;
  STEPS.forEach(function (id, i) {
    document.getElementById("step-" + id).classList.toggle("active", i === idx);
  });
  const bar = document.getElementById("progress-bar");
  const pct = idx === 0 ? 0 : Math.round(idx / (STEPS.length - 1) * 100);
  bar.style.width = pct + "%";
  document.getElementById("progress-wrap").style.opacity = idx === 0 ? 0 : 1;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function fail(msg) { toast(msg); return false; }

function validateStep(id) {
  if (id === "register") {
    const n = val("reg-name"), p = val("reg-phone"), e = val("reg-email");
    if (n.length < 2) return fail("Please enter your full name.");
    if (!/^[0-9+\-\s]{10,15}$/.test(p)) return fail("Please enter a valid phone number.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return fail("Please enter a valid email.");
    state.user = { name: n, phone: p, email: e };
  }
  if (id === "land") {
    const l = parseFloat(val("plot-length")), w = parseFloat(val("plot-width"));
    if (!(l > 0) || !(w > 0)) return fail("Please enter valid plot dimensions.");
    state.plot.length = l; state.plot.width = w;
    state.plot.unit = val("plot-unit");
    state.plot.facing = val("plot-facing");
    state.plot.soil = val("plot-soil");
    state.plot.location = val("plot-location");
  }
  if (id === "requirements") {
    state.floors = parseInt(val("req-floors"), 10);
    state.bedrooms = parseInt(val("req-bedrooms"), 10);
    state.bathrooms = parseInt(val("req-bathrooms"), 10);
    state.kitchen = parseInt(val("req-kitchen"), 10);
    state.parking = checked("req-parking");
    state.garden = checked("req-garden");
    state.balcony = checked("req-balcony");
  }
  if (id === "materials") {
    for (const m in state.materials) {
      state.materials[m] = document.querySelector('input[name="mat-' + m + '"]:checked').value;
    }
  }
  return true;
}

function next() {
  const id = STEPS[currentStep];
  if (!validateStep(id)) return;
  persist();
  showStep(currentStep + 1);
  if (STEPS[currentStep] === "analysis") startAnalysis();
}

function back() { if (currentStep > 0) showStep(currentStep - 1); }

// ---------- analysis flow ----------

const ANALYSIS_LINES = [
  "Calculating land area and buildable space…",
  "Working out cement bags, steel and brick quantities…",
  "Pricing your bill of materials…",
  "Factoring in soil type and foundation cost…",
  "Scoring construction companies…",
  "Asking Gemini for insights…",
];

async function startAnalysis() {
  if (window.FX) FX.analysisProgress();
  const lineEl = document.getElementById("analysis-line");
  let i = 0;
  lineEl.textContent = ANALYSIS_LINES[0];
  const ticker = setInterval(function () {
    i = (i + 1) % ANALYSIS_LINES.length;
    lineEl.textContent = ANALYSIS_LINES[i];
  }, 1400);

  const estimate = computeEstimate();
  const ranked = scoreCompanies(estimate);
  const soil = SOIL_TYPES[state.plot.soil] || SOIL_TYPES.normal;
  const project = {
    floors: state.floors, bedrooms: state.bedrooms, bathrooms: state.bathrooms,
    kitchen: state.kitchen, parking: state.parking, garden: state.garden,
    balcony: state.balcony, facing: state.plot.facing, location: state.plot.location,
    soilType: state.plot.soil, soilLabel: soil.label,
    materials: state.materials,
  };

  const started = Date.now();
  const ai = await runAIAnalysis(project, estimate, ranked);
  // Keep the analysis screen up at least 2.5s so it doesn't flash.
  const wait = Math.max(0, 2500 - (Date.now() - started));
  setTimeout(function () {
    clearInterval(ticker);
    if (window.FX) FX.analysisDone();
    state.results = { estimate: estimate, ranked: ranked, ai: ai, generatedAt: new Date().toISOString() };
    persist();
    renderResults();
    showStep(STEPS.indexOf("results"));
    if (window.FX) FX.resultsFX();
  }, wait);
}

// ---------- rendering ----------

function boqRows(estimate, withQuality) {
  return estimate.boq.map(function (li) {
    return "<tr><td>" + li.icon + " " + esc(li.label) +
      (withQuality ? " <span class='unit cap'>(" + li.quality + ")</span>" : "") +
      "</td><td>" + li.qtyDisplay + "</td><td>₹" + fmt(li.unitPrice) + " / " + li.unit +
      "</td><td>₹" + fmt(li.amount) + "</td></tr>";
  }).join("");
}

function boqSummaryRows(estimate) {
  const soil = SOIL_TYPES[state.plot.soil] || SOIL_TYPES.normal;
  return (
    "<tr class='sub'><td colspan='3'>Material subtotal</td><td>₹" + fmt(estimate.materialSubtotal) + "</td></tr>" +
    "<tr><td colspan='3'>👷 Labor &amp; workmanship (₹" + LABOR_RATE_PER_SQFT + "/sq.ft)</td><td>₹" + fmt(estimate.labor) + "</td></tr>" +
    "<tr><td colspan='3'>🔌 Electrical, plumbing &amp; sanitary (₹" + SERVICES_RATE_PER_SQFT + "/sq.ft)</td><td>₹" + fmt(estimate.services) + "</td></tr>" +
    (estimate.extras > 0 ? "<tr><td colspan='3'>➕ Extras (parking / garden / balcony / bathrooms)</td><td>₹" + fmt(estimate.extras) + "</td></tr>" : "") +
    "<tr><td colspan='3'>📋 Contractor overhead &amp; misc (" + Math.round(OVERHEAD_PCT * 100) + "%)</td><td>₹" + fmt(estimate.overhead) + "</td></tr>" +
    (estimate.soilAdjustment > 0
      ? "<tr><td colspan='3'>🌍 Foundation adjustment — " + esc(soil.label) + " soil (+" + Math.round((soil.multiplier - 1) * 100) + "%)</td><td>₹" + fmt(estimate.soilAdjustment) + "</td></tr>"
      : "") +
    "<tr class='grand'><td colspan='3'>Grand total</td><td>₹" + fmt(estimate.totalCost) + " (₹" + estimate.totalCostL + "L)</td></tr>"
  );
}

function renderResults() {
  const r = state.results;

  document.getElementById("ai-banner").innerHTML =
    "<strong>🤖 AI Analysis</strong><p>" + esc(r.ai.summary) + "</p>" +
    (r.ai.soilAdvice ? "<p><strong>🌍 Soil:</strong> " + esc(r.ai.soilAdvice) + "</p>" : "") +
    '<p class="ai-source">' + (r.ai.source === "gemini" ? "Analysis by Gemini 2.5 Flash" : "Offline rule-based analysis (AI unavailable)") + "</p>";

  document.getElementById("estimate-summary").innerHTML =
    stat("Plot area", fmt(r.estimate.plotAreaSqft) + " sq.ft") +
    stat("Built-up area", fmt(r.estimate.builtUpSqft) + " sq.ft") +
    stat("All-in rate", "₹" + fmt(r.estimate.ratePerSqft) + "/sq.ft") +
    stat("Estimated total", "₹" + r.estimate.totalCostL + "L");

  document.getElementById("boq-table").innerHTML =
    "<tr><th>Material</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr>" +
    boqRows(r.estimate, true) +
    boqSummaryRows(r.estimate);

  document.getElementById("company-list").innerHTML = r.ranked.map(function (rc, i) {
    const co = rc.company;
    return (
      '<div class="glass card company-card' + (i === 0 ? " top-pick" : "") + '">' +
      (i === 0 ? '<div class="top-badge">⭐ AI Top Pick</div>' : "") +
      '<div class="co-head"><h3>' + esc(co.name) + "</h3><span class='co-rating'>" + co.rating + "★</span></div>" +
      '<div class="co-grid">' +
      kv("Quoted cost", "₹" + rc.costL + "L") +
      kv("Rate", "₹" + fmt(co.ratePerSqft) + "/sq.ft") +
      kv("Experience", co.experienceYears + " yrs") +
      kv("Projects", co.completedProjects + "+") +
      kv("Price fit", rc.costFit) +
      "</div>" +
      '<p class="co-areas">📍 ' + co.serviceAreas.join(", ") + "</p>" +
      '<p class="co-reason">' + esc(i === 0 ? r.ai.recommendationReason : rc.reason) + "</p>" +
      "</div>"
    );
  }).join("");
}

function renderReport() {
  const r = state.results;
  const top = r.ranked[0];
  const soil = SOIL_TYPES[state.plot.soil] || SOIL_TYPES.normal;
  document.getElementById("report-body").innerHTML =
    '<div class="report-head"><h2>BUILD AI — Project Report</h2>' +
    "<p>" + esc(state.user.name) + " · " + esc(state.user.email) + " · " + new Date(r.generatedAt).toLocaleDateString("en-IN") + "</p></div>" +

    section("Project Summary",
      "<ul><li>Plot: " + state.plot.length + " × " + state.plot.width + " " + state.plot.unit +
      " (" + fmt(r.estimate.plotAreaSqft) + " sq.ft), facing " + esc(state.plot.facing) + "</li>" +
      "<li>Soil type: " + esc(soil.label) + "</li>" +
      "<li>Built-up area: " + fmt(r.estimate.builtUpSqft) + " sq.ft across " + state.floors + " floor(s) — " +
      state.bedrooms + " BR, " + state.bathrooms + " bath, " + state.kitchen + " kitchen</li>" +
      "<li><strong>Estimated total: ₹" + r.estimate.totalCostL + "L</strong> (₹" + fmt(r.estimate.ratePerSqft) + "/sq.ft all-in)</li></ul>") +

    section("Bill of Quantities",
      '<div class="table-wrap"><table class="price-table report-table">' +
      "<tr><th>Material</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr>" +
      boqRows(r.estimate, true) + boqSummaryRows(r.estimate) +
      "</table></div>") +

    section("Recommended Company",
      "<p><strong>" + esc(top.company.name) + "</strong> (" + top.company.rating + "★, " +
      top.company.experienceYears + " yrs, " + top.company.completedProjects + "+ projects) — quoted cost ₹" +
      top.costL + "L</p><p>" + esc(r.ai.recommendationReason) + "</p>") +

    section("Foundation & Soil",
      "<p>" + esc(r.ai.soilAdvice || soil.note) + "</p>") +

    section("Construction Timeline",
      "<p>Approximately <strong>" + r.ai.timelineMonths + " months</strong> for " + state.floors +
      " floor(s), including finishing.</p>") +

    section("AI Suggestions",
      "<ul>" + r.ai.suggestions.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>") +

    '<p class="demo-note">Companies shown are demo data for MVP purposes. Quantities use standard thumb rules per sq.ft; prices are seeded reference values, not live market rates. Estimates are indicative, not quotations.</p>';
}

// ---------- compare modal ----------

function openCompare() {
  const r = state.results;
  document.getElementById("compare-table").innerHTML =
    "<tr><th>Company</th><th>Rating</th><th>Rate/sq.ft</th><th>Quoted cost</th><th>vs estimate</th><th>Experience</th><th>Projects</th><th>AI score</th></tr>" +
    r.ranked.map(function (rc) {
      return "<tr><td>" + esc(rc.company.name) + "</td><td>" + rc.company.rating + "★</td><td>₹" + fmt(rc.company.ratePerSqft) +
        "</td><td>₹" + rc.costL + "L</td><td>" + rc.costFit + "</td><td>" + rc.company.experienceYears +
        " yrs</td><td>" + rc.company.completedProjects + "+</td><td>" + rc.score + "/100</td></tr>";
    }).join("");
  document.getElementById("compare-modal").classList.add("open");
}
function closeCompare() { document.getElementById("compare-modal").classList.remove("open"); }

// ---------- helpers ----------

function val(id) { return document.getElementById(id).value.trim(); }
function checked(id) { return document.getElementById(id).checked; }
function fmt(n) { return Number(n).toLocaleString("en-IN"); }
function esc(s) { const d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
function stat(label, value) { return '<div class="stat"><span>' + label + "</span><strong>" + value + "</strong></div>"; }
function kv(k, v) { return '<div class="kv"><span>' + k + "</span><strong>" + v + "</strong></div>"; }
function section(title, body) { return '<div class="report-section"><h3>' + title + "</h3>" + body + "</div>"; }

let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3000);
}

function persist() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }

function updateAreaPreview() {
  const area = plotAreaSqft();
  document.getElementById("area-preview").textContent =
    area > 0 ? "Total area: " + fmt(Math.round(area)) + " sq.ft (buildable ≈ " + fmt(Math.round(area * GROUND_COVERAGE)) + " sq.ft/floor)" : "";
}

// ---------- events ----------

document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll("[data-next]").forEach(function (b) { b.addEventListener("click", next); });
  document.querySelectorAll("[data-back]").forEach(function (b) { b.addEventListener("click", back); });

  ["plot-length", "plot-width", "plot-unit"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", function () {
      state.plot.length = val("plot-length");
      state.plot.width = val("plot-width");
      state.plot.unit = val("plot-unit");
      updateAreaPreview();
    });
  });

  document.getElementById("btn-report").addEventListener("click", function () {
    renderReport();
    showStep(STEPS.indexOf("report"));
  });
  document.getElementById("btn-compare").addEventListener("click", openCompare);
  document.getElementById("btn-close-compare").addEventListener("click", closeCompare);
  document.getElementById("compare-modal").addEventListener("click", function (e) {
    if (e.target === this) closeCompare();
  });
  document.getElementById("btn-pdf").addEventListener("click", function () { window.print(); });
  document.getElementById("btn-save").addEventListener("click", function () {
    persist();
    toast("Project saved on this device ✅");
  });
  document.getElementById("btn-restart").addEventListener("click", function () {
    if (confirm("Start a new project? Your saved project will be replaced when you finish.")) showStep(0);
  });

  // Resume a saved project if one exists.
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const s = JSON.parse(saved);
      if (s.results) {
        Object.assign(state, s);
        document.getElementById("resume-banner").style.display = "flex";
        document.getElementById("btn-resume").addEventListener("click", function () {
          renderResults();
          showStep(STEPS.indexOf("results"));
        });
      }
    } catch (e) { /* corrupted save — ignore */ }
  }

  showStep(0);
});
