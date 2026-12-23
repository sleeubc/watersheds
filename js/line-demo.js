// A one-dimensional city: made-up places along a line, smoothed with a Gaussian of width sigma.
// data-demo="watershed": slider sets sigma, switch inverts the surface.
// data-demo="threshold": slider sets a density threshold on a fixed surface.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const W = 760, H = 330, L = 14, R = 14, TOP = 34, BASE = 262, TICKS = 288;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Places: evenly spaced quantiles of six small clusters, so the picture never changes between visits.
  // Each group is [number of places, mean, standard deviation]. Counts sum to 150.
  const clusters = [[32, 12, 1.6], [34, 20, 2.0], [29, 33, 1.9], [28, 40, 2.1], [15, 70, 2.2], [12, 79, 2.6]];
  const erf = (x) => {
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return x < 0 ? -y : y;
  };
  const quantile = (p) => {
    let a = -6, b = 6;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; 0.5 * (1 + erf(m / Math.SQRT2)) < p ? (a = m) : (b = m); }
    return (a + b) / 2;
  };
  const places = clusters.flatMap(([n, m, s]) => {
    return Array.from({ length: n }, (_, i) => m + s * quantile((i + 0.5) / n));
  });

  const STEP = 0.2, N = 501;
  const xs = Array.from({ length: N }, (_, i) => i * STEP);
  const surface = (s) => {
    const g = xs.map((x) => places.reduce((a, p) => a + Math.exp(-((x - p) ** 2) / (2 * s * s)), 0));
    const max = Math.max(...g);
    return g.map((v) => v / max);
  };
  const features = (g) => {
    const peaks = [];
    for (let i = 0; i < N; i++) if ((i === 0 || g[i] > g[i - 1]) && (i === N - 1 || g[i] >= g[i + 1]) && g[i] > 0.004) peaks.push(i);
    const edges = [];
    for (let k = 0; k + 1 < peaks.length; k++) {
      let m = peaks[k];
      for (let i = peaks[k]; i <= peaks[k + 1]; i++) if (g[i] < g[m]) m = i;
      edges.push(m);
    }
    return { peaks, edges };
  };
  const px = (i) => L + (i / (N - 1)) * (W - L - R);
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.append(e);
    return e;
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const FILL = ["#bcd9f0", "#dcebf7"];

  document.querySelectorAll("[data-demo]").forEach((root) => {
    const mode = root.dataset.demo;
    const svg = root.querySelector("svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const input = root.querySelector("input");
    const out = root.querySelector("output");
    const readout = root.querySelector(".readout");
    let flip = 0; // 0 = density surface, 1 = inverted
    let drops = [];
    let sigma, g;

    const draw = () => {
      svg.replaceChildren();
      const s = mode === "threshold" ? 4.2 : +(1.2 * (17 / 1.2) ** (input.value / 100)).toFixed(1);
      // Moving the threshold or inverting a curve leaves the density unchanged.
      if (s !== sigma) {
        sigma = s;
        g = surface(s);
      }
      const py = (v) => { const up = BASE - v * (BASE - TOP); return up + flip * (TOP + BASE - 2 * up); };
      const curve = (a, b) => { let d = ""; for (let i = a; i <= b; i++) d += `${d ? "L" : "M"}${px(i).toFixed(1)},${py(g[i]).toFixed(1)}`; return d; };
      const { peaks, edges } = features(g);
      const floor = BASE + 6;

      if (mode === "watershed") {
        const cuts = [0, ...edges, N - 1];
        peaks.forEach((_, k) => el("path", { d: `${curve(cuts[k], cuts[k + 1])}L${px(cuts[k + 1])},${floor}L${px(cuts[k])},${floor}Z`, fill: FILL[k % 2] }, svg));
        edges.forEach((i) => el("line", { x1: px(i), x2: px(i), y1: TOP - 14, y2: TICKS + 9, stroke: "#4a90c8", "stroke-width": 1.5 }, svg));
        places.forEach((p) => el("line", { x1: px(p / STEP), x2: px(p / STEP), y1: TICKS - 7, y2: TICKS + 7, stroke: "#101a23", "stroke-opacity": 0.45, "stroke-width": 1.4 }, svg));
        el("path", { d: curve(0, N - 1), fill: "none", stroke: "#101a23", "stroke-width": 2, "stroke-linejoin": "round" }, svg);
        drops.forEach((i) => el("circle", { cx: px(i), cy: py(g[Math.round(i)]) - 5, r: 3.6, fill: "#1d6299" }, svg));
        peaks.forEach((i) => el("circle", { cx: px(i), cy: py(g[i]), r: 7, fill: "#fbbc13", stroke: "#101a23", "stroke-width": 1.5 }, svg));
        el("text", { x: W - R, y: 16, "text-anchor": "end", "font-size": 15 }, svg).textContent = flip > 0.5 ? "Inverted density" : "Density";
        if (out.textContent !== s.toFixed(1)) out.textContent = s.toFixed(1);
        input.setAttribute("aria-valuetext", `sigma ${s.toFixed(1)}, ${plural(peaks.length, "centre")}`);
        const message = peaks.length === 1
          ? "One centre remains. Every place on the line belongs to a single city."
          : `${plural(peaks.length, "centre")}, each with its own ${flip > 0.5 ? "basin" : "mountain"}. ` +
            (peaks.length > 3 ? "Raise σ and neighbouring peaks merge." : "Lower σ and the subcentres inside each one reappear.");
        if (readout.textContent !== message) readout.textContent = message;
      } else {
        const t = input.value / 100;
        const runs = [];
        for (let i = 0; i < N; i++) if (g[i] >= t) (i && g[i - 1] >= t ? runs[runs.length - 1].push(i) : runs.push([i]));
        el("path", { d: `${curve(0, N - 1)}L${px(N - 1)},${floor}L${px(0)},${floor}Z`, fill: "#eef2f5" }, svg);
        runs.forEach((r) => el("path", { d: `${curve(r[0], r[r.length - 1])}L${px(r[r.length - 1])},${floor}L${px(r[0])},${floor}Z`, fill: FILL[0] }, svg));
        places.forEach((p) => el("line", { x1: px(p / STEP), x2: px(p / STEP), y1: TICKS - 7, y2: TICKS + 7, stroke: "#101a23", "stroke-opacity": 0.45, "stroke-width": 1.4 }, svg));
        el("path", { d: curve(0, N - 1), fill: "none", stroke: "#101a23", "stroke-width": 2 }, svg);
        el("line", { x1: L, x2: W - R, y1: py(t), y2: py(t), stroke: "#52616e", "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg);
        el("text", { x: W - R, y: py(t) - 7, "text-anchor": "end", "font-size": 15 }, svg).textContent = "Threshold";
        peaks.forEach((i, k) => el("text", { x: px(i), y: py(g[i]) - 9, "text-anchor": "middle", "font-size": 17, "font-weight": 600, style: "fill:#101a23" }, svg).textContent = "ABC"[k]);
        const found = runs.map((r) => peaks.map((p, k) => (p >= r[0] && p <= r[r.length - 1] ? "ABC"[k] : "")).join("")).filter(Boolean);
        const missed = peaks.map((p, k) => (g[p] < t ? "ABC"[k] : "")).filter(Boolean);
        out.textContent = t.toFixed(2);
        const joined = found.filter((f) => f.length > 1).map((f) => f.split("").join(" and "));
        const msg = [plural(found.length, "cluster") + " found."];
        if (joined.length) msg.push(`${joined.join("; ")} are joined into one.`);
        if (missed.length) msg.push(`${missed.join(" and ")} ${missed.length > 1 ? "are" : "is"} missed.`);
        readout.textContent = msg.join(" ");
        input.setAttribute("aria-valuetext", `threshold ${t.toFixed(2)}. ${readout.textContent}`);
      }
      return g;
    };

    let raf;
    const animate = (to) => {
      cancelAnimationFrame(raf);
      drops = [];
      if (calm) { flip = to; draw(); return; }
      const from = flip, t0 = performance.now();
      const turn = (now) => {
        const k = Math.min(1, (now - t0) / 650);
        flip = from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
        draw();
        if (k < 1) raf = requestAnimationFrame(turn);
        else if (to === 1) { drops = Array.from({ length: 26 }, (_, i) => 10 + i * 19.2); raf = requestAnimationFrame(rain); }
      };
      // Water on the inverted surface runs towards higher density, and stops at a pour point.
      const rain = () => {
        const g = draw();
        const { peaks, edges } = features(g);
        let moving = false;
        drops = drops.map((d) => {
          const goal = peaks[edges.filter((e) => e < d).length];
          if (Math.abs(goal - d) < 2) return goal;
          moving = true;
          return d + Math.sign(goal - d) * Math.max(0.5, Math.min(2.2, Math.abs(goal - d) * 0.06));
        });
        if (moving) raf = requestAnimationFrame(rain);
        else { drops = []; draw(); }
      };
      raf = requestAnimationFrame(turn);
    };

    input.addEventListener("input", () => { if (drops.length) { cancelAnimationFrame(raf); drops = []; } draw(); });
    root.querySelectorAll("[data-flip]").forEach((b) => b.addEventListener("click", () => {
      root.querySelectorAll("[data-flip]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      animate(+b.dataset.flip);
    }));
    draw();
    root.hidden = false;
  });
})();
