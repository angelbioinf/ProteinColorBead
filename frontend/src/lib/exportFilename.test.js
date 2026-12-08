import { figureFilename } from "./exportFilename";

describe("exported figure file names", () => {
  test.each([
    ["png", "PF00036_ColorBead_300dpi.png"],
    ["svg", "PF00036_ColorBead.svg"],
    ["pdf", "PF00036_ColorBead.pdf"],
  ])("%s: <name>_ColorBead with the DPI suffix only for PNG", (format, expected) => {
    expect(figureFilename({ filename: "PF00036.fa", format, dpi: 300 })).toBe(expected);
  });

  test.each([
    ["png", "PF00036_ColorBead_pos5-20_600dpi.png"],
    ["svg", "PF00036_ColorBead_pos5-20.svg"],
    ["pdf", "PF00036_ColorBead_pos5-20.pdf"],
  ])("%s: selected region keeps the 1-based position range", (format, expected) => {
    expect(figureFilename({ filename: "PF00036.fa", format, dpi: 600, selection: { r0: 0, r1: 3, c0: 4, c1: 19 } })).toBe(expected);
  });

  test("base name: only the last extension is removed; default is 'alignment'", () => {
    expect(figureFilename({ filename: "my.globins.v2.fasta", format: "pdf", dpi: 300 })).toBe("my.globins.v2_ColorBead.pdf");
    expect(figureFilename({ filename: "", format: "svg", dpi: 300 })).toBe("alignment_ColorBead.svg");
    expect(figureFilename({ filename: undefined, format: "png", dpi: 150 })).toBe("alignment_ColorBead_150dpi.png");
  });

  test("the legacy suffix is gone and the layout does not alter the name", () => {
    for (const format of ["png", "svg", "pdf"]) {
      expect(figureFilename({ filename: "a.aln", format, dpi: 300 })).not.toMatch(/venn/i);
    }
  });
});
