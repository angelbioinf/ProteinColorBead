import { deleteRows, emptyHistory, initWorking, moveBlock, moveRows, pushHistory, redo, toFasta, undo, validate } from "./alignmentEditor";
import { NCAT, columnCounts, columnSegments, columnStats } from "./composition";
import { DEFAULT_SETTINGS, estimateFigure } from "./settings";
import { estimateWrapped } from "./wrap";
import { viewerLayout } from "../components/msa/viewerDraw";
import { wrappedLayout } from "../components/msa/viewerWrapped";

const mk = (seqs) => initWorking({ ids: seqs.map((_, i) => `s${i + 1}`), sequences: seqs, num_sequences: seqs.length, length: seqs[0].length });
// Columns 2 and 5 (0-based) hold only gaps in every row.
const original = mk(["AD-NK-", "AE-QR-", "VD-SH-", "LK-TC-", "GP-QM-"]);
const fresh = (al) => mk(al.sequences.map((s) => s)); // same rows built from scratch, for comparison

describe("deleteRows", () => {
  test("deletes a single row and keeps the others in order", () => {
    const out = deleteRows(original, [1]);
    expect(out.ids).toEqual(["s1", "s3", "s4", "s5"]);
    expect(out.sequences).toEqual(["AD-NK-", "VD-SH-", "LK-TC-", "GP-QM-"]);
    expect(out.order).toEqual([0, 2, 3, 4]);
    expect(out.num_sequences).toBe(4);
    expect(out.edited).toBe(true);
    expect(validate(original, out)).toEqual([]);
  });
  test("deletes several non-adjacent rows in one step", () => {
    const out = deleteRows(original, [4, 0, 2]);
    expect(out.ids).toEqual(["s2", "s4"]);
    expect(out.num_sequences).toBe(2);
    expect(validate(original, out)).toEqual([]);
  });
  test("never deletes every row, and rejects empty or invalid selections", () => {
    expect(deleteRows(original, [0, 1, 2, 3, 4])).toBeNull();
    expect(deleteRows(original, [])).toBeNull();
    expect(deleteRows(original, [7])).toBeNull();
    expect(deleteRows(mk(["AC"]), [0])).toBeNull();
    expect(deleteRows(original, [0, 1, 2, 3]).num_sequences).toBe(1);
  });
  test("keeps alignment length, numbering and all-gap columns", () => {
    const out = deleteRows(original, [0, 2]);
    expect(out.length).toBe(6);
    expect(out.sequences.every((s) => s.length === 6 && s[2] === "-" && s[5] === "-")).toBe(true);
    expect(toFasta(out)).toBe(">s2\nAE-QR-\n>s4\nLK-TC-\n>s5\nGP-QM-\n");
  });
  test("leaves the original alignment untouched", () => {
    const before = JSON.stringify(original);
    deleteRows(original, [0, 1]);
    expect(JSON.stringify(original)).toBe(before);
  });
});

describe("history", () => {
  test("undo restores deleted rows at their positions, redo repeats the deletion", () => {
    const del = deleteRows(original, [1, 3]);
    const h = pushHistory(emptyHistory(), original);
    const u = undo(h, del);
    expect(u.state).toBe(original);
    const r = redo(u.history, u.state);
    expect(r.state).toBe(del);
    expect(r.state.ids).toEqual(["s1", "s3", "s5"]);
  });
  test("combined with residue moves and row reordering", () => {
    let h = emptyHistory();
    let al = original;
    const step = (next) => { h = pushHistory(h, al); al = next; expect(validate(original, al)).toEqual([]); };
    step(moveBlock(al, { r0: 0, r1: 0, c0: 0, c1: 1 }, 1)); // s1: -AD?NK- style move through the gap
    step(moveRows(al, [4], 0)); // s5 to the top
    step(deleteRows(al, [1, 2])); // deletes s1 (moved) and s2
    expect(al.ids).toEqual(["s5", "s3", "s4"]);
    step(moveRows(al, [2], 0));
    expect(al.ids).toEqual(["s4", "s5", "s3"]);
    const states = [];
    while (h.past.length) { const u = undo(h, al); h = u.history; al = u.state; states.push(al.ids.join()); }
    expect(states).toEqual(["s5,s3,s4", "s5,s1,s2,s3,s4", "s1,s2,s3,s4,s5", "s1,s2,s3,s4,s5"]);
    expect(al).toBe(original);
    expect(al.sequences[0]).toBe("AD-NK-");
  });
  test("restore original after deletion brings every row back (as an undoable step)", () => {
    const del = deleteRows(original, [0, 4]);
    const h = pushHistory(pushHistory(emptyHistory(), original), del);
    const restored = original;
    expect(restored.num_sequences).toBe(5);
    expect(undo(h, restored).state).toBe(del);
  });
});

describe("Property Barcode after deletion", () => {
  test("counts and percentages use the remaining rows as denominator", () => {
    const out = deleteRows(original, [2, 4]); // remaining s1 s2 s4: col0 A,A,L ; col1 D,E,K
    const counts = columnCounts(out.sequences, out.length);
    const s0 = columnStats(counts, 0, out.num_sequences);
    expect(s0.find((x) => x.key === "hydrophobic")).toMatchObject({ count: 3, pct: "100%" });
    const s1 = columnStats(counts, 1, out.num_sequences);
    expect(s1.find((x) => x.key === "negative")).toMatchObject({ count: 2, pct: "66.7%" });
    expect(s1.find((x) => x.key === "positive")).toMatchObject({ count: 1, pct: "33.3%" });
    const gaps = columnStats(counts, 2, out.num_sequences).find((x) => x.key === "gap");
    expect(gaps).toMatchObject({ count: 3, pct: "100%" });
    expect(Array.from(counts)).toEqual(Array.from(columnCounts(fresh(out).sequences, 6)));
  });
  test("ascending stacking and the single polar segment are kept", () => {
    const out = deleteRows(original, [0]); // col 3: Q S T Q -> one polar segment; col 1: E D K P
    const counts = columnCounts(out.sequences, out.length);
    expect(columnSegments(counts, 3, out.num_sequences)).toEqual([{ f0: 0, f1: 1, color: "polar", hatch: false }]);
    const segs = columnSegments(counts, 1, out.num_sequences);
    expect(segs.map((x) => x.f1 - x.f0)).toEqual([0.25, 0.25, 0.5]); // positive, Gly/Pro (tie, category order), negative
        expect(counts.length).toBe(6 * NCAT);
  });
  test("undo restores the original counts", () => {
    const del = deleteRows(original, [1]);
    const u = undo(pushHistory(emptyHistory(), original), del);
    expect(Array.from(columnCounts(u.state.sequences, 6))).toEqual(Array.from(columnCounts(original.sequences, 6)));
  });
});

describe("layouts and export estimates", () => {
  const S = { ...DEFAULT_SETTINGS, show_labels: false }; // jsdom has no canvas text measurement
  const out = deleteRows(original, [0, 3]);
  test("continuous and wrapped layouts match a freshly loaded alignment of the remaining rows", () => {
    const L = viewerLayout(out, S, 1);
    expect(L).toEqual(viewerLayout(fresh(out), S, 1));
    expect(wrappedLayout(L, out, { ...S, block_columns: 4 })).toEqual(wrappedLayout(L, fresh(out), { ...S, block_columns: 4 }));
    expect(L.contentH).toBeLessThan(viewerLayout(original, S, 1).contentH);
  });
  test("export dimension estimates follow the remaining rows", () => {
    const est = estimateFigure(out.num_sequences, out.length, S);
    expect(est).toEqual(estimateFigure(3, 6, S));
    expect(est.height).toBeCloseTo(estimateFigure(5, 6, S).height - 2 * S.v_spacing * S.cell_inches, 9);
    expect(estimateWrapped(out.num_sequences, out.length, { ...S, block_columns: 4 })).toEqual(estimateWrapped(3, 6, { ...S, block_columns: 4 }));
  });
});
