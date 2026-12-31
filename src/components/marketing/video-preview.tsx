"use client";
import { useState } from "react";
import { Notice } from "@/components/ui";
import styles from "./marketing.module.css";

export const videoUrl = (organisationId: string, id: string, videoId: string) => `/api/marketing/ads/${id}/video?organisationId=${encodeURIComponent(organisationId)}&v=${videoId}`;
/** Native controls, no autoplay, original framing. Guides are a preview only. */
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
    {failed ? <Notice tone="error">This browser couldn&apos;t play the video. Try an MP4 exported with H.264 video and AAC audio.</Notice> : null}
    <p className={styles.quiet}>{dimensions}{guides ? " · Approximate guides; check the final placement in the publishing app." : ""}</p>
    {caption ? <p className={styles.caption}>{caption}</p> : null}
  </div>;
}
