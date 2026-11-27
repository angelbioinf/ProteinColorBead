// Column-based alignment editing engine (pure functions, no UI). Alignments are never mutated.
export const GAP = "-";
const isResidue = (ch) => ch !== GAP;
export const ungapped = (s) => s.split(GAP).join("");

// Working-copy alignment: adds `order` (original row index of each displayed row) and `edited`.
export function initWorking(al) {
  return { ...al, order: al.order ?? al.ids.map((_, i) => i) };
}

// Residue extent [a, b] of a row within columns [c0, c1], or null if the interval holds only gaps.
function extent(seq, c0, c1) {
  let a = c0;
  while (a <= c1 && !isResidue(seq[a])) a++;
  if (a > c1) return null;
  let b = c1;
  while (!isResidue(seq[b])) b--;
  return { a, b };
}

// Allowed rigid offsets [lo, hi] for the block (rows r0..r1, columns c0..c1): the same for every row.
export function moveRange(al, { r0, r1, c0, c1 }) {
  let lo = -Infinity;
  let hi = Infinity;
  let any = false;
  for (let r = r0; r <= r1; r++) {
    const seq = al.sequences[r];
    const e = extent(seq, c0, c1);
    if (!e) continue;
    any = true;
    let left = 0;
    while (e.a - left - 1 >= 0 && !isResidue(seq[e.a - left - 1])) left++;
    let right = 0;
    while (e.b + right + 1 < seq.length && !isResidue(seq[e.b + right + 1])) right++;
    lo = Math.max(lo, 0 - left);
    hi = Math.min(hi, right);
  }
  return any ? { lo, hi } : { lo: 0, hi: 0 };
}

export const clampOffset = (d, { lo, hi }) => Math.max(lo, Math.min(hi, d));

// Move the block by d columns. Returns a new alignment, or null if d is not valid for every row.
export function moveBlock(al, block, d) {
  if (!Number.isInteger(d)) return null;
  if (d === 0) return al;
  const { lo, hi } = moveRange(al, block);
  if (d < lo || d > hi) return null;
  const sequences = al.sequences.slice();
  for (let r = block.r0; r <= block.r1; r++) {
    const seq = sequences[r];
    const e = extent(seq, block.c0, block.c1);
    if (!e) continue;
    const seg = seq.slice(e.a, e.b + 1);
    const cleared = seq.slice(0, e.a) + GAP.repeat(seg.length) + seq.slice(e.b + 1);
    sequences[r] = cleared.slice(0, e.a + d) + seg + cleared.slice(e.a + d + seg.length);
  }
  return { ...al, sequences, edited: true };
}

// Move the displayed rows `rows` (any set, kept in their relative order) as one contiguous group whose
// first row ends at index `to`. Only whole rows are permuted; row contents are never touched.
export function moveRows(al, rows, to) {
  const n = al.sequences.length;
  const sel = [...new Set(rows)].sort((a, b) => a - b);
  const k = sel.length;
  if (!k || sel[0] < 0 || sel[k - 1] >= n || !Number.isInteger(to) || to < 0 || to > n - k) return null;
  const inSel = new Set(sel);
  const rest = [...Array(n).keys()].filter((i) => !inSel.has(i));
  const perm = [...rest.slice(0, to), ...sel, ...rest.slice(to)];
  if (perm.every((p, i) => p === i)) return al;
  const pick = (arr) => perm.map((i) => arr[i]);
  return { ...al, ids: pick(al.ids), sequences: pick(al.sequences), order: pick(al.order), edited: true };
}

// Remove the displayed rows `rows` as whole rows; the remaining rows keep their order, contents and columns.
// Returns null when nothing valid is selected or when no row would remain.
export function deleteRows(al, rows) {
  const n = al.sequences.length;
  const del = new Set(rows);
  if (!del.size || [...del].some((r) => !Number.isInteger(r) || r < 0 || r >= n) || del.size >= n) return null;
  const keep = (arr) => arr.filter((_, i) => !del.has(i));
  const sequences = keep(al.sequences);
  return { ...al, ids: keep(al.ids), sequences, order: keep(al.order), num_sequences: sequences.length, edited: true };
}

// Move displayed row `from` to index `to`. Row content is unchanged.
export const moveRow = (al, from, to) => (from === to ? al : moveRows(al, [from], to));

// Integrity of a working copy against the immutable original. Returns a list of problems (empty = valid).
export function validate(original, al) {
  const problems = [];
  const n = al.sequences.length; // rows may have been deleted, never added
  if (n < 1 || n > original.sequences.length || al.ids.length !== n || al.order.length !== n || al.num_sequences !== n) problems.push("row count changed");
  if (new Set(al.order).size !== n || al.order.some((k) => !(k >= 0 && k < original.sequences.length))) problems.push("rows are not distinct original rows");
  al.sequences.forEach((seq, i) => {
    const src = al.order[i];
    if (seq.length !== original.length) problems.push(`row ${i + 1}: length ${seq.length} != ${original.length}`);
    if (al.ids[i] !== original.ids[src]) problems.push(`row ${i + 1}: identifier changed`);
    if (ungapped(seq) !== ungapped(original.sequences[src])) problems.push(`row ${i + 1}: residues changed`);
  });
  return problems;
}

// Undo/redo history of whole-alignment states.
export const emptyHistory = () => ({ past: [], future: [] });
export const pushHistory = (h, prev) => ({ past: [...h.past, prev], future: [] });
export function undo(h, current) {
  if (!h.past.length) return null;
  return { history: { past: h.past.slice(0, -1), future: [current, ...h.future] }, state: h.past[h.past.length - 1] };
}
export function redo(h, current) {
  if (!h.future.length) return null;
  return { history: { past: [...h.past, current], future: h.future.slice(1) }, state: h.future[0] };
}

export function toFasta(al, width = 60) {
  return al.ids
    .map((id, i) => {
      const s = al.sequences[i];
      const lines = [];
      for (let k = 0; k < s.length; k += width) lines.push(s.slice(k, k + width));
      return `>${id}\n${lines.join("\n")}`;
    })
    .join("\n") + "\n";
}

export function editedFilename(name) {
  const base = (name || "alignment").replace(/\.[^.]+$/, "");
  return `${base}_edited.fasta`;
}
