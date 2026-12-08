// ---------------------------------------------------------------
// BUILD AI — visual effects: particles, ripples, 3D tilt, count-up
// numbers, confetti, analysis progress. All self-contained; honors
// prefers-reduced-motion.
// ---------------------------------------------------------------

const FX = (function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- floating particles background ----
  function initParticles() {
    if (reduced) return;
    const c = document.createElement("canvas");
    c.id = "fx-particles";
    document.body.appendChild(c);
    const ctx = c.getContext("2d");
    let W, H;
    function resize() { W = c.width = window.innerWidth; H = c.height = window.innerHeight; }
    window.addEventListener("resize", resize);
    resize();

    function spawn(anywhere) {
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : H + 12,
        r: Math.random() * 2.2 + 0.6,
        s: Math.random() * 0.45 + 0.12,
        o: Math.random() * 0.4 + 0.08,
        drift: (Math.random() - 0.5) * 0.25,
        hue: Math.random() < 0.5 ? 225 : 262,
      };
    }
    const ps = [];
    for (let i = 0; i < 55; i++) ps.push(spawn(true));

    (function loop() {
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.y -= p.s;
        p.x += p.drift;
        if (p.y < -12 || p.x < -12 || p.x > W + 12) Object.assign(p, spawn(false));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.2832);
        ctx.fillStyle = "hsla(" + p.hue + ", 85%, 72%, " + p.o + ")";
        ctx.fill();
      }
      requestAnimationFrame(loop);
    })();
  }

  // ---- button ripple ----
  document.addEventListener("click", function (e) {
    const b = e.target.closest(".btn");
    if (!b || reduced) return;
    const rect = b.getBoundingClientRect();
    const d = Math.max(rect.width, rect.height) * 2;
    const r = document.createElement("span");
    r.className = "ripple";
    r.style.width = r.style.height = d + "px";
    r.style.left = e.clientX - rect.left - d / 2 + "px";
    r.style.top = e.clientY - rect.top - d / 2 + "px";
    b.appendChild(r);
    setTimeout(function () { r.remove(); }, 700);
  });

  // ---- 3D tilt on company cards ----
  document.addEventListener("mousemove", function (e) {
    if (reduced) return;
    const card = e.target.closest(".company-card");
    document.querySelectorAll(".company-card").forEach(function (c) {
      if (c !== card) c.style.transform = "";
    });
    if (!card) return;
    const r = card.getBoundingClientRect();
    const rx = ((e.clientY - r.top) / r.height - 0.5) * -5;
    const ry = ((e.clientX - r.left) / r.width - 0.5) * 5;
    card.style.transform =
      "perspective(900px) rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) translateY(-4px)";
  });

  // ---- count-up numbers ----
  function countUp(el) {
    if (reduced) return;
    const txt = el.textContent;
    const m = txt.match(/[\d,]+(\.\d+)?/);
    if (!m) return;
    const numStr = m[0];
    const target = parseFloat(numStr.replace(/,/g, ""));
    if (!isFinite(target) || target === 0) return;
    const decimals = numStr.indexOf(".") >= 0 ? 1 : 0;
    const dur = 1300;
    const t0 = performance.now();
    (function frame(t) {
      const k = Math.min(1, (t - t0) / dur);
      const ease = 1 - Math.pow(1 - k, 3);
      const v = target * ease;
      el.textContent = txt.replace(
        numStr,
        decimals ? v.toFixed(1) : Math.round(v).toLocaleString("en-IN")
      );
      if (k < 1) requestAnimationFrame(frame);
    })(t0);
  }

  // ---- confetti burst ----
  function confetti() {
    if (reduced) return;
    const c = document.createElement("canvas");
    c.className = "fx-confetti";
    document.body.appendChild(c);
    const ctx = c.getContext("2d");
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const colors = ["#6c8cff", "#8f6cff", "#34d399", "#fbbf24", "#f87171", "#ffffff"];
    const pieces = [];
    for (let i = 0; i < 140; i++) {
      pieces.push({
        x: c.width / 2 + (Math.random() - 0.5) * c.width * 0.5,
        y: -30 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 5,
        vy: Math.random() * 2.5 + 2,
        rz: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 0.25,
        w: 5 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        col: colors[i % colors.length],
      });
    }
    const t0 = performance.now();
    (function loop(t) {
      ctx.clearRect(0, 0, c.width, c.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045;
        p.rz += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rz);
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (t - t0 < 3200) requestAnimationFrame(loop);
      else c.remove();
    })(t0);
  }

  // ---- staggered reveal + count-up + confetti on results ----
  function resultsFX() {
    const els = document.querySelectorAll("#step-results > *");
    els.forEach(function (el, i) {
      el.classList.remove("in");
      el.classList.add("reveal");
      setTimeout(function () { el.classList.add("in"); }, 90 * i + 60);
    });
    setTimeout(function () {
      document.querySelectorAll("#estimate-summary .stat strong").forEach(countUp);
    }, 250);
    confetti();
  }

  // ---- analysis progress counter ----
  let pctTimer = null;
  function analysisProgress() {
    const el = document.getElementById("analysis-pct");
    if (!el) return;
    let p = 0;
    el.textContent = "0%";
    clearInterval(pctTimer);
    pctTimer = setInterval(function () {
      p += Math.random() * 2.6 + 0.4;
      if (p >= 97) { p = 97; clearInterval(pctTimer); }
      el.textContent = Math.floor(p) + "%";
    }, 110);
  }
  function analysisDone() {
    clearInterval(pctTimer);
    const el = document.getElementById("analysis-pct");
    if (el) el.textContent = "100%";
  }

  document.addEventListener("DOMContentLoaded", initParticles);

  return { resultsFX: resultsFX, analysisProgress: analysisProgress, analysisDone: analysisDone, confetti: confetti };
})();
