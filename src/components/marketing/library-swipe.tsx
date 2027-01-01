"use client";

import { Pause, Play } from "lucide-react";
import { type PointerEvent, type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { type LibraryChoice, type LibraryItem, swipeChoice } from "@/lib/marketing/library-rules";
import { fileUrl } from "./library-shared";
import styles from "./library.module.css";

/** A card that follows the finger: right keeps, left leaves out (MKT47). Up and down still scroll. */
export function SwipeCard({ onChoose, children }: { onChoose: (choice: LibraryChoice) => void; children: ReactNode }) {
  const start = useRef<{ id: number; x: number; y: number; at: number; held: boolean } | null>(null);
  const dragged = useRef(false);
  const [across, setAcross] = useState(0);
  const down = (event: PointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (!event.isPrimary || event.button !== 0) return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, held: false };
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from || from.id !== event.pointerId) return;
    const x = event.clientX - from.x;
    if (!from.held) {
      if (Math.abs(x) < 8 || Math.abs(x) <= Math.abs(event.clientY - from.y)) return;
      from.held = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setAcross(x);
  };
  const up = (event: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from || from.id !== event.pointerId) return;
    start.current = null;
    setAcross(0);
    if (!from.held) return;
    const choice = swipeChoice({ across: event.clientX - from.x, down: event.clientY - from.y, width: event.currentTarget.clientWidth, milliseconds: event.timeStamp - from.at });
    if (choice) onChoose(choice);
  };
  const stop = () => {
    start.current = null;
    setAcross(0);
  };
  return (
    <div
      className={`${styles.card} ${across ? styles.dragging : ""}`}
      style={across ? { transform: `translateX(${across}px) rotate(${across / 40}deg)` } : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={stop}
      // Letting go of a drag isn't a tap on what's under it.
      onClickCapture={(event) => {
        if (!dragged.current) return;
        dragged.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onDragStart={(event) => event.preventDefault()}
    >
      {children}
      {Math.abs(across) > 30 ? <span className={`${styles.says} ${across > 0 ? styles.saysKeep : styles.saysOut}`} aria-hidden="true">{across > 0 ? "Keep" : "Leave out"}</span> : null}
    </div>
  );
}

/** What's being sorted. A clip plays with a tap, so moving along it never fights with swiping. */
export function SortPicture({ organisationId, item }: { organisationId: string; item: LibraryItem }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed || (item.kind === "photo" && !item.hasPicture)) return <p className={styles.cantShow}>{item.name}<br />No picture to show.</p>;
  // eslint-disable-next-line @next/next/no-img-element -- passed through from BooBooHome
  if (item.kind === "photo") return <img src={fileUrl(organisationId, item.id, "large")} alt={item.about || item.name} draggable={false} onError={() => setFailed(true)} />;
  const toggle = () => {
    if (!video.current) return;
    if (video.current.paused) video.current.play().catch(() => undefined);
    else video.current.pause();
  };
  return (
    <>
      <video ref={video} src={fileUrl(organisationId, item.id, "original")} poster={item.hasPicture ? fileUrl(organisationId, item.id, "large") : undefined} playsInline loop preload="metadata" aria-label={item.about || item.name} onClick={toggle} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setFailed(true)} />
      <Button className={styles.playClip} variant="secondary" size="small" aria-label={playing ? "Pause" : "Play"} onClick={toggle}>{playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}</Button>
    </>
  );
}
