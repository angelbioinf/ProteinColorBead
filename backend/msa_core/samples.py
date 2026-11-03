"""Deterministic demonstration alignments (synthetic, for illustration and testing only)."""
import random

CYTC = "GDVEKGKKIFIMKCSQCHTVEKGGKHKTGPNLHGLFGRKTGQAPGYSYTAANKNKGIIWGEDTLMEYLENPKKYIPGTKMIFVGIKKKEERADLIAYLKKATNE"
SIMILAR = {
    "A": "GSV", "V": "ILA", "I": "VLM", "L": "IVM", "F": "YWL", "W": "FY", "Y": "FHW", "C": "SA", "M": "LI",
    "D": "EN", "E": "DQ", "K": "RQ", "R": "KH", "H": "NQY", "N": "DSH", "Q": "EKN", "S": "TAN", "T": "SV",
    "G": "AS", "P": "AS",
}
AA = "ACDEFGHIKLMNPQRSTVWY"


def _mutate(base, rng, rate, gap_runs):
    s = [SIMILAR[c][rng.randrange(len(SIMILAR[c]))] if c in SIMILAR and rng.random() < rate else c for c in base]
    for _ in range(gap_runs):
        start = rng.randrange(len(s))
        for p in range(start, min(len(s), start + rng.randint(1, 4))):
            s[p] = "-"
    for p in range(rng.randint(0, 3)):
        s[p] = "-"
    return "".join(s)


def small_sample():
    rng = random.Random(7)
    base = CYTC[:50] + "-----" + CYTC[50:]
    ids, seqs = [], []
    for i in range(24):
        seq = list(_mutate(base, rng, 0.04 + i * 0.008, rng.randint(0, 2)))
        if i % 5 == 2:
            seq[50:55] = list("GSDKA")
        ids.append(f"demo_CytC_{i + 1:02d}")
        seqs.append("".join(seq))
    return ids, seqs


def large_sample(n=200, length=2000):
    rng = random.Random(11)
    base = "".join(rng.choice(AA) for _ in range(length))
    seqs = [_mutate(base, rng, 0.25, length // 60) for _ in range(n)]
    return [f"demo_large_{i + 1:03d}" for i in range(n)], seqs


SAMPLES = {"small": small_sample, "large": large_sample}


def to_fasta(ids, seqs):
    return "".join(f">{i}\n" + "\n".join(s[k:k + 60] for k in range(0, len(s), 60)) + "\n" for i, s in zip(ids, seqs))
