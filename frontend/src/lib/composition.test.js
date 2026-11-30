import fixture from "./__fixtures__/property_track_cases.json";
import { CORNER_FRACTION, NCAT, TRACK_CATEGORIES, chromaticColors, colorMap, letterColor, roundedSegment, splitPolar, categoryOf, columnCounts, columnSegments, columnStats, formatPct, updateCounts } from "./composition";
import { emptyHistory, initWorking, moveBlock, moveRows, pushHistory, redo, undo } from "./alignmentEditor";
import { DEFAULT_SETTINGS, estimateFigure } from "./settings";
import { estimateWrapped } from "./wrap";
import { hitTest, viewerLayout } from "../components/msa/viewerDraw";
import { hitTestWrapped, wrappedLayout } from "../components/msa/viewerWrapped";

const mk = (seqs) => initWorking({ ids: seqs.map((_, i) => `s${i + 1}`), sequences: seqs, num_sequences: seqs.length, length: seqs[0].length });
const col = (counts, c) => Array.from(counts.slice(c * NCAT, (c + 1) * NCAT));

describe("classification", () => {
  test("all 20 amino acids belong to exactly one category", () => {
    const expected = { hydrophobic: "AVILF", negative: "DE", positive: "KRH", sulfur: "CM", polar: "NQSTYW", special: "PG" };
    for (const [key, members] of Object.entries(expected)) for (const aa of members) expect(categoryOf(aa)).toBe(key);
    expect(Object.values(expected).join("").split("").sort().join("")).toBe("ACDEFGHIKLMNPQRSTVWY");
  });
  test("gaps and non-standard residues are separate categories", () => {
    expect(categoryOf("-")).toBe("gap");
    for (const ch of "XBZUO*é") expect(categoryOf(ch)).toBe("other");
  });
  test("category order and colours", () => {
    expect(TRACK_CATEGORIES.map((c) => c.key)).toEqual(["hydrophobic", "negative", "positive", "sulfur", "polar", "special", "gap", "other"]);
    expect(TRACK_CATEGORIES[4].fills).toEqual(["#FF0000", "#0000FF"]);
  });
});

describe("known columns (shared with the backend tests)", () => {
  test.each(fixture.cases.map((c) => [c.name, c]))("%s", (_, c) => {
    const seqs = c.column.split("");
    const counts = columnCounts(seqs, 1);
    expect(col(counts, 0)).toEqual(c.counts);
    expect(columnStats(counts, 0, seqs.length).map((s) => s.pct)).toEqual(c.pct);
    const segs = columnSegments(counts, 0, seqs.length);
    expect(segs[0].f0).toBe(0);
    expect(segs[segs.length - 1].f1).toBe(1);
    segs.slice(1).forEach((s, i) => expect(s.f0).toBe(segs[i].f1));
    if (c.segments) expect(segs.map((s) => [+s.f0.toFixed(10), +s.f1.toFixed(10), s.color])).toEqual(c.segments);
  });
  test("one polar residue among ten: 10% in the tooltip, one diagonal segment at the top of the bar", () => {
    const counts = columnCounts("NAAAAAAAAA".split(""), 1);
    expect(columnStats(counts, 0, 10)[4]).toMatchObject({ key: "polar", count: 1, pct: "10%" });
    const segs = columnSegments(counts, 0, 10);
    expect(segs.map((s) => s.color)).toEqual(["polar", "#FFFFFF"]);
    expect(segs[0].f1).toBeCloseTo(0.1, 12);
  });
  test.each(fixture.ordering_cases.map((c) => [c.name, c]))("ascending order: %s", (_, c) => {
    const seqs = c.column.split("");
    const counts = columnCounts(seqs, 1);
    const keyOf = (sg) => TRACK_CATEGORIES.find((cat) => (cat.fills.length === 2 ? "polar" : cat.fills[0]) === sg.color && !!cat.hatch === sg.hatch).key;
    expect(columnSegments(counts, 0, seqs.length).map(keyOf)).toEqual(c.expected_keys);
  });
  test("diagonal polar split: equal areas, red upper-left", () => {
    const area = (p) => Math.abs(p.reduce((a, [x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length]; return a + x0 * y1 - x1 * y0; }, 0)) / 2;
    for (const [f0, f1] of [[0, 0.05], [0.2, 0.3], [0.25, 0.75], [0, 1]]) {
      const band = [[0, f0], [1, f0], [1, f1], [0, f1]];
      const red = splitPolar(band, 0, 1, f0, f1);
      expect(area(red)).toBeCloseTo(area(band) / 2, 12);
      expect(red).toContainEqual([0, f0]);
    }
  });
  test("colour settings: Original 100/100 is the identity; transforms match the backend", () => {
    expect(chromaticColors()).toEqual({ red: "#FF0000", blue: "#0000FF", yellow: "#FFFF00" });
    expect(Object.entries(colorMap({ palette: "original" })).every(([k, v]) => k === v)).toBe(true);
    expect(chromaticColors("pastel", 50, 120)).toEqual({ red: "#FFC9C9", blue: "#C9DDFF", yellow: "#FFFFC9" });
    expect(chromaticColors("high_contrast", 100, 130).blue).toBe("#0018DE");
    expect(letterColor("K", "#FFFFFF", colorMap({ palette: "pastel" }))).toBe("#000000");
    expect(letterColor("G", "#FFFFFF", colorMap({ palette: "pastel" }))).toBe("#FFFFFF");
    expect(letterColor("K", "#FFFFFF", colorMap({ palette: "original" }))).toBe("#FFFFFF");
  });
  test("percent formatting", () => {
    expect([formatPct(1, 3), formatPct(2, 3), formatPct(1, 8), formatPct(0, 0)]).toEqual(["33.3%", "66.7%", "12.5%", "0%"]);
  });
});

describe("updates with the alignment editor", () => {
  const al = mk(["AC-DE-", "-KLM-N", "GG--PP", "Y-W-X-"]);
  const full = (a) => Array.from(columnCounts(a.sequences, a.length));
  test("residue drag updates only the affected columns, identical to a full recount", () => {
    const next = moveBlock(al, { r0: 0, r1: 0, c0: 1, c1: 1 }, 1);
    const inc = updateCounts(columnCounts(al.sequences, al.length), al, next);
    expect(Array.from(inc)).toEqual(full(next));
    expect(col(inc, 1)[6]).toBe(2);
    expect(col(inc, 2)[3]).toBe(1);
  });
  test("block movement and multi-row block movement", () => {
    const moves = [moveBlock(al, { r0: 1, r1: 1, c0: 1, c1: 3 }, 1), moveBlock(al, { r0: 0, r1: 1, c0: 3, c1: 4 }, 1), moveBlock(al, { r0: 2, r1: 3, c0: 4, c1: 5 }, -1)];
    const valid = moves.filter(Boolean);
    expect(valid.length).toBe(3);
    for (const next of valid) expect(Array.from(updateCounts(columnCounts(al.sequences, al.length), al, next))).toEqual(full(next));
  });
  test("vertical row reordering never changes the composition", () => {
    const next = moveRows(al, [0, 3], 1);
    expect(Array.from(updateCounts(columnCounts(al.sequences, al.length), al, next))).toEqual(full(al));
  });
  test("undo, redo and restore return the exact counts", () => {
    const next = moveBlock(al, { r0: 0, r1: 0, c0: 3, c1: 4 }, 1);
    const h = pushHistory(emptyHistory(), al);
    const u = undo(h, next);
    expect(full(u.state)).toEqual(full(al));
    expect(full(redo(u.history, u.state).state)).toEqual(full(next));
    expect(full(mk(["AC-DE-", "-KLM-N", "GG--PP", "Y-W-X-"]))).toEqual(full(al));
  });
  test("unchanged alignment returns the same counts object (no recomputation)", () => {
    const base = columnCounts(al.sequences, al.length);
    expect(updateCounts(base, al, al)).toBe(base);
  });
  test("large alignment incremental update stays fast", () => {
    const big = mk(Array.from({ length: 300 }, (_, i) => ("ACDEFGHIKLMNPQRSTVWY--".repeat(100)).slice(i % 7, i % 7 + 2000)));
    const base = columnCounts(big.sequences, big.length);
    const next = moveBlock(big, { r0: 5, r1: 5, c0: 14, c1: 14 }, 1);
    expect(next).not.toBeNull();
    const t = Date.now();
    for (let i = 0; i < 50; i++) updateCounts(base, big, next);
    expect(Date.now() - t).toBeLessThan(1000);
    expect(Array.from(updateCounts(base, big, next))).toEqual(Array.from(columnCounts(next.sequences, next.length)));
  });
});

describe("layout and coordinates", () => {
  const al = mk(["ACDEFGHIKL", "-CDE--HIK-", "MNPQRSTVWY"]);
  const S = { ...DEFAULT_SETTINGS, show_labels: false, show_property_track: true };
  test("track adds height only when enabled", () => {
    const off = viewerLayout(al, { ...S, show_property_track: false }, 1);
    const on = viewerLayout(al, S, 1);
    expect(off.trackH).toBe(0);
    expect(on.contentH - off.contentH).toBe(on.trackGap + on.trackH);
    expect(estimateFigure(3, 10, { ...S, include_barcode_legend: false }).height - estimateFigure(3, 10, { ...S, show_property_track: false }).height).toBeCloseTo(1.25 * S.cell_inches, 9);
    expect(estimateWrapped(3, 10, { ...S, block_columns: 5 }).height).toBeGreaterThan(estimateWrapped(3, 10, { ...S, block_columns: 5, show_property_track: false }).height);
  });
  test("continuous: track bars map to their columns at any scroll and zoom", () => {
    for (const zoom of [0.5, 1, 2]) {
      const L = viewerLayout(al, S, zoom);
      const y = L.rulerH + 3 * L.cellH + L.trackGap + L.trackH / 2;
      for (const sx of [0, 13]) for (let c = 0; c < 10; c++) {
        const x = L.labelW + (c + 0.5) * L.cellW - sx;
        if (x < 0) continue;
        expect(hitTest(L, al, x, y, sx, 0)).toMatchObject({ zone: "track", c });
      }
    }
  });
  test("wrapped: a track beneath every block with original column numbers", () => {
    const L = wrappedLayout(viewerLayout(al, S, 1), al, { ...S, layout: "wrapped", block_columns: 5 });
    for (let b = 0; b < 2; b++) for (let cb = 0; cb < 5; cb++) {
      const y = b * L.blockH + L.gridTop + 3 * L.cellH + L.trackGap + L.trackH / 2;
      expect(hitTestWrapped(L, al, L.labelW + (cb + 0.5) * L.cellW, y, 0, 0)).toMatchObject({ zone: "track", b, c: b * 5 + cb });
    }
    expect(hitTestWrapped(L, al, L.labelW + 5, L.gridTop + 2 * L.cellH + 5, 0, 0)).toMatchObject({ zone: "grid", inside: true, r: 2 });
  });
});

describe("track outline and rounded corners", () => {
  const { drawTrack } = require("../components/msa/propertyTrack");
  const mockCtx = () => {
    const log = { fills: 0, strokes: [], strokeRects: [] };
    let path = [];
    let shapes = [];
    return {
      log,
      beginPath: () => { path = []; shapes = []; },
      moveTo: (x, y) => { path = [[x, y]]; shapes.push(path); },
      lineTo: (x, y) => path.push([x, y]),
      closePath: () => {},
      fill: () => (log.fills += 1),
      stroke() { log.strokes.push({ color: this.strokeStyle, width: this.lineWidth, shapes }); },
      strokeRect: (...a) => log.strokeRects.push(a),
    };
  };
  test("only white hydrophobic segments get the grey outline; each whole bar gets one black contour; no frame", () => {
    const counts = columnCounts(["AD", "AK", "-G", "NN"], 2); // col 0: 2 white of 4; col 1: no white
    const ctx = mockCtx();
    drawTrack(ctx, { counts, n: 4, first: 0, last: 1, X: (c) => 10 + c * 20, y: 100, cellW: 20, trackH: 40, u: 72 });
    expect(ctx.log.strokes).toHaveLength(3);
    const [s, dividers, border] = ctx.log.strokes;
    expect(dividers.shapes).toEqual([[[20.3, 120], [39.7, 120]]]); // col 1 stacks D, K, N, G: one positive / polar boundary
    expect(border.color).toBe("#000000");
    expect(border.width).toBeCloseTo((0.35 / 36) * 72, 9); // 0.35 pt at reference scale, scales with zoom
    expect(border.shapes).toHaveLength(2); // one contour per column bar, none per segment
    border.shapes.forEach((pts, c) => {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const bw = 20 * 0.97, half = border.width / 2;
      // stroke centre is inset by half its width: the outer edge of the stroke lies exactly on the bar outline
      expect(Math.min(...xs) - half).toBeCloseTo(10 + c * 20 - bw / 2, 9);
      expect(Math.max(...xs) + half).toBeCloseTo(10 + c * 20 + bw / 2, 9);
      expect(Math.min(...ys) - half).toBeCloseTo(100, 9);
      expect(Math.max(...ys) + half).toBeCloseTo(140, 9);
    });
    expect(s.color).toBe("#D9D9D9");
    expect(s.width).toBeCloseTo(0.5, 9);
    expect(s.shapes).toHaveLength(1);
    const ys = s.shapes[0].map((p) => p[1]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([120, 140]); // the 50% white band, at the bottom (most abundant)
    expect(ctx.log.strokeRects).toHaveLength(0);
  });
  test("geometry matches the backend fixture vertex by vertex", () => {
    for (const { args, points } of fixture.rounded_segments) {
      const got = roundedSegment(...args);
      expect(got).toHaveLength(points.length);
      got.forEach(([x, d], i) => {
        expect(x).toBeCloseTo(points[i][0], 8);
        expect(d).toBeCloseTo(points[i][1], 8);
      });
    }
  });
  test("outer corners rounded, inner bands straight and flush", () => {
    const r = CORNER_FRACTION;
    const top = roundedSegment(0, 1, 0, 1, 1, r).filter(([, d]) => d === 0).map(([x]) => x);
    expect(Math.min(...top)).toBeCloseTo(r, 12);
    expect(roundedSegment(0, 1, 0.3, 0.6, 1, r)).toEqual([[0, 0.3], [0, 0.6], [1, 0.6], [1, 0.3]]);
  });
  test("viewer bar uses the same radius rule as the export", () => {
    const ctx = mockCtx();
    const counts = columnCounts(["K"], 1);
    const shapes = [];
    ctx.moveTo = (x, y) => shapes.push([[x, y]]);
    ctx.lineTo = (x, y) => shapes[shapes.length - 1].push([x, y]);
    drawTrack(ctx, { counts, n: 1, first: 0, last: 0, X: () => 50, y: 0, cellW: 36, trackH: 36, u: 36 });
    const xsTop = shapes[0].filter(([, y]) => y === 0).map(([x]) => x);
    const bw = 36 * 0.97;
    expect(Math.min(...xsTop)).toBeCloseTo(50 - bw / 2 + 0.12 * bw, 9);
  });
  test("bars are 97% of the pitch, centred, with a uniform 3% gap; hover outline follows the bar", () => {
    const ctx = mockCtx();
    const shapes = [];
    ctx.moveTo = (x, y) => shapes.push([[x, y]]);
    ctx.lineTo = (x, y) => shapes[shapes.length - 1].push([x, y]);
    const strokes = [];
    ctx.stroke = () => strokes.push(shapes.length);
    ctx.strokeRect = () => { throw new Error("no square hover box"); };
    drawTrack(ctx, { counts: columnCounts(["KK"], 2), n: 1, first: 0, last: 1, X: (c) => 18 + c * 36, y: 0, cellW: 36, trackH: 36, u: 36, hoverC: 1 });
    const spans = shapes.map((p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))]);
    expect(spans[0][1] - spans[0][0]).toBeCloseTo(34.92, 9);
    expect((spans[0][0] + spans[0][1]) / 2).toBeCloseTo(18, 9);
    expect(spans[1][0] - spans[0][1]).toBeCloseTo(1.08, 9);
    expect(spans[spans.length - 1]).toEqual(spans[1]); // hover outline = rounded bar of column 1
  });
});

describe("polar / ionizable dividing lines", () => {
  const { polarChargeBoundaries } = require("./composition");
  const { drawTrack } = require("../components/msa/propertyTrack");
  const mockCtx = () => {
    const log = { strokes: [] };
    let path = [], shapes = [];
    return {
      log, beginPath: () => { path = []; shapes = []; }, moveTo: (x, y) => { path = [[x, y]]; shapes.push(path); },
      lineTo: (x, y) => path.push([x, y]), closePath: () => {}, fill: () => {}, strokeRect: () => {},
      stroke() { log.strokes.push({ color: this.strokeStyle, width: this.lineWidth, shapes }); },
    };
  };
  const one = (col) => [columnCounts(col.split(""), 1), col.length];
  test.each([
    ["NNNKKKKAAAAA", [3 / 12]], ["KKNNNNAAAAAA", [2 / 12]], ["DDDNNNNAAAAA", [3 / 12]],
    ["KKNNNDDDDAAAAA", [2 / 14, 5 / 14]], ["NNGGGKKKKKKK", []], ["DDDKKKKAAAAA", []],
  ])("%s (same cases as the backend tests)", (col, expected) => {
    const [counts, n] = one(col);
    const got = polarChargeBoundaries(counts, 0, n);
    expect(got).toHaveLength(expected.length);
    got.forEach((f, i) => expect(f).toBeCloseTo(expected[i], 12));
  });
  test("drawn once per boundary, border width, full internal width, independent of palette", () => {
    const [counts, n] = one("KKNNNDDDDAAAAA");
    for (const cmap of [null, { "#FF0000": "#F07A7A", "#0000FF": "#7A9CF0" }]) {
      const ctx = mockCtx();
      drawTrack(ctx, { counts, n, first: 0, last: 0, X: () => 50, y: 100, cellW: 20, trackH: 40, u: 72, cmap });
      const div = ctx.log.strokes[1];
      expect(div.color).toBe("#000000");
      expect(div.width).toBeCloseTo((0.35 / 36) * 72, 9);
      expect(div.shapes).toHaveLength(2);
      const bw = 20 * 0.97;
      div.shapes.forEach((pts, i) => {
        expect(pts[0][1]).toBeCloseTo(100 + 40 * [2 / 14, 5 / 14][i], 9);
        expect(pts[1][1]).toBeCloseTo(pts[0][1], 9);
        expect(pts[0][0]).toBeGreaterThanOrEqual(50 - bw / 2 - 1e-9);
        expect(pts[1][0]).toBeLessThanOrEqual(50 + bw / 2 + 1e-9);
      });
    }
  });
});
