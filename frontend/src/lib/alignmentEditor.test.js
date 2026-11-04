import {
  GAP, clampOffset, editedFilename, emptyHistory, initWorking, moveBlock, moveRange, moveRow, moveRows,
  pushHistory, redo, toFasta, undo, ungapped, validate,
} from "./alignmentEditor";

const mk = (seqs) => initWorking({ ids: seqs.map((_, i) => `s${i + 1}`), sequences: seqs, num_sequences: seqs.length, length: seqs[0].length });
const parseFasta = (text) => {
  const ids = [];
  const sequences = [];
  for (const line of text.split("\n")) {
    if (line.startsWith(">")) { ids.push(line.slice(1)); sequences.push(""); } else if (line) sequences[sequences.length - 1] += line;
  }
  return { ids, sequences };
};
const cell = (r, c) => ({ r0: r, r1: r, c0: c, c1: c });

describe("single residue", () => {
  const al = mk(["A--C-D"]);
  test("moves through gaps and leaves a gap behind", () => {
    expect(moveBlock(al, cell(0, 0), 2).sequences[0]).toBe("--AC-D");
    expect(moveBlock(al, cell(0, 3), 1).sequences[0]).toBe("A---CD");
  });
  test("is blocked by the neighbouring residue", () => {
    expect(moveRange(al, cell(0, 0))).toEqual({ lo: 0, hi: 2 });
    expect(moveBlock(al, cell(0, 0), 3)).toBeNull();
    expect(moveRange(al, cell(0, 3))).toEqual({ lo: -2, hi: 1 });
  });
  test("is blocked by alignment boundaries", () => {
    expect(moveBlock(al, cell(0, 0), -1)).toBeNull();
    expect(moveRange(al, cell(0, 5))).toEqual({ lo: -1, hi: 0 });
    expect(moveBlock(al, cell(0, 5), 1)).toBeNull();
  });
  test("drag beyond the range stops at the last valid column", () => {
    const d = clampOffset(10, moveRange(al, cell(0, 0)));
    expect(d).toBe(2);
    expect(moveBlock(al, cell(0, 0), d).sequences[0]).toBe("--AC-D");
  });
  test("gap cells and non-integer offsets are rejected or no-ops", () => {
    expect(moveRange(al, cell(0, 1))).toEqual({ lo: 0, hi: 0 });
    expect(moveBlock(al, cell(0, 0), 0.5)).toBeNull();
    expect(moveBlock(al, cell(0, 0), 0)).toBe(al);
  });
});

describe("block in one row", () => {
  const al = mk(["A--CD-E---G"]);
  const block = { r0: 0, r1: 0, c0: 3, c1: 6 };
  test("moves rigidly and keeps its internal gap (CD-E stays CD-E)", () => {
    const out = moveBlock(al, block, 3).sequences[0];
    expect(out).toBe("A-----CD-EG");
    expect(out.slice(6, 10)).toBe("CD-E");
  });
  test("range is limited by unselected residues on both sides", () => {
    expect(moveRange(al, block)).toEqual({ lo: -2, hi: 3 });
    expect(moveBlock(al, block, 4)).toBeNull();
    expect(moveBlock(al, block, -3)).toBeNull();
    expect(moveBlock(al, block, -2).sequences[0]).toBe("ACD-E-----G");
  });
  test("selection margins that are gaps do not block movement", () => {
    expect(moveRange(al, { r0: 0, r1: 0, c0: 1, c1: 8 })).toEqual({ lo: -2, hi: 3 });
  });
  test("a selection containing only gaps changes nothing", () => {
    expect(moveRange(al, { r0: 0, r1: 0, c0: 7, c1: 9 })).toEqual({ lo: 0, hi: 0 });
  });
});

describe("multi-row block", () => {
  const al = mk(["-AB-C---", "--DE----", "-----F--", "-GHIK---"]);
  const block = { r0: 0, r1: 3, c0: 1, c1: 3 };
  test("offset range is the intersection over all selected rows", () => {
    expect(moveRange(al, block)).toEqual({ lo: -1, hi: 0 });
    expect(moveRange(al, { r0: 0, r1: 1, c0: 1, c1: 3 })).toEqual({ lo: -1, hi: 1 });
  });
  test("all rows move by the same offset, preserving relative columns", () => {
    const out = moveBlock(al, { r0: 0, r1: 1, c0: 1, c1: 3 }, -1).sequences;
    expect(out).toEqual(["AB--C---", "-DE-----", "-----F--", "-GHIK---"]);
  });
  test("one blocked row rejects the whole move: no partial update", () => {
    expect(moveBlock(al, block, 1)).toBeNull();
    expect(al.sequences).toEqual(["-AB-C---", "--DE----", "-----F--", "-GHIK---"]);
  });
  test("rows with only gaps inside the selection stay untouched", () => {
    const out = moveBlock(al, { r0: 1, r1: 2, c0: 2, c1: 3 }, 2).sequences;
    expect(out[1]).toBe("----DE--");
    expect(out[2]).toBe("-----F--");
  });
});

describe("row reordering", () => {
  const al = mk(["AC-", "-DE", "F-G"]);
  test("moves the complete row and its identifier", () => {
    const out = moveRow(al, 2, 0);
    expect(out.ids).toEqual(["s3", "s1", "s2"]);
    expect(out.sequences).toEqual(["F-G", "AC-", "-DE"]);
    expect(out.order).toEqual([2, 0, 1]);
    expect(validate(al, out)).toEqual([]);
  });
  test("invalid indices are rejected", () => {
    expect(moveRow(al, 0, 3)).toBeNull();
    expect(moveRow(al, 1, 1)).toBe(al);
  });
});

describe("multi-row reordering", () => {
  const al = mk(["AC--", "-DE-", "F-G-", "--HI", "K--L", "-MN-"]);
  const same = (out, src, i) => {
    expect(out.ids[i]).toBe(src.ids[out.order[i]]);
    expect(out.sequences[i]).toBe(src.sequences[out.order[i]]);
  };
  test("consecutive rows move down together, preserving order and gap patterns", () => {
    const out = moveRows(al, [1, 2], 3);
    expect(out.ids).toEqual(["s1", "s4", "s5", "s2", "s3", "s6"]);
    expect(out.sequences).toEqual(["AC--", "--HI", "K--L", "-DE-", "F-G-", "-MN-"]);
    out.ids.forEach((_, i) => same(out, al, i));
    expect(validate(al, out)).toEqual([]);
  });
  test("non-consecutive rows are grouped at the drop index in their relative order", () => {
    const out = moveRows(al, [5, 0, 3], 1);
    expect(out.ids).toEqual(["s2", "s1", "s4", "s6", "s3", "s5"]);
    expect(out.order).toEqual([1, 0, 3, 5, 2, 4]);
    out.ids.forEach((_, i) => same(out, al, i));
    expect(validate(al, out)).toEqual([]);
  });
  test("moving to the top and bottom", () => {
    expect(moveRows(al, [2, 4], 0).ids).toEqual(["s3", "s5", "s1", "s2", "s4", "s6"]);
    expect(moveRows(al, [0, 2], 4).ids).toEqual(["s2", "s4", "s5", "s6", "s1", "s3"]);
  });
  test("columns and alignment length are never changed", () => {
    const out = moveRows(al, [0, 2, 4], 2);
    expect(out.sequences.every((s) => s.length === 4)).toBe(true);
    for (let c = 0; c < 4; c++) {
      const col = (a) => a.sequences.map((s, i) => [a.order[i], s[c]]).sort((x, y) => x[0] - y[0]).map((x) => x[1]).join("");
      expect(col(out)).toBe(col(al));
    }
  });
  test("a no-op returns the same alignment; invalid requests are rejected", () => {
    expect(moveRows(al, [1, 2], 1)).toBe(al);
    expect(moveRows(al, [], 0)).toBeNull();
    expect(moveRows(al, [1, 2], 5)).toBeNull();
    expect(moveRows(al, [6], 0)).toBeNull();
    expect(moveRows(al, [0], -1)).toBeNull();
  });
  test("undo/redo restores exact states after a group move", () => {
    const out = moveRows(al, [0, 5], 2);
    const h = pushHistory(emptyHistory(), al);
    const u = undo(h, out);
    expect(u.state).toBe(al);
    expect(redo(u.history, u.state).state).toBe(out);
  });
  test("FASTA of a group move keeps identifiers paired with their sequences", () => {
    const fa = toFasta(moveRows(al, [3, 1], 0));
    expect(fa.startsWith(">s2\n-DE-\n>s4\n--HI\n>s1\nAC--\n")).toBe(true);
  });
});

describe("integrity, history and FASTA", () => {
  const original = mk(["A--CD-E---G", "--KL--M-N--", "P-Q----RS--"]);
  const ops = [
    (a) => moveBlock(a, cell(0, 0), 2),
    (a) => moveBlock(a, { r0: 0, r1: 2, c0: 4, c1: 7 }, clampOffset(-9, moveRange(a, { r0: 0, r1: 2, c0: 4, c1: 7 }))),
    (a) => moveRow(a, 0, 2),
    (a) => moveBlock(a, cell(1, 2), 1),
  ];
  test("every valid operation preserves ungapped sequences, ids and equal lengths", () => {
    let a = original;
    for (const op of ops) {
      a = op(a);
      expect(a).not.toBeNull();
      expect(validate(original, a)).toEqual([]);
      expect(new Set(a.sequences.map((s) => s.length))).toEqual(new Set([original.length]));
    }
  });
  test("validate detects corruption", () => {
    const bad = { ...original, sequences: ["A--CD-E---A", ...original.sequences.slice(1)] };
    expect(validate(original, bad)).toContain("row 1: residues changed");
    expect(validate(original, { ...original, sequences: ["A--CD-E---G-", ...original.sequences.slice(1)] })[0]).toMatch(/length/);
  });
  test("undo and redo restore every state exactly, including row order", () => {
    const states = [original];
    let h = emptyHistory();
    for (const op of ops) {
      const next = op(states[states.length - 1]);
      h = pushHistory(h, states[states.length - 1]);
      states.push(next);
    }
    let cur = states[states.length - 1];
    for (let i = states.length - 2; i >= 0; i--) {
      const u = undo(h, cur);
      h = u.history;
      cur = u.state;
      expect(cur).toBe(states[i]);
    }
    expect(undo(h, cur)).toBeNull();
    for (let i = 1; i < states.length; i++) {
      const r = redo(h, cur);
      h = r.history;
      cur = r.state;
      expect(cur).toBe(states[i]);
    }
    expect(redo(h, cur)).toBeNull();
  });
  test("a new edit after undo clears the redo stack", () => {
    const a1 = ops[0](original);
    let h = pushHistory(emptyHistory(), original);
    h = undo(h, a1).history;
    expect(h.future).toHaveLength(1);
    h = pushHistory(h, original);
    expect(h.future).toHaveLength(0);
  });
  test("the original alignment is never mutated", () => {
    const snapshot = JSON.stringify(original);
    ops.reduce((a, op) => op(a), original);
    expect(JSON.stringify(original)).toBe(snapshot);
  });
  test("FASTA export round-trips with gaps, identifiers and row order", () => {
    const edited = ops.reduce((a, op) => op(a), original);
    const text = toFasta(edited, 4);
    expect(text.startsWith(">s2\n")).toBe(true);
    const back = parseFasta(text);
    expect(back.ids).toEqual(edited.ids);
    expect(back.sequences).toEqual(edited.sequences);
    expect(back.sequences.every((s) => s.length === original.length)).toBe(true);
    expect(text.includes(GAP)).toBe(true);
    expect(back.sequences.map(ungapped)).toEqual(edited.order.map((i) => ungapped(original.sequences[i])));
  });
  test("edited file name never overwrites the original name", () => {
    expect(editedFilename("cyt.fasta")).toBe("cyt_edited.fasta");
    expect(editedFilename("x.aln")).toBe("x_edited.fasta");
  });
});

describe("randomised safety", () => {
  test("1000 random operations never corrupt the alignment", () => {
    let seed = 7;
    const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const aas = "ACDEFGHIKLMNPQRSTVWY";
    const seqs = Array.from({ length: 6 }, () => Array.from({ length: 30 }, () => (rnd(3) ? GAP : aas[rnd(20)])).join(""));
    const original = mk(seqs);
    let a = original;
    for (let i = 0; i < 1000; i++) {
      const r0 = rnd(6);
      const r1 = Math.min(5, r0 + rnd(3));
      const c0 = rnd(30);
      const c1 = Math.min(29, c0 + rnd(6));
      const op = rnd(5);
      const next = op === 0 ? moveRow(a, rnd(6), rnd(6))
        : op === 1 ? moveRows(a, [rnd(6), rnd(6), rnd(6)], rnd(5))
        : moveBlock(a, { r0, r1, c0, c1 }, rnd(11) - 5);
      if (next) a = next;
      expect(validate(original, a)).toEqual([]);
    }
  });
});
