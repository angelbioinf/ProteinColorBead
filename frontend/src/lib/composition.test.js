import fixture from "./__fixtures__/property_track_cases.json";
import { NCAT, TRACK_CATEGORIES, categoryOf, columnCounts, columnSegments, columnStats, formatPct, updateCounts } from "./composition";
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
  test("one polar residue among ten: 10% in the tooltip, 5% red + 5% blue in the bar", () => {
    const counts = columnCounts("NAAAAAAAAA".split(""), 1);
    expect(columnStats(counts, 0, 10)[4]).toMatchObject({ key: "polar", count: 1, pct: "10%" });
    const [, red, blue] = columnSegments(counts, 0, 10);
    expect(red.f1 - red.f0).toBeCloseTo(0.05, 12);
    expect(blue.f1 - blue.f0).toBeCloseTo(0.05, 12);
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
    expect(estimateFigure(3, 10, S).height - estimateFigure(3, 10, { ...S, show_property_track: false }).height).toBeCloseTo(1.25 * S.cell_inches, 9);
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

describe("track outline", () => {
  const { drawTrack } = require("../components/msa/propertyTrack");
  const mockCtx = () => {
    const log = { fills: [], strokeRects: [], strokes: [] };
    let pending = [];
    return {
      log,
      set fillStyle(v) { this._f = v; },
      get fillStyle() { return this._f; },
      fillRect: (...a) => log.fills.push(a),
      beginPath: () => (pending = []),
      rect: (...a) => pending.push(a),
      stroke() { log.strokes.push({ color: this.strokeStyle, width: this.lineWidth, rects: pending }); },
      strokeRect: (...a) => log.strokeRects.push(a),
    };
  };
  test("only white hydrophobic segments are outlined; no frame or baseline", () => {
    const counts = columnCounts(["AD", "AK", "-G", "NN"], 2); // col 0: 2 white of 4; col 1: no white
    const ctx = mockCtx();
    drawTrack(ctx, { counts, n: 4, first: 0, last: 1, X: (c) => 10 + c * 20, y: 100, cellW: 20, trackH: 40, u: 72 });
    expect(ctx.log.strokes).toHaveLength(1);
    const [s] = ctx.log.strokes;
    expect(s.color).toBe("#D9D9D9");
    expect(s.width).toBeCloseTo(0.5, 9); // 0.25 pt at 72 px per cell (2x zoom)
    expect(s.rects).toEqual([[0, 100, 20, 20]]);
    expect(ctx.log.strokeRects).toHaveLength(0);
  });
});
