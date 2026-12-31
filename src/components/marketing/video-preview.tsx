"use client";
import { useState } from "react";
import { Notice } from "@/components/ui";
import styles from "./marketing.module.css";

/** The clip itself, passed through from BooBooHome (WPH4). */
export const videoUrl = (organisationId: string, videoId: string, download = false) => `/api/work-photos/${videoId}?${new URLSearchParams({ organisationId, size: "original", ...(download ? { download: "1" } : {}) })}`;

/** The clip an ad uses (MKT18), as it was filmed. The guides are about where Instagram and the like put their own buttons. */
export function VideoPreview({ src, caption, channel }: { src: string; caption: string; channel: string }) {
  const [guides, setGuides] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dimensions, setDimensions] = useState("");
  return <div className={styles.videoPreview}>
    <div className={styles.between}><strong>{channel} preview</strong><label className={styles.inline}><input type="checkbox" checked={guides} onChange={(event) => setGuides(event.target.checked)} /> Safe area</label></div>
    <div className={styles.videoFrame}>
      <video src={src} controls playsInline preload="metadata" onError={() => setFailed(true)} onLoadedMetadata={(event) => { const video = event.currentTarget; setDimensions(`${video.videoWidth} × ${video.videoHeight} · ${Math.round(video.duration)} seconds`); }} aria-label={`${channel} video preview`} />
      {guides ? <div className={styles.safeArea} aria-hidden="true"><span>Keep key text inside</span></div> : null}
    </div>
    {failed ? <Notice tone="error">This video won&apos;t play here. BooBooHome may be off, the clip may have left its Work folder, or this browser can&apos;t play that kind of video.</Notice> : null}
    <p className={styles.quiet}>{dimensions}{guides ? " · Approximate guides; check the final placement in the publishing app." : ""}</p>
    {caption ? <p className={styles.caption}>{caption}</p> : null}
  </div>;
}
