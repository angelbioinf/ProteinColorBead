import os

MAX_UPLOAD_BYTES = int(float(os.environ.get("MAX_UPLOAD_MB", "30")) * 1024 * 1024)
MAX_SEQUENCES = int(os.environ.get("MAX_SEQUENCES", "20000"))
MAX_ALIGNMENT_LENGTH = int(os.environ.get("MAX_ALIGNMENT_LENGTH", "100000"))
MAX_TOTAL_RESIDUES = int(os.environ.get("MAX_TOTAL_RESIDUES", "40000000"))
MAX_CONCURRENT_PARSES = int(os.environ.get("MAX_CONCURRENT_PARSES", "2"))
MAX_EXPORT_CELLS = int(os.environ.get("MAX_EXPORT_CELLS", "200000"))
MAX_EXPORT_PIXELS = int(float(os.environ.get("MAX_EXPORT_MEGAPIXELS", "200")) * 1_000_000)
MAX_CONCURRENT_RENDERS = int(os.environ.get("MAX_CONCURRENT_RENDERS", "2"))
RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "60"))
EXPORT_RATE_LIMIT_PER_MINUTE = int(os.environ.get("EXPORT_RATE_LIMIT_PER_MINUTE", "20"))
UPLOAD_TMP_DIR = os.environ.get("UPLOAD_TMP_DIR") or None

ALLOWED_EXTENSIONS = {".fasta", ".fa", ".faa", ".pir", ".msa", ".aln", ".sto", ".msf"}
FONT_FAMILIES = ["DejaVu Sans", "Liberation Sans", "DejaVu Serif", "Liberation Serif", "DejaVu Sans Mono"]
