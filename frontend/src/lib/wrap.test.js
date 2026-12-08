import { DEFAULT_SETTINGS } from "./settings";
import { blockHeader, clampBlockColumns, estimateWrapped, wrapBlocks } from "./wrap";
import { hitTestWrapped, wrappedLayout } from "../components/msa/viewerWrapped";
import { initWorking, moveBlock, moveRows } from "./alignmentEditor";

const S = { ...DEFAULT_SETTINGS, layout: "wrapped", show_property_track: false };

describe("block splitting", () => {
  test("exact multiple: 240 columns, 60 per block", () => {
    expect(wrapBlocks(240, 60)).toEqual([[0, 60], [60, 120], [120, 180], [180, 240]]);
    expect(wrapBlocks(240, 60).map((b) => blockHeader(b))).toEqual(["Columns 1–60", "Columns 61–120", "Columns 121–180", "Columns 181–240"]);
  });
  test("shorter final block", () => {
    expect(wrapBlocks(109, 40)).toEqual([[0, 40], [40, 80], [80, 109]]);
    expect(blockHeader([80, 109])).toBe("Columns 81–109");
  });
  test("every column exactly once, in order", () => {
    for (const [len, w] of [[1, 5], [59, 60], [61, 60], [1000, 7], [156, 60]]) {
      expect(wrapBlocks(len, w).flatMap(([a, e]) => Array.from({ length: e - a }, (_, i) => a + i))).toEqual(Array.from({ length: len }, (_, i) => i));
    }
  });
  test("headers honour the numbering start", () => expect(blockHeader([60, 120], 101)).toBe("Columns 161–220"));
  test("columns per block validation", () => {
    expect(clampBlockColumns(2)).toBe(5);
    expect(clampBlockColumns(5000)).toBe(1000);
    expect(clampBlockColumns(59.6)).toBe(60);
    expect(clampBlockColumns(NaN)).toBe(60);
  });
});

describe("figure estimate mirrors the backend", () => {
  test("globin seed 73 x 141 at 60 columns (backend: 28.775 x 112.085 in)", () => {
    const e = estimateWrapped(73, 141, S);
    expect(e.width).toBeCloseTo(28.775, 3);
    expect(e.height).toBeCloseTo(112.0854, 3);
    expect([e.blocks, e.pages]).toEqual([3, 1]);
  });
  test("figure width constraint (backend: 8 x 14.248 in)", () => {
    const e = estimateWrapped(10, 500, { ...S, show_numbering: false, fig_width: 8 });
    expect(e.width).toBeCloseTo(8, 6);
    expect(e.height).toBeCloseTo(14.2485, 3);
  });
  test("tall figures report several PDF pages, oversize blocks report none", () => {
    expect(estimateWrapped(60, 1200, S).pages).toBeGreaterThan(1);
    expect(estimateWrapped(450, 1000, S).pages).toBeNull();
  });
});

describe("wrapped viewer coordinates", () => {
  const al = initWorking({ ids: ["a", "b", "c"], sequences: ["ACDEFGHIKL", "-CDE--HIK-", "MNPQRSTVWY"], num_sequences: 3, length: 10 });
  const base = { cellW: 10, cellH: 10, labelW: 50, rulerH: 30, u: 10 };
  const L = wrappedLayout(base, al, { ...S, block_columns: 5 });
  const at = (b, r, cb) => hitTestWrapped(L, al, L.labelW + cb * 10 + 5, b * L.blockH + L.gridTop + r * 10 + 5, 0, 0);
  test("layout", () => {
    expect(L.blocks).toEqual([[0, 5], [5, 10]]);
    expect(L.rulerH).toBe(0);
  });
  test("residues map to their original row and column in every block", () => {
    for (let b = 0; b < 2; b++) for (let r = 0; r < 3; r++) for (let cb = 0; cb < 5; cb++) {
      const h = at(b, r, cb);
      expect([h.zone, h.inside, h.r, h.c]).toEqual(["grid", true, r, b * 5 + cb]);
    }
  });
  test("header band is the ruler, the label column is the label zone, gaps between blocks are outside", () => {
    expect(hitTestWrapped(L, al, 60, L.blockH + 3, 0, 0)).toMatchObject({ zone: "ruler", c: 6 });
    expect(hitTestWrapped(L, al, 10, L.gridTop + 15, 0, 0)).toMatchObject({ zone: "label", r: 1 });
    expect(hitTestWrapped(L, al, 60, L.gridTop + 3 * 10 + 4, 0, 0).inside).toBe(false);
    expect(hitTestWrapped(L, al, 10, L.gridTop + 3 * 10 + 4, 0, 0).zone).toBe("corner");
  });
  test("scroll offsets are taken into account", () => {
    expect(hitTestWrapped(L, al, L.labelW + 5, 5, 20, L.blockH + L.gridTop)).toMatchObject({ r: 0, c: 7, inside: true });
  });
  test("edited and reordered alignments: same layout, coordinates follow the current rows", () => {
    const ed = moveRows(moveBlock(al, { r0: 1, r1: 1, c0: 1, c1: 3 }, 1), [2], 0);
    const L2 = wrappedLayout(base, ed, { ...S, block_columns: 5 });
    const h = hitTestWrapped(L2, ed, L2.labelW + 5, L2.blockH + L2.gridTop + 2 * 10 + 5, 0, 0);
    expect(ed.ids[h.r]).toBe("b");
    expect(ed.sequences[h.r][h.c]).toBe("-");
    expect(ed.sequences[1]).toBe("ACDEFGHIKL");
  });
});

// Reference figure sizes (inches) measured from the backend renderer for the same alignment shapes.
describe("export size estimate includes the Property Barcode legend", () => {
  const { estimateFigure } = require("./settings");
  const base = { ...DEFAULT_SETTINGS, show_property_track: true };
  test.each([
    ["continuous", true, 8.075], ["continuous", false, 6.875],
    ["wrapped", true, 23.6604], ["wrapped", false, 22.4604],
  ])("%s layout, legend %s", (layout, leg, h) => {
    const s = { ...base, layout, include_barcode_legend: leg };
    const est = layout === "wrapped" ? estimateWrapped(12, 121, s) : estimateFigure(12, 121, s);
    expect(est.height).toBeCloseTo(h, 3);
    expect(est.width).toBeCloseTo(layout === "wrapped" ? 28.775 : 57.75, 3);
  });
  test("fixed figure height scales the legend with the figure", () => {
    const est = estimateFigure(12, 121, { ...base, include_barcode_legend: true, fig_height: 8 });
    expect(est.height).toBeCloseTo(8, 3);
    expect(est.width).toBeCloseTo(57.2136, 3);
  });
  test("a legend wider than a narrow alignment widens the estimate", () => {
    const est = estimateFigure(12, 6, { ...base, include_barcode_legend: true, label_size: 14 });
    expect(est.height).toBeCloseTo(8.075, 3);
    expect(est.width).toBeCloseTo(12.1072, 3); // vector-export legend extent from the backend
  });
  test.each([
    ["DejaVu Sans", 10, 6, 0.5, 9.4753], ["Liberation Sans", 14, 6, 0.5, 11.7777], ["DejaVu Serif", 8, 3, 0.3, 4.9275],
    ["Liberation Serif", 10, 6, 0.5, 9.0591], ["DejaVu Sans Mono", 14, 6, 0.5, 13.023],
  ])("legend width uses %s label metrics (size %d)", (font_family, label_size, cols, cell_inches, pdfWidth) => {
    const est = estimateFigure(4, cols, { ...base, include_barcode_legend: true, font_family, label_size, cell_inches });
    expect(Math.abs(est.width - pdfWidth)).toBeLessThan(0.005);
  });
  test("legend is two rows of four entries whatever the alignment width", () => {
    const { barcodeLegendSize } = require("./settings");
    const s = { ...base, include_barcode_legend: true };
    const rowH = Math.max(0.9, (1.8 * s.label_size) / 36);
    [5, 60, 400].forEach((wu) => expect(barcodeLegendSize(wu, s).height).toBeCloseTo(0.6 + 2 * rowH, 6));
    expect(barcodeLegendSize(5, s).width).toBeCloseTo(barcodeLegendSize(400, s).width, 6);
  });
  test("no legend height without the barcode", () => {
    const s = { ...base, show_property_track: false, include_barcode_legend: true };
    expect(estimateFigure(12, 110, s).height).toBeCloseTo(estimateFigure(12, 110, { ...s, include_barcode_legend: false }).height, 6);
  });
});
