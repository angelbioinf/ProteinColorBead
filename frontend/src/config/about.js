// Edit this file to customise the About page (authorship, affiliation, citation, acknowledgments).
export const ABOUT = {
  projectName: "ProteinColorBead",
  version: "3.4.0",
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
  software: {
    citationPrefix: "Gonzalez Wong, A. (2026). ProteinColorBead (Version 3.4.0) [Computer software]. Zenodo.",
    doi: "10.5281/zenodo.24984273",
    conceptDoi: "10.5281/zenodo.24984272",
    bibtex: `@software{proteincolorbead_software,
  author  = {Gonzalez Wong, Angel},
  title   = {ProteinColorBead},
  version = {3.4.0},
  year    = {2026},
  doi     = {10.5281/zenodo.24984273},
  url     = {https://github.com/angelbioinf/ProteinColorBead},
  license = {MIT}
}`,
  },
  citation:
    "[Author A, Author B]. ProteinColorBead: a multichannel graphical encoding for protein sequence and multiple sequence alignment visualization. [Journal], [Year]. doi:[DOI]",
  bibtex: `@article{proteincolorbead,
  title   = {ProteinColorBead: a multichannel graphical encoding for protein sequence and multiple sequence alignment visualization},
  author  = {[Author A] and [Author B]},
  journal = {[Journal]},
  year    = {[Year]},
  doi     = {[DOI]}
}`,
  acknowledgments: [
    "Biopython (Cock et al., 2009, Bioinformatics 25:1422-1423) for sequence alignment parsing.",
    "Matplotlib (Hunter, 2007, Computing in Science & Engineering 9:90-95) for publication figure generation.",
    "Spanish Ministry of Economy and Innovation PID2022-140912OB-I00 and Generalitat de Catalunya No.2021SGR00304.",
  ],
  contact: "Angel.Gonzalez@uab.cat",
};
