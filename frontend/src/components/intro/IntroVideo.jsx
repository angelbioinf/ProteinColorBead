import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Block } from "@/components/layout/PageShell";
import { VIDEO_ROUTE, VIDEO_SECTION_ID, loadSubtitleUrl, videoAssets } from "@/lib/introVideo";

export const WatchIntroVideoButton = () => (
  <Button asChild size="lg" variant="outline" data-testid="watch-intro-video-button"
    className="w-full border-blue-600 bg-blue-50/40 text-blue-700 transition-colors hover:bg-blue-50 hover:text-blue-800">
    <Link to={VIDEO_ROUTE}><PlayCircle className="mr-2 h-4 w-4" /> Watch demo video</Link>
  </Button>
);

export const VideoOverview = () => {
  const assets = videoAssets();
  const [vtt, setVtt] = useState(null);
  useEffect(() => {
    let url = null;
    loadSubtitleUrl(assets.vtt).then((u) => { url = u; setVtt(u); });
    return () => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [assets.vtt]);
  return (
    <Block title="Video demonstration" id={VIDEO_SECTION_ID}>
      <p data-testid="video-demonstration-description">Explore the scientific methodology and main features of ProteinColorBead through this video demonstration.</p>
      <video controls preload="none" playsInline poster={assets.poster} data-testid="intro-video-player"
        aria-label="ProteinColorBead demonstration video" className="mx-auto aspect-video w-full rounded-md border border-slate-200 bg-slate-900">
        <source src={assets.mp4} type="video/mp4" />
        {vtt && <track kind="subtitles" srcLang="en" label="English" src={vtt} data-testid="intro-video-subtitles" />}
        Your browser cannot play this video. <a href={assets.mp4}>Download the MP4 file</a>.
      </video>
    </Block>
  );
};
