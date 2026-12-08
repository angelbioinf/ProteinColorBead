// Deployment base path taken from the build-time PUBLIC_URL ("" at the server root, e.g. "/proteincb" under a subpath).
export const basePath = (publicUrl = process.env.PUBLIC_URL || "") =>
  publicUrl.replace(/^[a-z]+:\/\/[^/]+/i, "").replace(/\/+$/, "");

export const BASE_PATH = basePath();

// URL of a file in frontend/public, e.g. asset("/images/figure.webp").
export const asset = (path, base = BASE_PATH) => `${base}${path}`;
