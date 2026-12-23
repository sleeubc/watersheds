// Keep the first map visible and load other layers only when requested.
(() => {
  const root = document.querySelector("[data-stage]");
  if (!root) return;
  const stage = root.querySelector(".stage");
  const caption = root.querySelector(".caption");
  const regions = { ny: "New York region", us: "Continental United States" };
  const captions = {
    places: "Each light marks a cell with shops or services. The US data cover 4.6 million places.",
    density: "We smooth the counts in nearby cells. The brighter the area, the higher the density of places.",
    basins: {
      ny: caption.textContent,
      us: "More smoothing merges nearby peaks. Blue lines now separate cities across the continental US."
    }
  };
  let area = "ny", step = "basins";
  const show = async () => {
    const id = `${area}-${step}`;
    let image = stage.querySelector(`[data-id="${id}"]`);
    if (!image) {
      image = new Image();
      image.alt = "";
      image.dataset.id = id;
      image.src = `images/${id}.webp`;
      stage.append(image);
    }
    try {
      await image.decode();
    } catch {
      image.remove();
      if (id === `${area}-${step}`) caption.textContent = "Map unavailable. Choose a layer to try again.";
      return;
    }
    if (id !== `${area}-${step}`) return;
    stage.querySelectorAll("img").forEach(im => im.classList.toggle("on", im === image));
    const text = step === "basins" ? captions.basins[area] : captions[step];
    stage.setAttribute("aria-label", `${regions[area]}. ${text}`);
    caption.textContent = text;
  };
  root.querySelectorAll("[role=group]").forEach(group => {
    group.hidden = false;
    group.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      group.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b === button));
      if (button.dataset.area) area = button.dataset.area;
      if (button.dataset.step) step = button.dataset.step;
      show();
    });
  });
})();
