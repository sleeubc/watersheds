// Home page hero: three steps of the method at two scales.
(() => {
  const root = document.querySelector("[data-stage]");
  if (!root) return;
  const stage = root.querySelector(".stage");
  const caption = root.querySelector(".caption");
  const steps = ["places", "density", "basins"];
  const text = {
    places: "Each point of light is a cell with shops, restaurants or services: 4.6 million places across the United States.",
    density: "A Gaussian filter smooths the counts. Its width, σ, is the only parameter in the method.",
    basins: { ny: "With a small σ, every peak and its basin is a subcentre.", us: "With a large σ, every peak and its basin is a city." },
  };
  const state = { area: "ny", step: "basins" };
  let timer;

  const image = (area, step) => {
    const id = `${area}-${step}`;
    let im = stage.querySelector(`[data-id="${id}"]`);
    if (!im) {
      im = new Image();
      im.alt = "";
      im.dataset.id = id;
      im.src = `images/${id}.webp`;
      stage.append(im);
    }
    return im;
  };
  const show = () => {
    const im = image(state.area, state.step);
    const swap = () => {
      if (im.dataset.id !== `${state.area}-${state.step}`) return;
      stage.querySelectorAll("img").forEach((x) => x.classList.toggle("on", x === im));
    };
    im.complete ? requestAnimationFrame(swap) : im.addEventListener("load", swap, { once: true });
    root.querySelectorAll("[data-step]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.step === state.step));
    root.querySelectorAll("[data-area]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.area === state.area));
    const t = text[state.step];
    caption.textContent = typeof t === "string" ? t : t[state.area];
  };
  const play = (from) => {
    clearTimeout(timer);
    state.step = steps[from];
    show();
    if (from < 2) timer = setTimeout(() => play(from + 1), 2200);
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    clearTimeout(timer);
    if (b.dataset.step) state.step = b.dataset.step;
    if (b.dataset.area) state.area = b.dataset.area;
    show();
  });

  // Play the three steps once, after the images have arrived.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return show();
  const ready = steps.map((s) => image("ny", s)).map((im) => im.decode().catch(() => {}));
  Promise.all(ready).then(() => play(0));
})();
