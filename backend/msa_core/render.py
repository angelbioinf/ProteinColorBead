"""Matplotlib publication renderer implementing the reference Venn symbol geometry."""
import io
import math
import threading
from collections import defaultdict
from functools import lru_cache

import matplotlib

matplotlib.use("Agg")
import numpy as np  # noqa: E402
from matplotlib.backends.backend_pdf import PdfPages  # noqa: E402
from matplotlib.collections import LineCollection, PathCollection, PolyCollection  # noqa: E402
from matplotlib.figure import Figure  # noqa: E402
from matplotlib.font_manager import FontProperties  # noqa: E402
from matplotlib.patches import PathPatch  # noqa: E402
from matplotlib.path import Path  # noqa: E402
from matplotlib.textpath import TextPath  # noqa: E402

from .composition import (  # noqa: E402
    BAR_GAP_FRACTION, CATEGORIES, CORNER_FRACTION, OTHER_FILL, color_map, letter_color, split_polar, SEAM_OVERLAP, OUTLINE_COLOR, WHITE_OUTLINE_COLOR, WHITE_OUTLINE_PT, BAR_BORDER_COLOR, BAR_BORDER_PT, column_counts, polar_charge_boundaries, _inset, column_segments, rounded_segment,
)
from .config import MAX_EXPORT_CELLS, MAX_EXPORT_PIXELS  # noqa: E402
from .symbols import (  # noqa: E402
    COLORS, GAP_CHAR, GAP_SYMBOL, LEGEND_ORDER, NEUTRAL_GEOMETRY, PT_PER_UNIT, RESIDUES, UNKNOWN_FONT_COLOR, neutral_residues,
)

LEGEND_ITEM_W = 1.6
LEGEND_ROW_H = 1.7
MEDIA_TYPES = {"png": "image/png", "svg": "image/svg+xml", "pdf": "application/pdf"}

DEFAULT_SETTINGS = {
    "symbol_scale": 1.0, "h_spacing": 0.95, "v_spacing": 1.0, "font_size": 14.0,
    "font_family": "DejaVu Sans", "label_size": 10.0, "show_labels": True,
    "show_numbering": True, "numbering_interval": 10, "numbering_start": 1, "background": "#FFFFFF",
    "transparent": False, "cell_inches": 0.5, "fig_width": None, "fig_height": None,
    "connector_line": "gray", "hidden_colors": [],
    "layout": "continuous", "block_columns": 60, "show_property_track": False,
    "palette": "original", "color_intensity": 100, "color_contrast": 100, "include_barcode_legend": False,
}
# rcParams are process-global and rc_context is not thread-safe; exports run in a thread pool, so serialise them.
_MPL_LOCK = threading.Lock()
TRACK_GAP = 0.25  # Property Barcode: white space between the last row's padding and the barcode (units)
TRACK_H = 1.0  # Property Barcode bar height (units)
TRACK_EXTRA = TRACK_GAP + TRACK_H
TRACK_LABEL = "Property Barcode"
WRAP_GAP = 0.5  # vertical white space between consecutive wrapped blocks (units)
PDF_MAX_PAGE_IN = 200.0  # largest page side supported by common PDF viewers


class RenderError(Exception):
    pass


def _part_path(part):
    """Exact path (cubic Bezier circles/arcs) of a symbol part, centred at the origin."""
    t = part["type"]
    if t == "poly":
        pts = np.asarray(part["points"], dtype=float)
        verts = np.vstack([pts, pts[:1]])
        codes = np.array([Path.MOVETO] + [Path.LINETO] * (len(pts) - 1) + [Path.CLOSEPOLY], dtype=np.uint8)
        return verts, codes
    if t == "circle":
        p = Path.circle((0.0, 0.0), part["r"])
        return p.vertices.copy(), p.codes.copy()
    p = Path.wedge(part["a1"], part["a2"])
    return p.vertices * part["r"], p.codes.copy()


def _geometry(parts):
    return [(*_part_path(p), p["fill"], p["edge"], p["lw"], p["outer_r"], p["miter"]) for p in parts]


GEOMETRY = {aa: _geometry(spec["parts"]) for aa, spec in RESIDUES.items()}
GEOMETRY[GAP_CHAR] = _geometry(GAP_SYMBOL["parts"])
NEUTRAL = {aa: _geometry(parts) for aa, parts in NEUTRAL_GEOMETRY.items()}


def stroke_inset_factor(outer_r, miter, lw_pt, scale):
    """Path scale factor so the VISIBLE outer boundary (incl. a centred stroke) equals outer_r * scale."""
    if not lw_pt:
        return 1.0
    return 1.0 - miter * (lw_pt / PT_PER_UNIT) / 2 / (outer_r * scale)


@lru_cache(maxsize=256)
def _glyph(ch, family):
    prop = FontProperties(family=family)
    tp = TextPath((0, 0), ch, size=1, prop=prop)
    ref = TextPath((0, 0), "lp", size=1, prop=prop).vertices
    v = tp.vertices.copy()
    codes = tp.codes.copy() if tp.codes is not None else np.full(len(v), Path.LINETO, dtype=np.uint8)
    # matplotlib va="center" centres the text box spanning descent..ascent
    cy = (max(v[:, 1].max(), ref[:, 1].max()) + ref[:, 1].min()) / 2
    cx = (v[:, 0].min() + v[:, 0].max()) / 2
    v -= [cx, cy]
    return v, codes


def _font_color(ch, neutral=frozenset()):
    if ch in neutral:
        return COLORS["black"]
    spec = RESIDUES.get(ch)
    return spec["font_color"] if spec else UNKNOWN_FONT_COLOR


CONNECTOR_COLORS = {"gray": "#808080", "black": "#000000"}
CONNECTOR_LINE_PT = 0.5


def _draw_connectors(ax, n, length, hs, vs, mode, lw_k):
    """Thin horizontal line through the symbol centres of each row, drawn behind all symbols."""
    if mode not in CONNECTOR_COLORS or length < 2:
        return
    segs = [[(0.0, (n - 1 - i) * vs), ((length - 1) * hs, (n - 1 - i) * vs)] for i in range(n)]
    lc = LineCollection(segs, colors=CONNECTOR_COLORS[mode], linewidths=CONNECTOR_LINE_PT * lw_k, capstyle="butt", zorder=0.5)
    lc.set_clip_on(False)
    lc.set_in_layout(False)
    ax.add_collection(lc, autolim=False)


def _draw_symbols(ax, groups, scale, lw_k, neutral=frozenset(), cmap=None):
    cmap = cmap or {}
    paths, fcs, ecs, lws = [], [], [], []
    for ch in sorted(groups, key=lambda c: c != GAP_CHAR):
        offs = np.asarray(groups[ch], dtype=float)
        for verts, codes, fc, ec, lw, outer_r, miter in (NEUTRAL[ch] if ch in neutral else GEOMETRY.get(ch, [])):
            lw = lw if ec else 0.0
            f = scale * stroke_inset_factor(outer_r, miter, lw, scale)
            paths.extend(Path(v, codes) for v in verts[None, :, :] * f + offs[:, None, :])
            m = len(offs)
            fcs += [cmap.get(fc, fc)] * m
            ecs += [ec or "none"] * m
            lws += [lw * lw_k] * m
    if paths:
        coll = PathCollection(paths, facecolors=fcs, edgecolors=ecs, linewidths=lws, antialiaseds=True, joinstyle="miter")
        coll.set_clip_on(False)
        coll.set_in_layout(False)
        ax.add_collection(coll, autolim=False)


def _draw_letters(ax, groups, font_units, family, neutral=frozenset(), cmap=None):
    cmap = cmap or {}
    by_color = defaultdict(lambda: ([], []))
    for ch, offs in groups.items():
        if ch == GAP_CHAR:
            continue
        v, codes = _glyph(ch, family)
        offs = np.asarray(offs, dtype=float)
        bucket = by_color[letter_color(ch, _font_color(ch, neutral), cmap)]
        bucket[0].append((v[None, :, :] * font_units + offs[:, None, :]).reshape(-1, 2))
        bucket[1].append(np.tile(codes, len(offs)))
    for color, (vs, cs) in by_color.items():
        patch = PathPatch(Path(np.concatenate(vs), np.concatenate(cs)), facecolor=color, edgecolor="none", lw=0)
        patch.set_clip_on(False)
        patch.set_in_layout(False)
        ax.add_artist(patch)


def _legend_layout(width_units):
    per_row = max(1, int((width_units - 0.6) // LEGEND_ITEM_W))
    items = LEGEND_ORDER + [GAP_CHAR]
    rows = math.ceil(len(items) / per_row)
    return items, per_row, rows, rows * LEGEND_ROW_H + 0.3


def _draw_legend(ax, width_units, height_units, s, k):
    items, per_row, _, _ = _legend_layout(width_units)
    ax.set_xlim(0, width_units)
    ax.set_ylim(0, height_units)
    ax.axis("off")
    groups = defaultdict(list)
    for idx, ch in enumerate(items):
        row, col = divmod(idx, per_row)
        x = 0.3 + (col + 0.5) * LEGEND_ITEM_W
        y = height_units - 0.3 - row * LEGEND_ROW_H - 0.6
        groups[ch].append((x, y))
        name = "Gap" if ch == GAP_CHAR else RESIDUES[ch]["three"]
        ax.text(x, y - 0.72, name, ha="center", va="top", fontsize=6.5 * k, family=s["font_family"], color="#222222")
    _draw_symbols(ax, groups, 1.0, k)
    _draw_letters(ax, groups, s["font_size"] / PT_PER_UNIT, s["font_family"])


def _resolve(settings):
    s = dict(DEFAULT_SETTINGS)
    s.update({k: v for k, v in (settings or {}).items() if v is not None or k in ("fig_width", "fig_height")})
    return s


def render_alignment(ids, seqs, col_offset=0, settings=None, fmt="png", dpi=300):
    s = _resolve(settings)
    n, length = len(seqs), len(seqs[0])
    limit = MAX_EXPORT_CELLS // 2 if fmt == "svg" else MAX_EXPORT_CELLS
    if n * length > limit:
        raise RenderError(
            f"The export region contains {n * length:,} residues; the {fmt.upper()} limit is {limit:,}. "
            "Select a smaller region (rows or positions) and export it separately."
        )
    if s["layout"] == "wrapped":
        return _render_wrapped(ids, seqs, col_offset, s, fmt, dpi)
    hs, vs, scale = s["h_spacing"], s["v_spacing"], s["symbol_scale"]
    pad = max(0.75, 0.65 * scale)
    wu = (length - 1) * hs + 2 * pad
    legend_h = barcode_legend_layout((length - 1) * hs + 2 * pad, s["label_size"])[4] if s["show_property_track"] and s["include_barcode_legend"] else 0
    hu = (n - 1) * vs + 2 * pad + (TRACK_EXTRA if s["show_property_track"] else 0) + legend_h
    total_hu = hu  # figures contain only the alignment (no legend)

    unit_in = s["cell_inches"]
    if s["fig_width"] and s["fig_height"]:
        unit_in = min(s["fig_width"] / wu, s["fig_height"] / total_hu)
    elif s["fig_width"]:
        unit_in = s["fig_width"] / wu
    elif s["fig_height"]:
        unit_in = s["fig_height"] / total_hu
    width_in, height_in = wu * unit_in, total_hu * unit_in
    k = unit_in * 72 / PT_PER_UNIT
    label_pt = s["label_size"] * k

    if fmt == "png":
        label_in = (max(len(i) for i in ids) * 0.62 * label_pt / 72) if s["show_labels"] else 0
        pixels = (width_in + label_in + 0.4) * dpi * (height_in + 0.6) * dpi
        if pixels > MAX_EXPORT_PIXELS:
            raise RenderError(
                f"The PNG would be about {pixels / 1e6:,.0f} megapixels (limit {MAX_EXPORT_PIXELS / 1e6:,.0f}). "
                "Lower the DPI or cell size, export a smaller region, or use SVG/PDF."
            )

    with _MPL_LOCK, matplotlib.rc_context({"svg.fonttype": "none", "pdf.fonttype": 42, "font.family": s["font_family"]}):
        fig = Figure(figsize=(width_in, height_in))
        bg = "none" if s["transparent"] else s["background"]
        fig.patch.set_facecolor(bg)
        ax = fig.add_axes([0, 0, 1, 1])
        ax.set_facecolor(bg)
        ax.set_xlim(-pad, (length - 1) * hs + pad)
        ax.set_ylim(-pad - (TRACK_EXTRA if s["show_property_track"] else 0) - legend_h, (n - 1) * vs + pad)
        for sp in ax.spines.values():
            sp.set_visible(False)

        groups = defaultdict(list)
        for i, seq in enumerate(seqs):
            y = (n - 1 - i) * vs
            for j, ch in enumerate(seq):
                groups[ch].append((j * hs, y))
        _draw_connectors(ax, n, length, hs, vs, s["connector_line"], k)
        neutral = neutral_residues(s["hidden_colors"])
        cmap = color_map(s)
        _draw_symbols(ax, groups, scale, k, neutral, cmap)
        _draw_letters(ax, groups, s["font_size"] / PT_PER_UNIT, s["font_family"], neutral, cmap)
        track = s["show_property_track"]
        if track:
            _draw_property_track(ax, seqs, hs, -pad - TRACK_GAP, k, cmap)
            if s["include_barcode_legend"]:
                _draw_barcode_legend(ax, -pad, -pad - TRACK_EXTRA, wu, s, k, cmap)

        if s["show_labels"]:
            ax.set_yticks([(n - 1 - i) * vs for i in range(n)] + ([-pad - TRACK_GAP - TRACK_H / 2] if track else []))
            ax.set_yticklabels(list(ids) + ([TRACK_LABEL] if track else []), fontsize=label_pt, family=s["font_family"])
            ax.tick_params(axis="y", length=0, pad=4 * k)
        else:
            ax.set_yticks([])
        if s["show_numbering"]:
            step = max(1, int(s["numbering_interval"]))
            first = int(s["numbering_start"]) + col_offset  # displayed label of the first exported column
            cols = [j for j in range(length) if (first + j) % step == 0 or j == 0]
            ax.set_xticks([j * hs for j in cols])
            ax.set_xticklabels([str(first + j) for j in cols], fontsize=label_pt * 0.85, family=s["font_family"])
            ax.xaxis.tick_top()
            ax.tick_params(axis="x", length=3 * k, width=0.5 * k, pad=2 * k)
        else:
            ax.set_xticks([])


        buf = io.BytesIO()
        fig.savefig(buf, format=fmt, dpi=dpi, bbox_inches="tight", pad_inches=0.15,
                    facecolor=bg, transparent=s["transparent"])
    return buf.getvalue()


def _draw_property_track(ax, seqs, hs, y_top, k, cmap=None):
    cmap = cmap or {}
    """One stacked composition bar per column (97% of the column pitch, centred), top-to-bottom in category order (vector shapes).
    No frame or baseline: each whole bar gets a thin black outer contour; white segments also keep a light-grey outline. Each bar's outer corners are
    softly rounded; joins between segments stay straight."""
    plain, plain_c, hatched, outlines, borders, dividers = [], [], [], [], [], []
    bw = hs * (1 - BAR_GAP_FRACTION)
    r = CORNER_FRACTION * min(bw, TRACK_H)
    e = BAR_BORDER_PT / (2 * PT_PER_UNIT)  # half the border stroke, in units: the stroke stays inside the bar's outline
    for j, counts in enumerate(column_counts(seqs)):
        x0, x1 = j * hs - bw / 2, j * hs + bw / 2
        borders.append([(x, y_top - e - d) for x, d in rounded_segment(x0 + e, x1 - e, 0.0, 1.0, TRACK_H - 2 * e, r - e)])
        for f in polar_charge_boundaries(counts):  # one line per polar / ionizable shared boundary, within the contour
            d = f * TRACK_H
            ins = _inset(d, TRACK_H, r)
            dividers.append([(x0 + ins, y_top - d), (x1 - ins, y_top - d)])
        segs = column_segments(counts)
        for i, (f0, f1, color, hatch) in enumerate(segs):
            # Fill extends slightly under the next segment (drawn on top) so anti-aliasing leaves no hairline seams.
            fill_end = f1 if i == len(segs) - 1 else min(1.0, f1 + SEAM_OVERLAP)
            band = rounded_segment(x0, x1, f0, fill_end, TRACK_H, r)
            (hatched if hatch else plain).append([(x, y_top - d) for x, d in band])
            if color == "polar":  # blue band, then its red upper-left half on top (corner-to-corner diagonal)
                plain_c.append(cmap.get(COLORS["blue"], COLORS["blue"]))
                red = split_polar(rounded_segment(x0, x1, f0, f1, TRACK_H, r), x0, x1, f0 * TRACK_H, f1 * TRACK_H)
                plain.append([(x, y_top - d) for x, d in red])
                plain_c.append(cmap.get(COLORS["red"], COLORS["red"]))
            elif not hatch:
                plain_c.append(cmap.get(color, color))
            if color == COLORS["white"]:
                outlines.append([(x, y_top - d) for x, d in rounded_segment(x0, x1, f0, f1, TRACK_H, r)])
    for verts, kw in ((plain, {"facecolors": plain_c, "edgecolors": "none"}),
                      (hatched, {"facecolors": OTHER_FILL, "edgecolors": OUTLINE_COLOR, "hatch": "////", "linewidths": 0}),
                      (outlines, {"facecolors": "none", "edgecolors": WHITE_OUTLINE_COLOR, "linewidths": WHITE_OUTLINE_PT * k}),
                      (dividers, {"facecolors": "none", "edgecolors": BAR_BORDER_COLOR, "linewidths": BAR_BORDER_PT * k, "capstyle": "butt"}),
                      (borders, {"facecolors": "none", "edgecolors": BAR_BORDER_COLOR, "linewidths": BAR_BORDER_PT * k, "joinstyle": "round"})):
        if verts:
            pc = PolyCollection(verts, **kw)
            pc.set_clip_on(False)
            ax.add_collection(pc, autolim=False)


BARCODE_LEGEND = [("hydrophobic", "Hydrophobic"), ("negative", "Negatively ionizable"), ("sulfur", "Sulfur-containing"), ("gap", "Gaps"),
                  ("polar", "Polar uncharged"), ("positive", "Positively ionizable"), ("special", "Glycine / Proline"),
                  ("other", "Other / Non-standard (X, B, Z, U, O, J)")]  # row-major: two rows of four
BARCODE_LEGEND_COLS = 4
HYDROPHOBIC_LEGEND_OUTLINE = "#000000"  # legend swatch only; barcode white segments keep their light-grey outline


def barcode_legend_layout(width_units, label_size):
    """(columns, rows, column x-offsets, row height, total height) of the Property Barcode legend, in figure units."""
    char = 0.55 * label_size / PT_PER_UNIT
    cols = BARCODE_LEGEND_COLS
    widths = [0.85 + max(len(t) for _, t in BARCODE_LEGEND[c::cols]) * char + 0.8 for c in range(cols)]
    col_x = [sum(widths[:c]) for c in range(cols)]
    rows = math.ceil(len(BARCODE_LEGEND) / cols)
    row_h = max(0.9, 1.8 * label_size / PT_PER_UNIT)
    return cols, rows, col_x, row_h, 0.6 + rows * row_h


def _draw_barcode_legend(ax, x_left, y_top, width_units, s, k, cmap):
    """Swatches drawn with the barcode's own fills, diagonal split, outline and hatch, followed by their labels."""
    cols, _, col_x, row_h, _ = barcode_legend_layout(width_units, s["label_size"])
    fills = {key: f for key, _, _, f in CATEGORIES}
    sw = 0.6
    plain, plain_c, hatched, outlines = [], [], [], []
    for i, (key, label) in enumerate(BARCODE_LEGEND):
        x = x_left + col_x[i % cols]
        yc = y_top - 0.6 - (i // cols + 0.5) * row_h
        box = [(x, yc + sw / 2), (x + sw, yc + sw / 2), (x + sw, yc - sw / 2), (x, yc - sw / 2)]
        if key == "polar":
            plain += [box, [(x, yc + sw / 2), (x + sw, yc + sw / 2), (x, yc - sw / 2)]]
            plain_c += [cmap.get(COLORS["blue"], COLORS["blue"]), cmap.get(COLORS["red"], COLORS["red"])]
        elif key == "other":
            hatched.append(box)
        else:
            plain.append(box)
            plain_c.append(cmap.get(fills[key][0], fills[key][0]))
            if key == "hydrophobic":
                outlines.append(box)
        ax.text(x + sw + 0.25, yc, label, ha="left", va="center", fontsize=s["label_size"] * k, family=s["font_family"])
    for verts, kw in ((plain, {"facecolors": plain_c, "edgecolors": "none"}),
                      (hatched, {"facecolors": OTHER_FILL, "edgecolors": OUTLINE_COLOR, "hatch": "////", "linewidths": 0}),
                      (outlines, {"facecolors": "none", "edgecolors": HYDROPHOBIC_LEGEND_OUTLINE, "linewidths": WHITE_OUTLINE_PT * k})):
        if verts:
            pc = PolyCollection(verts, **kw)
            pc.set_clip_on(False)
            ax.add_collection(pc, autolim=False)


def wrap_blocks(length, width):
    """Consecutive, non-overlapping 0-based [start, end) column intervals covering the alignment."""
    w = max(1, int(width))
    return [(a, min(a + w, length)) for a in range(0, length, w)]


def wrapped_geometry(n, length, s):
    """Wrapped layout in figure units; mirrored by frontend lib/wrap.js estimateWrapped."""
    pad = max(0.75, 0.65 * s["symbol_scale"])
    bw = min(max(1, int(s["block_columns"])), length)
    header = 1.6 * s["label_size"] / PT_PER_UNIT
    ruler = (0.85 * s["label_size"] * 1.3 + 5) / PT_PER_UNIT if s["show_numbering"] else 0.0
    block_h = header + ruler + (n - 1) * s["v_spacing"] + 2 * pad + (TRACK_EXTRA if s["show_property_track"] else 0)
    return {"pad": pad, "bw": bw, "header": header, "ruler": ruler, "block_h": block_h,
            "wu": (bw - 1) * s["h_spacing"] + 2 * pad}


def _stack_height(g, nblocks):
    return nblocks * g["block_h"] + (nblocks - 1) * WRAP_GAP


def _wrapped_figure(ids, seqs, blocks, first, s, g, unit_in, k, last=True):
    """One figure holding `blocks` stacked vertically, each with its column-range header and repeated identifiers."""
    n = len(seqs)
    hs, vs, pad = s["h_spacing"], s["v_spacing"], g["pad"]
    hu = _stack_height(g, len(blocks))
    legend = last and s["show_property_track"] and s["include_barcode_legend"]  # one legend, after the final block
    legend_top, legend_h = 0.0, barcode_legend_layout(g["wu"], s["label_size"])[4] if legend else 0.0
    label_pt = s["label_size"] * k
    fig = Figure(figsize=(g["wu"] * unit_in, (hu + legend_h) * unit_in))
    bg = "none" if s["transparent"] else s["background"]
    fig.patch.set_facecolor(bg)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_facecolor(bg)
    ax.set_xlim(-pad, (g["bw"] - 1) * hs + pad)
    ax.set_ylim(-legend_h, hu)
    ax.axis("off")
    groups = defaultdict(list)
    segs, ticks = [], []
    for b, (a, e) in enumerate(blocks):
        top = hu - b * (g["block_h"] + WRAP_GAP)
        ruler_y = top - g["header"] - g["ruler"]
        y0 = ruler_y - pad
        ax.text(-pad, top - g["header"] / 2, f"Columns {first + a}\u2013{first + e - 1}", ha="left", va="center",
                fontsize=label_pt, family=s["font_family"], fontweight="bold")
        for i, seq in enumerate(seqs):
            y = y0 - i * vs
            for j, ch in enumerate(seq[a:e]):
                groups[ch].append((j * hs, y))
            if e - a > 1:
                segs.append([(0.0, y), ((e - a - 1) * hs, y)])
            if s["show_labels"]:
                ax.annotate(ids[i], (-pad, y), xytext=(-4 * k, 0), textcoords="offset points", ha="right",
                            va="center_baseline", fontsize=label_pt, family=s["font_family"])
        if s["show_property_track"]:
            y_track = y0 - (n - 1) * vs - pad - TRACK_GAP
            _draw_property_track(ax, [seq[a:e] for seq in seqs], hs, y_track, k, color_map(s))
            if s["show_labels"]:
                ax.annotate(TRACK_LABEL, (-pad, y_track - TRACK_H / 2), xytext=(-4 * k, 0), textcoords="offset points", ha="right",
                            va="center_baseline", fontsize=label_pt, family=s["font_family"])
        if s["show_numbering"]:
            step = max(1, int(s["numbering_interval"]))
            for j in range(e - a):
                if (first + a + j) % step == 0 or j == 0:
                    ticks.append([(j * hs, ruler_y), (j * hs, ruler_y + 3 / PT_PER_UNIT)])
                    ax.text(j * hs, ruler_y + 5 / PT_PER_UNIT, str(first + a + j), ha="center", va="bottom",
                            fontsize=label_pt * 0.85, family=s["font_family"])
    if s["connector_line"] in CONNECTOR_COLORS and segs:
        lc = LineCollection(segs, colors=CONNECTOR_COLORS[s["connector_line"]], linewidths=CONNECTOR_LINE_PT * k, capstyle="butt", zorder=0.5)
        lc.set_clip_on(False)
        ax.add_collection(lc, autolim=False)
    if ticks:
        tc = LineCollection(ticks, colors="#000000", linewidths=0.5 * k, capstyle="butt")
        tc.set_clip_on(False)
        ax.add_collection(tc, autolim=False)
    neutral = neutral_residues(s["hidden_colors"])
    _draw_symbols(ax, groups, s["symbol_scale"], k, neutral, color_map(s))
    _draw_letters(ax, groups, s["font_size"] / PT_PER_UNIT, s["font_family"], neutral, color_map(s))
    if legend:
        _draw_barcode_legend(ax, -pad, legend_top, g["wu"], s, k, color_map(s))
    return fig


def _render_wrapped(ids, seqs, col_offset, s, fmt, dpi):
    n, length = len(seqs), len(seqs[0])
    g = wrapped_geometry(n, length, s)
    blocks = wrap_blocks(length, s["block_columns"])
    hu = _stack_height(g, len(blocks))
    unit_in = s["cell_inches"]
    if s["fig_width"] and s["fig_height"]:
        unit_in = min(s["fig_width"] / g["wu"], s["fig_height"] / hu)
    elif s["fig_width"]:
        unit_in = s["fig_width"] / g["wu"]
    elif s["fig_height"]:
        unit_in = s["fig_height"] / hu
    k = unit_in * 72 / PT_PER_UNIT
    label_in = (max(len(i) for i in ids) * 0.62 * s["label_size"] * k / 72) if s["show_labels"] else 0
    width_in = g["wu"] * unit_in + label_in + 0.4
    if fmt == "png":
        pixels = width_in * dpi * (hu * unit_in + 0.4) * dpi
        if pixels > MAX_EXPORT_PIXELS:
            raise RenderError(
                f"The wrapped PNG would be about {pixels / 1e6:,.0f} megapixels (limit {MAX_EXPORT_PIXELS / 1e6:,.0f}). "
                "Lower the DPI or cell size, change Columns per block, export a smaller region, or use SVG/PDF."
            )
    first = int(s["numbering_start"]) + col_offset
    rc = {"svg.fonttype": "none", "pdf.fonttype": 42, "font.family": s["font_family"]}
    save = {"bbox_inches": "tight", "pad_inches": 0.15, "facecolor": "none" if s["transparent"] else s["background"], "transparent": s["transparent"]}
    buf = io.BytesIO()
    with _MPL_LOCK, matplotlib.rc_context(rc):
        if fmt != "pdf" or hu * unit_in + 0.4 <= PDF_MAX_PAGE_IN:
            _wrapped_figure(ids, seqs, blocks, first, s, g, unit_in, k).savefig(buf, format=fmt, dpi=dpi, **save)
            return buf.getvalue()
        # Multi-page PDF: whole blocks (header + rows) per page, never split; symbols are not shrunk.
        if width_in > PDF_MAX_PAGE_IN:
            raise RenderError(
                f"Each wrapped block is about {width_in:.0f} in wide, beyond the {PDF_MAX_PAGE_IN:.0f} in PDF page limit. "
                "Reduce Columns per block or the cell size, or export SVG."
            )
        per_page = int(((PDF_MAX_PAGE_IN - 0.4) / unit_in + WRAP_GAP) // (g["block_h"] + WRAP_GAP))
        if per_page < 1:
            raise RenderError(
                f"A single wrapped block is about {g['block_h'] * unit_in:.0f} in tall, beyond the {PDF_MAX_PAGE_IN:.0f} in PDF page limit. "
                "Reduce the cell size, export fewer sequences (select rows), or export SVG."
            )
        with PdfPages(buf) as pdf:
            for p in range(0, len(blocks), per_page):
                pdf.savefig(_wrapped_figure(ids, seqs, blocks[p:p + per_page], first, s, g, unit_in, k, p + per_page >= len(blocks)), **save)
    return buf.getvalue()


def render_reference_legend(fmt="png", dpi=200):
    s = _resolve({})
    wu = 11 * LEGEND_ITEM_W + 0.6
    _, _, _, hu = _legend_layout(wu)
    with _MPL_LOCK, matplotlib.rc_context({"svg.fonttype": "none", "pdf.fonttype": 42}):
        fig = Figure(figsize=(wu * 0.5, hu * 0.5))
        fig.patch.set_facecolor("#FFFFFF")
        ax = fig.add_axes([0, 0, 1, 1])
        _draw_legend(ax, wu, hu, s, 1.0)
        buf = io.BytesIO()
        fig.savefig(buf, format=fmt, dpi=dpi, facecolor="#FFFFFF")
    return buf.getvalue()
