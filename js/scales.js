// Method page: the published boundaries around New York at six values of sigma.
document.querySelectorAll("[data-scales]").forEach((root) => {
  const frame = root.querySelector(".frame");
  const input = root.querySelector("input");
  const out = root.querySelector("output");
  // sigma in cells of 100 m, and centres inside the view (printed by tools/make_images.py)
  const scales = [[5, 2747], [10, 711], [20, 186], [40, 48], [80, 6], [114, 3]];
  const image = (i) => {
    const id = String(scales[i][0]).padStart(3, "0");
    let im = frame.querySelector(`[data-id="${id}"]`);
    if (!im) {
      im = new Image();
      im.alt = "";
      im.dataset.id = id;
      im.src = `images/scale-${id}.webp`;
      frame.prepend(im);
    }
    return im;
  };
  const show = () => {
    const i = +input.value;
    const [s, n] = scales[i];
    const im = image(i);
    im.loading = "eager";
    const swap = () => {
      if (+input.value === i) frame.querySelectorAll("img").forEach((x) => x.classList.toggle("on", x === im));
    };
    im.complete ? swap() : im.addEventListener("load", swap, { once: true });
    const label = `σ = ${(s / 10).toFixed(1)} km · ${n.toLocaleString("en-CA")} centres in view`;
    out.textContent = label;
    input.setAttribute("aria-valuetext", label);
  };
  input.hidden = false;
  root.querySelector(".ends").hidden = false;
  input.addEventListener("input", show);
  input.addEventListener("pointerenter", () => scales.forEach((_, i) => image(i)), { once: true });
  if (+input.value !== 1) show();
  else input.setAttribute("aria-valuetext", out.textContent);
});
