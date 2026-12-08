import { asset, basePath } from "./basePath";

describe("deployment base path", () => {
  test("root deployment has an empty base path", () => {
    expect(basePath("")).toBe("");
    expect(basePath("/")).toBe("");
    expect(asset("/LICENSE.txt", basePath(""))).toBe("/LICENSE.txt");
  });

  test("subpath deployment prefixes routes and public files", () => {
    expect(basePath("/proteincb")).toBe("/proteincb");
    expect(basePath("/proteincb/")).toBe("/proteincb");
    expect(asset("/images/figure.webp", basePath("/proteincb"))).toBe("/proteincb/images/figure.webp");
  });

  test("an absolute PUBLIC_URL keeps only its path", () => {
    expect(basePath("https://example.org/tools/pcb/")).toBe("/tools/pcb");
    expect(basePath("https://example.org")).toBe("");
  });
});
