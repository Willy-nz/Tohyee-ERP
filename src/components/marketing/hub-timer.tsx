"use client";

import { Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { clockWords, type FocusTimer, pauseTimer, readTimer, resumeTimer, startTimer, TIMER_MINUTES, timeLeft } from "@/lib/marketing/timer-rules";
import styles from "./hub.module.css";

/** What the browser keeps, or nothing when it won't. */
function keep(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Kept only while the page is open, then.
  }
}
function kept(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

const SOUND = "tohyee.marketing.timer-sound";

/** Two soft notes. Browsers only allow sound after a tap on the page. */
function chime(audio: AudioContext | null): void {
  if (!audio || audio.state !== "running") return;
  [523.25, 659.25].forEach((pitch, at) => {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const from = audio.currentTime + at * 0.35;
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(0, from);
    volume.gain.linearRampToValueAtTime(0.08, from + 0.05);
    volume.gain.exponentialRampToValueAtTime(0.0001, from + 1.2);
    note.connect(volume).connect(audio.destination);
    note.start(from);
    note.stop(from + 1.3);
  });
}

/** 15, 25 or 50 minutes on one step (MKT31). `place` keeps one person's timer in one organisation apart from another's. */
export function FocusTimerBox({ place, step, busy, onStart, onDone }: { place: string; step: { id: string; words: string } | null; busy: boolean; onStart: (stepId: string) => void; onDone: (stepId: string) => Promise<boolean> }) {
  const key = `tohyee.marketing.timer.${place}`;
  const [timer, setTimer] = useState<FocusTimer | null>(() => readTimer(kept(key)));
  const [now, setNow] = useState(() => Date.now());
  const [minutes, setMinutes] = useState<number>(25);
  const [sound, setSound] = useState(() => kept(SOUND) === "on");
  const audio = useRef<AudioContext | null>(null);
  const left = timer ? timeLeft(timer, now) : 0;
  const running = timer !== null && timer.endsAt !== null && left > 0;

  function change(next: FocusTimer | null) {
    setNow(Date.now());
    setTimer(next);
    keep(key, next ? JSON.stringify(next) : null);
  }
  function wakeSound() {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    } catch {
      // No sound on this browser.
    }
  }
  useEffect(() => {
    if (!running || !timer?.endsAt) return;
    const ends = timer.endsAt;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= ends && sound) chime(audio.current);
    };
    const every = window.setInterval(tick, 1000);
    // A sleeping tab catches up as soon as it's looked at.
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(every);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running, timer, sound]);
  // The same organisation open in another tab shows the same timer.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      setNow(Date.now());
      setTimer(readTimer(event.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);
  const title = running ? `${clockWords(left)} ${timer.words}` : null;
  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
  useEffect(() => () => void audio.current?.close(), []);

  const soundButton = (
    <button type="button" className={styles.icon} aria-pressed={sound} aria-label="Sound at the end" title="Sound at the end" onClick={() => { if (!sound) wakeSound(); setSound(!sound); keep(SOUND, sound ? null : "on"); }}>
      {sound ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
    </button>
  );
  if (!timer)
    return step ? (
      <div className={styles.timer}>
        <span className={styles.lengths} role="group" aria-label="Minutes">
          {TIMER_MINUTES.map((each) => <button key={each} type="button" aria-pressed={minutes === each} onClick={() => setMinutes(each)}>{each}</button>)}
        </span>
        <Button onClick={() => { if (sound) wakeSound(); change(startTimer(step, minutes, Date.now())); onStart(step.id); }}><Play size={16} aria-hidden="true" />Focus</Button>
        {soundButton}
      </div>
    ) : null;
  if (left <= 0)
    return (
      <div className={styles.timer} role="alert">
        <strong>Done? <span className={styles.said}>{timer.words}</span></strong>
        <Button disabled={busy} onClick={() => void onDone(timer.stepId).then((ticked) => { if (ticked) change(null); })}>Yes</Button>
        <Button variant="secondary" onClick={() => change(null)}>Not yet</Button>
      </div>
    );
  return (
    <div className={styles.timer}>
      <span className={styles.clock} role="timer">{clockWords(left)}</span>
      <span className={styles.timing}>{timer.words}</span>
      <button type="button" className={styles.icon} aria-label={running ? "Pause" : "Carry on"} title={running ? "Pause" : "Carry on"} onClick={() => change(running ? pauseTimer(timer, Date.now()) : resumeTimer(timer, Date.now()))}>
        {running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
      <button type="button" className={styles.icon} aria-label="Stop" title="Stop" onClick={() => change(null)}><Square size={18} aria-hidden="true" /></button>
      {soundButton}
    </div>
  );
}

export { keep, kept };
