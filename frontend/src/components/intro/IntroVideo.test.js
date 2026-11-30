import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { VideoOverview, WatchIntroVideoButton } from "./IntroVideo";
import { VIDEO_ROUTE, VIDEO_SECTION_ID, loadSubtitleUrl, videoAssets } from "@/lib/introVideo";

// Jest 27 cannot resolve react-router-dom's package exports; its components come from react-router itself.
jest.mock("react-router-dom", () => {
  const { TextEncoder, TextDecoder } = require("util");
  Object.assign(global, { TextEncoder, TextDecoder });
  return require("react-router");
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host, root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve("WEBVTT\n") }));
  URL.createObjectURL = jest.fn(() => "blob:subtitles");
  URL.revokeObjectURL = jest.fn();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = async (ui, opts = {}) => {
  await act(async () => root.render(<MemoryRouter {...opts}>{ui}</MemoryRouter>));
};

test("video assets are local and follow the deployment base path", () => {
  expect(videoAssets("")).toEqual({
    mp4: "/media/ProteinColorBead_introduction.mp4",
    vtt: "/media/ProteinColorBead_introduction_en.vtt",
    poster: "/media/ProteinColorBead_introduction_poster.jpg",
  });
  const uab = videoAssets("/proteincb");
  Object.values(uab).forEach((u) => expect(u.startsWith("/proteincb/media/")).toBe(true));
  expect(VIDEO_ROUTE).toBe("/docs#video-demonstration");
});

test("homepage button links to the Video demonstration anchor in the same tab", async () => {
  await render(<WatchIntroVideoButton />);
  const a = host.querySelector('[data-testid="watch-intro-video-button"]');
  expect(a.tagName).toBe("A");
  expect(a.getAttribute("href")).toBe("/docs#video-demonstration");
  expect(a.getAttribute("target")).toBeNull();
  expect(a.textContent.trim()).toBe("Watch demo video");
});

test("homepage button keeps the /proteincb deployment prefix", async () => {
  await render(<Routes><Route path="*" element={<WatchIntroVideoButton />} /></Routes>, { basename: "/proteincb", initialEntries: ["/proteincb/"] });
  const a = host.querySelector('[data-testid="watch-intro-video-button"]');
  expect(a.getAttribute("href")).toBe("/proteincb/docs#video-demonstration");
});

test("Video demonstration uses a native player without autoplay, loop or preloading", async () => {
  await render(<VideoOverview />);
  const section = host.querySelector(`#${VIDEO_SECTION_ID}`);
  expect(section.querySelector("h2").textContent).toBe("Video demonstration");
  const v = section.querySelector("video");
  expect(v.hasAttribute("controls")).toBe(true);
  expect(v.getAttribute("preload")).toBe("none");
  expect(v.hasAttribute("autoplay")).toBe(false);
  expect(v.hasAttribute("loop")).toBe(false);
  expect(v.getAttribute("poster")).toBe("/media/ProteinColorBead_introduction_poster.jpg");
  const src = v.querySelector("source");
  expect(src.getAttribute("type")).toBe("video/mp4");
  expect(src.getAttribute("src")).toBe("/media/ProteinColorBead_introduction.mp4");
  const track = v.querySelector("track");
  expect(track.getAttribute("kind")).toBe("subtitles");
  expect(track.getAttribute("srclang")).toBe("en");
  expect(track.getAttribute("label")).toBe("English");
  expect(track.hasAttribute("default")).toBe(false);
  expect(v.querySelectorAll("track")).toHaveLength(1);
  expect(track.getAttribute("src")).toBe("blob:subtitles");
});

test("subtitle loader falls back to the file URL when the request fails", async () => {
  global.fetch = jest.fn(() => Promise.reject(new Error("offline")));
  await expect(loadSubtitleUrl("/media/x.vtt")).resolves.toBe("/media/x.vtt");
  global.fetch = jest.fn(() => Promise.resolve({ ok: false }));
  await expect(loadSubtitleUrl("/media/x.vtt")).resolves.toBe("/media/x.vtt");
});
