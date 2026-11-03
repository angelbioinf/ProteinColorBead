# Dev validation (requires: pip install pymupdf cairosvg). Run: python tests/validate_split_angle.py
import io, sys, numpy as np, pymupdf as fitz, cairosvg
sys.path.insert(0, "/app/backend")
from PIL import Image
from msa_core.render import render_alignment
S = {"show_labels": False, "show_numbering": False, "include_legend": False, "transparent": False,
     "background": "#FFFFFF", "cell_inches": 1.5, "font_size": 0.001, "h_spacing": 1.5}

def raster(fmt, dpi, scale):
    b = render_alignment(["x"], ["YQNST"], 0, dict(S, symbol_scale=scale, h_spacing=1.3 * scale + 0.3), fmt, dpi)
    if fmt == "png":
        return np.asarray(Image.open(io.BytesIO(b)).convert("RGB")).astype(int)
    if fmt == "pdf":
        pix = fitz.open(stream=b, filetype="pdf")[0].get_pixmap(dpi=dpi)
        return np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.w, pix.n)[:, :, :3].astype(int)
    png = cairosvg.svg2png(bytestring=b, scale=dpi / 72)
    return np.asarray(Image.open(io.BytesIO(png)).convert("RGB")).astype(int)

def split_line(img, x0, x1):
    sub = img[:, x0:x1]
    red = (sub[:, :, 0] > 200) & (sub[:, :, 1] < 60) & (sub[:, :, 2] < 60)
    blue = (sub[:, :, 2] > 200) & (sub[:, :, 0] < 60) & (sub[:, :, 1] < 60)
    ry, rx = np.nonzero(red); by, bx = np.nonzero(blue)
    # boundary pixels: red pixels with a blue neighbour -> fit line by PCA
    nb = np.zeros_like(red)
    for dy, dx in [(0, 1), (1, 0), (0, -1), (-1, 0)]:
        nb |= np.roll(np.roll(blue, dy, 0), dx, 1)
    yy, xx = np.nonzero(red & nb)
    pts = np.column_stack([xx, -yy]).astype(float); pts -= pts.mean(0)
    v = np.linalg.svd(pts, full_matrices=False)[2][0]
    ang = np.degrees(np.arctan2(v[1], v[0])) % 180
    red_side = np.degrees(np.arctan2(-(ry.mean() - by.mean()), rx.mean() - bx.mean()))
    return ang, red_side, len(rx) / (len(rx) + len(bx))

for fmt, dpi, scale in [("png", 300, 1.0), ("png", 600, 1.0), ("png", 300, 1.7), ("svg", 300, 1.0), ("pdf", 300, 1.0), ("pdf", 600, 1.7)]:
    img = raster(fmt, dpi, scale)
    cols = np.nonzero(((img[:, :, 0] > 200) & (img[:, :, 2] < 60)).any(0) | ((img[:, :, 2] > 200) & (img[:, :, 0] < 60)).any(0))[0]
    groups = np.split(cols, np.nonzero(np.diff(cols) > 3)[0] + 1)
    res = [split_line(img, g[0] - 2, g[-1] + 3) for g in groups]
    names = "YQNST"
    print(f"{fmt.upper()} {dpi}dpi scale {scale}: " + "  ".join(f"{n}: line {a:.2f}° red-side {r:.0f}° red-area {f:.3f}" for n, (a, r, f) in zip(names, res)))
