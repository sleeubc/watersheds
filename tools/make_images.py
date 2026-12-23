#!/usr/bin/env python3
"""Rebuild everything in images/ (needs Pillow).

    python3 tools/make_images.py              # everything
    python3 tools/make_images.py jaccard ...  # only these (scales = the six scale frames)

Sources, none of which live on this branch:
  - the original figures, read from the `main` branch with `git show main:figures/...`
  - city and subcentre boundaries, from the public GeoServer behind the interactive maps
"""
import io
import json
import math
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "images"
GEOSERVER = "https://sanghoon.ca/geoserver"

# web name: (figure on main, max width, crop as fractions left/top/right/bottom or None)
FIGURES = {
    "ny-places": ("slide_intro_maps_2.png", 1920, None),
    "ny-density": ("slide_intro_maps_3.png", 1920, None),
    "ny-basins": ("slide_intro_maps_4.png", 1920, None),
    "us-places": ("slide_intro_maps_7.png", 1920, None),
    "us-density": ("slide_intro_maps_8.png", 1920, None),
    "us-basins": ("slide_intro_maps_9.png", 1920, None),
    "atl-places": ("tm_pois_atl.png", 700, None),
    "atl-density": ("tm_raster_atl_gaussian.png", 700, None),
    "atl-peaks": ("inv_atl_peak.png", 700, None),
    "atl-basins": ("watersheds_atl.png", 700, None),
    "ny-merge-tree": ("nyc_merge_tree.png", 1800, None),
    "jaccard": ("jaccard.png", 1400, None),
    "fit-under-3m": ("scatter_ws_density_zoom.png", 1600, None),
    "us-density-method": ("us_map_den_sig_27_cut_0.012.png", 1800, (0, 0.03, 1, 0.97)),
    "us-watershed-method": ("usa_density_watershed_map.png", 1800, (0, 0.10, 1, 0.92)),
    "business-types": ("avg_npois_combined.png", 2000, None),
    "income-by-size": ("urban_premium_offical_ws_all_sample.png", 1200, None),
    "us-rank-size": ("zipfs_all.png", 1100, None),
    "us-size-distribution": ("watershed_pop_dist.png", 1100, None),
    "world-size-distribution": ("world_city_dist.png", 1800, None),
    "median-city": ("medium_person_city.png", 1600, None),
    "median-city-by-country": ("med_pop_75_20.png", 1600, (0, 0, 1, 0.94)),
    "growth-by-quantile": ("medium_person_avg_growth.png", 1600, None),
    "largest-city-share": ("largest_city_share.png", 1600, (0, 0, 1, 0.94)),
    "relative-size": ("zipf_7520.png", 2400, None),
}

# New York to Philadelphia, drawn from the published boundaries at six scales
VIEW = (-75.4, 39.8, -73.0, 41.3)
SCALES = (5, 10, 20, 40, 80, 114)  # in 100 m cells: 5 = 0.5 km, 114 = 11.4 km
FRAME_W, SUPER = 1500, 2
LAND, LINE, PEAK, SEA = (17, 24, 32), (74, 144, 200), (251, 188, 19), (0, 0, 0)


def save(im, name, quality=82):
    path = OUT / f"{name}.webp"
    im.save(path, "WEBP", quality=quality, method=6)
    print(f"{path.name:32} {im.size[0]}x{im.size[1]}  {path.stat().st_size // 1024} KB")


def flatten(im):
    im = im.convert("RGBA")
    bg = Image.new("RGBA", im.size, "white")
    bg.alpha_composite(im)
    return bg.convert("RGB")


def trim(im, pad=12):
    """Cut the empty white margin off a chart."""
    box = ImageChops.difference(im, Image.new("RGB", im.size, "white")).getbbox()
    return im.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(im.width, box[2] + pad), min(im.height, box[3] + pad)))


def figure(name, src, width, crop):
    raw = subprocess.run(["git", "show", f"main:figures/{src}"], cwd=ROOT, capture_output=True, check=True).stdout
    im = flatten(Image.open(io.BytesIO(raw)))
    if crop:
        w, h = im.size
        im = im.crop((round(crop[0] * w), round(crop[1] * h), round(crop[2] * w), round(crop[3] * h)))
    im = trim(im)
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    save(im, name)


def merc(lon, lat):
    return math.radians(lon), math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def features(layer, view=VIEW):
    x0, y0, x1, y1 = view
    q = urllib.parse.urlencode({
        "service": "WFS", "version": "1.0.0", "request": "GetFeature", "typeName": f"watersheds:{layer}",
        "outputFormat": "application/json", "srsName": "EPSG:4326", "bbox": f"{x0},{y0},{x1},{y1},EPSG:4326"})
    with urllib.request.urlopen(f"{GEOSERVER}/watersheds/ows?{q}", timeout=300) as r:
        return json.load(r)["features"]


def rings(geom):
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    for poly in polys:
        yield from poly


class Map:
    """A Web Mercator canvas for a lon/lat view, drawn at twice the final size."""

    def __init__(self, view, width):
        self.view, self.width = view, width
        (self.x0, self.y0), (self.x1, self.y1) = merc(*view[:2]), merc(*view[2:])
        self.w = width * SUPER
        self.h = round(self.w * (self.y1 - self.y0) / (self.x1 - self.x0))
        self.im = Image.new("RGB", (self.w, self.h), SEA)
        self.draw = ImageDraw.Draw(self.im)

    def px(self, pt):
        x, y = merc(*pt[:2])
        return (x - self.x0) / (self.x1 - self.x0) * self.w, (self.y1 - y) / (self.y1 - self.y0) * self.h

    def polygons(self, layer, fill):
        for f in features(layer, self.view):
            for ring in rings(f["geometry"]):
                self.draw.polygon([self.px(p) for p in ring], fill=fill)

    def outlines(self, layer, width):
        for f in features(layer, self.view):
            for ring in rings(f["geometry"]):
                self.draw.line([self.px(p) for p in ring], fill=LINE, width=width, joint="curve")

    def peaks(self, layer, field, scale, smallest):
        """One dot per centre, with area proportional to `field`. Returns how many are in view."""
        n = 0
        for f in features(layer, self.view):
            lon, lat = f["geometry"]["coordinates"][:2]
            if self.view[0] <= lon <= self.view[2] and self.view[1] <= lat <= self.view[3]:
                n += 1
                x, y = self.px((lon, lat))
                r = max(smallest, math.sqrt(max(0, f["properties"][field] or 0)) * scale) * SUPER
                self.draw.ellipse((x - r, y - r, x + r, y + r), fill=PEAK)
        return n

    def save(self, name):
        save(self.im.resize((self.width, self.h // SUPER), Image.LANCZOS), name, 80)


def scale_frames():
    base = Map(VIEW, FRAME_W)
    base.polygons("cbsa", LAND)
    counts = {}
    for s in SCALES:
        m = Map(VIEW, FRAME_W)
        m.im.paste(base.im)
        m.outlines(f"cont_us_bndrys_r100_s{s}.0", 3 if s < 20 else 5)
        counts[s] = m.peaks(f"cont_us_peaks_r100_s{s}.0", "n_pois", 0.085, 2.4)
        m.save(f"scale-{s:03d}")
    print("centres in view:", counts)


def world_map():
    m = Map((107.0, 21.5, 146.5, 42.5), 1500)
    m.outlines("bndry_2020_sigma9_res1000", 2)
    m.peaks("prpt_2020_sigma9_res1000", "pop", 0.0021, 0.8)
    m.save("world-map")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    only = set(sys.argv[1:])
    for name, (src, width, crop) in FIGURES.items():
        if not only or name in only:
            figure(name, src, width, crop)
    if not only or "scales" in only:
        scale_frames()
    if not only or "world-map" in only:
        world_map()
