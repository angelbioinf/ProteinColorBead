// Edit this file to customise the About page (authorship, affiliation, citation, acknowledgments).
export const ABOUT = {
  projectName: "ProteinColorBead",
  version: "1.0.0",
  summary:
    "A visualization tool for pre-aligned protein sequences. Each residue is represented by a physicochemically inspired symbol, where shape, size, and color encode the amino acid's properties.",
  authors: [
    { name: "Angel Gonzalez Wong", role: "Method design and original Python implementation", email: "Angel.Gonzalez@uab.cat" },
  ],
  affiliation: {
    lines: [
      "Laboratori de Medicina Computacional",
      "Unitat de Bioestadistica. Facultat de Medicina",
      "Universitat Autonoma de Barcelona",
      "08193 Bellaterra. Barcelona. Spain",
    ],
    url: "http://lmc.uab.cat",
  },
  citation:
    "[Author A, Author B]. ProteinColorBead: a physicochemical symbol representation of multiple sequence alignments. [Journal], [Year]. doi:[DOI]",
  bibtex: `@article{venn_msa_visualizer,
  title   = {ProteinColorBead},
  author  = {[Author A] and [Author B]},
  journal = {[Journal]},
  year    = {[Year]},
  doi     = {[DOI]}
}`,
  acknowledgments: [
    "Biopython (Cock et al., 2009, Bioinformatics 25:1422-1423) for sequence alignment parsing.",
    "Matplotlib (Hunter, 2007, Computing in Science & Engineering 9:90-95) for publication figure generation.",
    "Spanish Ministry of Economy and Innovation PID2020-113430RB-I00, PID2021-126600OB-I00, PDC2022- 133171-I00, PID2022-140912OB-I00 and Generalitat de Catalunya No.2021SGR00304.",
  ],
  contact: "angelbioinf@gmail.com",
};
