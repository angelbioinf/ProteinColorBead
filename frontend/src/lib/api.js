import axios from "axios";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export async function extractError(err) {
  let data = err?.response?.data;
  if (data instanceof Blob) {
    try {
      data = JSON.parse(await data.text());
    } catch {
      data = null;
    }
  }
  const detail = data?.detail;
  if (typeof detail === "string") return { message: detail, errors: [] };
  if (Array.isArray(detail)) return { message: "Invalid request.", errors: detail.map((d) => `${(d.loc || []).join(".")}: ${d.msg}`) };
  if (detail?.message) return { message: detail.message, errors: detail.errors || [] };
  return { message: err?.message || "Unexpected error.", errors: [] };
}

export const fetchSymbols = () => axios.get(`${API}/symbols`).then((r) => r.data);
export const fetchSample = (name) => axios.get(`${API}/samples/${name}`).then((r) => r.data);

export function uploadAlignment(file, padding = "auto") {
  const fd = new FormData();
  fd.append("file", file);
  return axios.post(`${API}/alignment/parse`, fd, { params: { padding } }).then((r) => r.data);
}

export const parseText = (text, filename) => axios.post(`${API}/alignment/parse-text`, { text, filename }).then((r) => r.data);

export const exportFigure = (body) => axios.post(`${API}/export`, body, { responseType: "blob" }).then((r) => r.data);

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
