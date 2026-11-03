"""Alignment file detection, parsing (Biopython) and validation."""
import io
import os
import re
from collections import Counter

import numpy as np
from Bio import AlignIO, SeqIO

from .config import ALLOWED_EXTENSIONS, MAX_ALIGNMENT_LENGTH, MAX_SEQUENCES, MAX_TOTAL_RESIDUES

VALID_RESIDUES = set("ACDEFGHIKLMNPQRSTVWYBZXJUO")
BAD_CHAR = re.compile(r"[^ACDEFGHIKLMNPQRSTVWYBZXJUO\-]")
NUCLEOTIDES = set("ACGTUN")
PIR_HEADER = re.compile(r"^>(P1|F1|DL|DC|RL|RC|XX|N1|N3);", re.MULTILINE)
FORMAT_LABELS = {"fasta": "FASTA", "pir": "PIR", "clustal": "Clustal", "stockholm": "Stockholm", "msf": "MSF"}


class AlignmentError(Exception):
    def __init__(self, message, errors=None):
        super().__init__(message)
        self.message = message
        self.errors = errors or []


def detect_format(text):
    head = text.lstrip("\ufeff \t\r\n")
    first = head[:2000]
    if first.startswith("# STOCKHOLM"):
        return "stockholm"
    if re.match(r"^(CLUSTAL|MUSCLE|PROBCONS)", first, re.IGNORECASE):
        return "clustal"
    if "!!AA_MULTIPLE_ALIGNMENT" in first or re.search(r"MSF:\s*\d+", first):
        return "msf"
    if first.startswith(">"):
        return "pir" if PIR_HEADER.match(first) else "fasta"
    raise AlignmentError(
        "Unrecognised alignment format.",
        ["The file must start with '>' (FASTA/PIR), 'CLUSTAL', '# STOCKHOLM' or an MSF header."],
    )


def _read_records(text, fmt):
    handle = io.StringIO(text)
    try:
        if fmt in ("fasta", "pir"):
            records = list(SeqIO.parse(handle, fmt))
        else:
            records = list(AlignIO.read(handle, fmt))
    except Exception as exc:  # Biopython raises many error types for malformed input
        detail = str(exc).strip()
        if fmt not in ("fasta", "pir"):
            detail = (detail + " " if detail else "") + (
                "Block formats (Clustal, Stockholm, MSF) must have equal-length sequences; "
                "automatic terminal padding is supported for FASTA and PIR files only."
            )
        raise AlignmentError(f"Malformed {FORMAT_LABELS[fmt]} file.", [detail or "The file could not be parsed."])
    return records


PAD_MODES = ("auto", "c_terminal", "n_terminal")
NTERM_TAG = re.compile(r"\bnterm_gaps=(\d+)\b")


def pad_terminal_gaps(ids, seqs, pad_mode, nterm_hints, errors):
    """Complete shorter aligned sequences with terminal gaps (never internal). Returns (seqs, padding, warnings)."""
    lengths = Counter(len(s) for s in seqs)
    padding = {"applied": False, "mode": None, "assumed": False, "length": max(lengths), "sequences": []}
    if len(lengths) == 1:
        tagged = [sid for sid in ids if sid in nterm_hints]
        return seqs, padding, ([f"nterm_gaps was ignored for full-length sequence(s): {', '.join(tagged[:5])}."] if tagged else [])
    if pad_mode is None:
        errors.append(
            f"Sequences have inconsistent aligned lengths ({', '.join(str(n) for n in sorted(lengths))}). "
            "All sequences must have the same length."
        )
        return seqs, padding, []
    mode = "c_terminal" if pad_mode == "auto" else pad_mode
    target, out, entries = max(lengths), [], []
    ignored = [sid for sid, s in zip(ids, seqs) if sid in nterm_hints and len(s) == target]
    for sid, s in zip(ids, seqs):
        deficit = target - len(s)
        if deficit == 0:
            out.append(s)
            continue
        explicit = sid in nterm_hints
        if explicit:
            n_gaps = nterm_hints[sid]
            if n_gaps > deficit:
                errors.append(f"Sequence '{sid}': nterm_gaps={n_gaps} exceeds its {deficit} missing position(s).")
                n_gaps = deficit
        else:
            n_gaps = deficit if mode == "n_terminal" else 0
        out.append("-" * n_gaps + s + "-" * (deficit - n_gaps))
        entries.append({"id": sid, "original_length": len(s), "n_terminal_gaps": n_gaps,
                        "c_terminal_gaps": deficit - n_gaps, "explicit": explicit})
    implicit = [e for e in entries if not e["explicit"]]
    padding.update(applied=True, mode=mode, assumed=pad_mode == "auto" and bool(implicit), sequences=entries)
    where = "C-terminal (end)" if mode == "c_terminal" else "N-terminal (start)"
    warnings = [f"{len(entries)} sequence(s) were shorter than the alignment length ({target}) and were completed with terminal gaps."]
    if implicit:
        warnings.append(
            f"Missing positions of {len(implicit)} sequence(s) were added as {where} gaps"
            + (" by default because the file does not say where they are missing." if padding["assumed"] else ".")
        )
    if ignored:
        warnings.append(f"nterm_gaps was ignored for full-length sequence(s): {', '.join(ignored[:5])}.")
    return out, padding, warnings


def validate_sequences(ids, raw_seqs, pad_mode=None, nterm_hints=None, with_padding=False):
    """Normalise and validate aligned protein sequences.

    pad_mode None rejects unequal lengths; "auto"/"c_terminal"/"n_terminal" completes them with terminal gaps.
    Returns (ids, seqs, warnings) or (ids, seqs, warnings, padding) when with_padding is set.
    """
    errors, warnings = [], []
    padding = {"applied": False, "mode": None, "assumed": False, "length": 0, "sequences": []}
    if not raw_seqs:
        raise AlignmentError("No sequences were found in the file.")
    if len(raw_seqs) > MAX_SEQUENCES:
        raise AlignmentError(f"Too many sequences ({len(raw_seqs)}). The maximum is {MAX_SEQUENCES}.")
    total = sum(len(s) for s in raw_seqs)
    if total > MAX_TOTAL_RESIDUES:
        raise AlignmentError(f"The alignment contains {total:,} characters; the server limit is {MAX_TOTAL_RESIDUES:,}.")

    seqs, lower, dots = [], False, False
    for i, (sid, raw) in enumerate(zip(ids, raw_seqs)):
        s = re.sub(r"\s+", "", raw)
        if s.endswith("*"):
            s = s[:-1]
        if s != s.upper():
            lower = True
        if "." in s:
            dots = True
        s = s.upper().replace(".", "-")
        if not s:
            errors.append(f"Sequence '{sid}' (#{i + 1}) is empty.")
        matches = BAD_CHAR.finditer(s)
        for m, _ in zip(matches, range(3)):
            errors.append(f"Sequence '{sid}': unsupported character '{m.group()}' at alignment position {m.start() + 1}.")
        more_bad = sum(1 for _ in matches)
        if more_bad:
            errors.append(f"Sequence '{sid}': {more_bad} more unsupported characters.")
        seqs.append(s)
        if len(errors) > 25:
            break

    if not errors:
        seqs, padding, pad_warnings = pad_terminal_gaps(ids, seqs, pad_mode, nterm_hints or {}, errors)
        warnings += pad_warnings

    residues = set("".join(seqs)) - {"-"}
    if residues and residues <= NUCLEOTIDES:
        errors.append("The sequences appear to be nucleotides (only A/C/G/T/U/N). A protein alignment is required.")

    if errors:
        raise AlignmentError("The alignment failed validation.", errors)

    length = len(seqs[0])
    if length > MAX_ALIGNMENT_LENGTH:
        raise AlignmentError(f"Alignment too long ({length} positions). The maximum is {MAX_ALIGNMENT_LENGTH}.")
    if lower:
        warnings.append("Lowercase residues were converted to uppercase.")
    if dots:
        warnings.append("'.' characters were interpreted as gaps.")
    if len(seqs) == 1:
        warnings.append("Only one sequence was found.")
    dup = [k for k, v in Counter(ids).items() if v > 1]
    if dup:
        warnings.append(f"Duplicate sequence identifiers: {', '.join(dup[:5])}.")
    grid = np.frombuffer("".join(seqs).encode("ascii"), dtype=np.uint8).reshape(len(seqs), length)
    empty_cols = int((grid == ord("-")).all(axis=0).sum())
    del grid
    if empty_cols:
        warnings.append(f"{empty_cols} alignment column(s) contain only gaps.")
    unknown = residues - set("ACDEFGHIKLMNPQRSTVWY")
    if unknown:
        warnings.append(f"Ambiguous/non-standard residues present ({''.join(sorted(unknown))}); they are shown as labels without a physicochemical symbol.")
    padding["length"] = length
    if with_padding:
        return list(ids), seqs, warnings, padding
    return list(ids), seqs, warnings


def parse_alignment_text(text, filename="alignment.fasta", pad_mode="auto"):
    ext = os.path.splitext(filename or "")[1].lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise AlignmentError(
            f"Unsupported file extension '{ext}'.",
            [f"Accepted extensions: {', '.join(sorted(ALLOWED_EXTENSIONS))}."],
        )
    if not text.strip():
        raise AlignmentError("The file is empty.")
    fmt = detect_format(text)
    warnings = []
    if ext == ".pir" and fmt != "pir":
        warnings.append(f"File has .pir extension but its content was detected as {FORMAT_LABELS[fmt]}.")
    if ext in (".fasta", ".fa", ".faa") and fmt != "fasta":
        warnings.append(f"File has {ext} extension but its content was detected as {FORMAT_LABELS[fmt]}.")
    records = _read_records(text, fmt)
    if pad_mode not in PAD_MODES:
        raise AlignmentError(f"Unknown padding mode '{pad_mode}'.", [f"Use one of: {', '.join(PAD_MODES)}."])
    ids = [(r.id or f"seq_{i + 1}") for i, r in enumerate(records)]
    hints = {}
    for sid, r in zip(ids, records):
        m = NTERM_TAG.search(r.description or "")
        if m:
            hints[sid] = int(m.group(1))
    ids, seqs, more, padding = validate_sequences(ids, [str(r.seq) for r in records], pad_mode, hints, with_padding=True)
    return {
        "filename": filename,
        "format": FORMAT_LABELS[fmt],
        "num_sequences": len(seqs),
        "length": len(seqs[0]),
        "ids": ids,
        "sequences": seqs,
        "warnings": warnings + more,
        "padding": padding,
    }


def parse_alignment_file(path, filename, pad_mode="auto"):
    with open(path, "rb") as fh:
        data = fh.read()
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = data.decode("latin-1")
        except UnicodeDecodeError:
            raise AlignmentError("The file is not a text file.")
    del data  # keep a single in-memory copy of the upload while parsing
    if "\x00" in text:
        raise AlignmentError("The file appears to be binary, not a text alignment.")
    return parse_alignment_text(text, filename, pad_mode)
