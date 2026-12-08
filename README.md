# BUILD AI 🏗️

AI-powered construction cost estimator and company recommender. Enter your plot
dimensions, soil type and material preferences — BUILD AI computes a full bill of
quantities (cement bags, steel kg, bricks…), prices it, and uses Gemini to analyze
feasibility, foundation choice and savings opportunities.

## Stack

- Vanilla HTML / CSS / JS frontend (glassmorphism UI, no build step)
- `api/analyze.js` — Vercel serverless function that proxies Gemini 2.5 Flash
  so the API key never reaches the browser
- localStorage for saving projects (MVP)

## Deploy to Vercel

1. Push this repo to GitHub and import it in Vercel (or run `vercel`).
2. In **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` = your Google AI Studio key
3. Deploy. The static site is served from the root; `/api/analyze` handles AI calls.

## Local development

Option A — full stack (serverless function works):

```bash
npm i -g vercel
vercel dev
```

Option B — static only (`python3 -m http.server 8080`): create `js/config.js`
(gitignored) so the app can call Gemini directly from the browser:

```js
const BUILDAI_CONFIG = {
  GEMINI_API_KEY: "your-key-here",
  GEMINI_MODEL: "gemini-2.5-flash",
};
```

Never deploy `js/config.js` — it exposes the key. If no AI backend is reachable,
the app falls back to an offline rule-based analysis.

## Notes

- Construction companies and material prices are **demo/seed data**, labeled as
  such in the UI. Estimates are indicative, not quotations.
- Cost model: built-up area = plot × 65% coverage × floors; quantities use
  standard Indian thumb rules per sq.ft (0.4 cement bags, 4 kg steel, 8 bricks…);
  labor ₹450/sq.ft, services ₹300/sq.ft, 10% overhead, soil-type foundation
  multiplier.
