// ---------------------------------------------------------------
// BUILD AI — seed data (MVP)
// NOTE: Companies below are FICTIONAL demo data, clearly labeled
// in the UI. Material prices are seeded reference values (₹, India,
// mid-2026) — not live market rates. Quantities use standard Indian
// construction thumb rules per sq.ft of built-up area.
// ---------------------------------------------------------------

// Materials the user picks a quality tier for.
// qtyPerSqft = consumption per sq.ft of built-up area.
const MATERIAL_PRICES = {
  cement: { label: "Cement", unit: "bag (50kg)", plural: "bags", icon: "🏗️", qtyPerSqft: 0.4,  prices: { basic: 360, standard: 410, premium: 480 } },
  steel:  { label: "Steel (TMT)", unit: "kg", plural: "kg", icon: "🔩", qtyPerSqft: 4.0,  prices: { basic: 58, standard: 66, premium: 78 } },
  bricks: { label: "Bricks", unit: "unit", plural: "units", icon: "🧱", qtyPerSqft: 8.0,  prices: { basic: 6.5, standard: 8.5, premium: 12 } },
  wood:   { label: "Wood", unit: "cu.ft", plural: "cu.ft", icon: "🪵", qtyPerSqft: 0.12, prices: { basic: 900, standard: 1600, premium: 3200 } },
  tiles:  { label: "Tiles", unit: "sq.ft", plural: "sq.ft", icon: "◻️", qtyPerSqft: 1.1,  prices: { basic: 45, standard: 85, premium: 220 } },
  paint:  { label: "Paint", unit: "litre", plural: "litres", icon: "🎨", qtyPerSqft: 0.18, prices: { basic: 220, standard: 380, premium: 650 } },
};

// Fixed-rate materials (no quality tiers in the UI).
const FIXED_MATERIALS = {
  sand:      { label: "Sand (river/M-sand)", unit: "cu.ft", plural: "cu.ft", icon: "⏳", qtyPerSqft: 1.8,  price: 55 },
  aggregate: { label: "Aggregate (jelly)",   unit: "cu.ft", plural: "cu.ft", icon: "🪨", qtyPerSqft: 1.35, price: 45 },
};

// Non-material costs per sq.ft of built-up area.
const LABOR_RATE_PER_SQFT = 450;      // mason, bar bending, shuttering, curing
const SERVICES_RATE_PER_SQFT = 300;   // electrical, plumbing, sanitary fittings
const OVERHEAD_PCT = 0.10;            // contractor overhead & misc on subtotal

// Soil type affects foundation depth/design → applied to grand total.
const SOIL_TYPES = {
  normal:  { label: "Normal / Loamy", multiplier: 1.00, note: "Good bearing capacity; standard spread footing works." },
  sandy:   { label: "Sandy",          multiplier: 1.03, note: "Needs slightly wider footings or compaction." },
  rocky:   { label: "Rocky",          multiplier: 1.05, note: "Excellent bearing but excavation costs more." },
  clayey:  { label: "Clayey",         multiplier: 1.07, note: "Swells/shrinks with moisture; deeper foundation advised." },
  blackcotton: { label: "Black Cotton", multiplier: 1.10, note: "Expansive soil; under-reamed piles or raft foundation typically needed." },
  unknown: { label: "Not sure",       multiplier: 1.00, note: "Get a soil test (₹8,000–15,000) before finalizing the foundation design." },
};

// Fraction of plot that can be built on (ground coverage).
const GROUND_COVERAGE = 0.65;

const DEMO_COMPANIES = [
  {
    id: "c1", name: "Shree Ganesh Constructions", rating: 4.6, experienceYears: 18,
    completedProjects: 240, serviceAreas: ["Bengaluru", "Mysuru", "Tumakuru"],
    ratePerSqft: 2050, specialties: ["Budget homes", "Duplex houses"], timelinePerFloorMonths: 5.5,
  },
  {
    id: "c2", name: "UrbanNest Builders", rating: 4.8, experienceYears: 12,
    completedProjects: 130, serviceAreas: ["Bengaluru", "Hyderabad", "Chennai"],
    ratePerSqft: 2600, specialties: ["Premium villas", "Smart homes"], timelinePerFloorMonths: 6,
  },
  {
    id: "c3", name: "Lakshmi Infra & Homes", rating: 4.3, experienceYears: 22,
    completedProjects: 310, serviceAreas: ["Hyderabad", "Warangal", "Vijayawada"],
    ratePerSqft: 1900, specialties: ["Independent houses", "Vastu-compliant design"], timelinePerFloorMonths: 5,
  },
  {
    id: "c4", name: "GreenArc Eco Builders", rating: 4.7, experienceYears: 9,
    completedProjects: 85, serviceAreas: ["Bengaluru", "Pune", "Kochi"],
    ratePerSqft: 2450, specialties: ["Eco-friendly construction", "Rainwater harvesting"], timelinePerFloorMonths: 6.5,
  },
  {
    id: "c5", name: "Sturdy Foundations Pvt Ltd", rating: 4.4, experienceYears: 27,
    completedProjects: 420, serviceAreas: ["Chennai", "Coimbatore", "Bengaluru"],
    ratePerSqft: 2200, specialties: ["Multi-floor buildings", "Structural expertise"], timelinePerFloorMonths: 5.5,
  },
  {
    id: "c6", name: "AakashDeep Constructions", rating: 4.1, experienceYears: 15,
    completedProjects: 190, serviceAreas: ["Delhi NCR", "Jaipur", "Lucknow"],
    ratePerSqft: 1750, specialties: ["Affordable housing", "Fast delivery"], timelinePerFloorMonths: 4.5,
  },
];
