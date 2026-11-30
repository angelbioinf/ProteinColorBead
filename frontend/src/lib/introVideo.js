// Demonstration video: locally hosted assets, resolved against the deployment base path (e.g. /proteincb).
export const VIDEO_SECTION_ID = "video-demonstration";
export const VIDEO_ROUTE = `/docs#${VIDEO_SECTION_ID}`;

export const videoAssets = (base = process.env.PUBLIC_URL || "") => ({
  mp4: `${base}/media/ProteinColorBead_introduction.mp4`,
  vtt: `${base}/media/ProteinColorBead_introduction_en.vtt`,
  poster: `${base}/media/ProteinColorBead_introduction_poster.jpg`,
});

// Serve the subtitles as text/vtt whatever MIME type the web server assigns to .vtt files.
export const loadSubtitleUrl = async (url) => {
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    return URL.createObjectURL(new Blob([await res.text()], { type: "text/vtt" }));
  } catch {
    return url;
  }
};
