# Example alignments

Real protein multiple sequence alignments for trying ProteinColorBead. Upload any `.fasta` file below in the **MSA Visualizer** (all are already aligned; ProteinColorBead never realigns).

| File | Pfam family | Sequences | Columns | Useful for |
|---|---|---|---|---|
| `PF00034_cytochrome_c_seed.fasta` | PF00034.27 Cytochrome c (Cytochrom_C) | 46 | 156 | conserved CxxCH haem-binding motif (sulfur-containing C, positively ionizable H), many gaps |
| `PF00042_globin_seed.fasta` | PF00042.29 Globin | 73 | 141 | conserved proximal histidine and hydrophobic haem pocket; contains B/Z ambiguity codes (shown as grey labels) |
| `PF00046_homeodomain_seed.fasta` | PF00046.36 Homeodomain | 136 | 66 | many sequences, strongly conserved basic (K, R) and aromatic (W, F) positions |

## Source and licence

- Source: Pfam **seed** alignments, downloaded from the InterPro API in June 2026, for example
  `https://www.ebi.ac.uk/interpro/api/entry/pfam/PF00034/?annotation=alignment:seed`.
  The original Stockholm files (with all Pfam annotation, authors and references) are kept unchanged in [`source/`](source/).
- Pfam and InterPro data are freely available under the Creative Commons Zero (CC0 1.0) public domain dedication.
- Please cite Pfam when you use these alignments: Mistry J. et al. (2021) Pfam: The protein families database in 2021. *Nucleic Acids Research* 49(D1):D412–D419. doi:10.1093/nar/gkaa913; and InterPro: Paysan-Lafosse T. et al. (2023) InterPro in 2022. *Nucleic Acids Research* 51(D1):D418–D427. doi:10.1093/nar/gkac993.

## Conversion

The FASTA files were produced from the Stockholm files with Biopython (`Bio.AlignIO`): sequence identifiers (`name/start-end`) kept as in Pfam, `.` gap characters written as `-`, and lowercase insert-state residues written in uppercase. Column order and residues are otherwise unchanged. The Stockholm originals are reference copies; upload the FASTA files (the uploader accepts `.fasta`, `.fa`, `.faa`, `.pir`, `.msa`, `.aln`).
