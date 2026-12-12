import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Pause, Play } from "lucide-react";
import { computePeaks, decodeAudio, formatTime, getAudioContext } from "../lib/audio";

/* ---------- Static waveform from real samples, with playhead and seeking ---------- */

export function Waveform({
  peaks,
  progress,
  onSeek,
  markers = [],
  label,
  tone = "navy",
}: {
  peaks: number[] | null;
  progress: number; // 0..1
  onSeek?: (fraction: number) => void;
  markers?: Array<{ at: number; tone: "red" | "amber" | "mint"; label: string }>;
  label: string;
  tone?: "navy" | "ivory";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seekFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (!onSeek || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    onSeek(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!onSeek) return;
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === "ArrowRight") onSeek(Math.min(1, progress + step));
    else if (e.key === "ArrowLeft") onSeek(Math.max(0, progress - step));
    else if (e.key === "Home") onSeek(0);
    else return;
    e.preventDefault();
  };
  const max = peaks && peaks.length ? Math.max(0.05, ...peaks) : 1;
  return (
    <div
      ref={ref}
      className={`wave wave-${tone} ${onSeek ? "is-seekable" : ""}`}
      role={onSeek ? "slider" : "img"}
      aria-label={label}
      aria-valuemin={onSeek ? 0 : undefined}
      aria-valuemax={onSeek ? 100 : undefined}
      aria-valuenow={onSeek ? Math.round(progress * 100) : undefined}
      tabIndex={onSeek ? 0 : undefined}
      onPointerDown={seekFromPointer}
      onKeyDown={onKey}
    >
      {peaks ? (
        <svg viewBox={`0 0 ${peaks.length} 100`} preserveAspectRatio="none" aria-hidden="true">
          {peaks.map((p, i) => {
            const h = Math.max(2, (p / max) * 92);
            return (
              <rect
                key={i}
                x={i + 0.18}
                width={0.64}
                y={50 - h / 2}
                height={h}
                className={i / peaks.length < progress ? "played" : ""}
              />
            );
          })}
        </svg>
      ) : (
        <span className="wave-loading">Loading waveform…</span>
      )}
      {markers.map((m) => (
        <span key={m.label} className={`wave-marker ${m.tone}`} style={{ left: `${m.at * 100}%` }} title={m.label}>
          <span>{m.label}</span>
        </span>
      ))}
      <span className="wave-head" style={{ left: `${progress * 100}%` }} aria-hidden="true" />
    </div>
  );
}

/* ---------- Live oscilloscope from an AnalyserNode ---------- */

export function LiveScope({ analyser, active, label }: { analyser: AnalyserNode | null; active: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      c.width = c.clientWidth * dpr;
      c.height = c.clientHeight * dpr;
    };
    resize();
    const data = new Uint8Array(analyser?.fftSize ?? 1024);
    let raf = 0;
    const draw = () => {
      const { width: w, height: h } = c;
      g.clearRect(0, 0, w, h);
      g.lineWidth = 2 * dpr;
      g.strokeStyle = getComputedStyle(c).color;
      g.beginPath();
      if (analyser && active) analyser.getByteTimeDomainData(data);
      else data.fill(128);
      for (let i = 0; i < data.length; i++) {
        const x = (i / (data.length - 1)) * w;
        const y = (data[i] / 255) * h;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      if (active) raf = requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [analyser, active]);
  return <canvas ref={canvas} className="scope" role="img" aria-label={label} />;
}

/* ---------- Playback hook: HTMLAudioElement + analyser + decoded peaks ---------- */

const sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

export function usePlayer(url: string | null, preDecoded?: AudioBuffer | null) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setError(null);
    setPeaks(null);
    if (!url) return;
    const el = new Audio();
    el.preload = "auto";
    el.src = url;
    audio.current = el;
    const onTime = () => setCurrent(el.currentTime);
    const onMeta = () => Number.isFinite(el.duration) && setDuration(el.duration);
    const onEnd = () => setPlaying(false);
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    const onErr = () => setError("This audio can't be played in this browser.");
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("ended", onEnd);
    el.addEventListener("pause", onPause);
    el.addEventListener("play", onPlay);
    el.addEventListener("error", onErr);

    let cancelled = false;
    const apply = (buf: AudioBuffer) => {
      if (cancelled) return;
      setDuration(buf.duration);
      const channels = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
      setPeaks(computePeaks(channels, 160));
    };
    if (preDecoded) apply(preDecoded);
    else
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.arrayBuffer();
        })
        .then(decodeAudio)
        .then(apply)
        .catch(() => !cancelled && setError("The waveform couldn't be generated for this audio."));

    return () => {
      cancelled = true;
      el.pause();
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("ended", onEnd);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("error", onErr);
      el.removeAttribute("src");
      el.load();
      audio.current = null;
      setAnalyser(null);
    };
  }, [url, preDecoded]);

  // Smooth playhead while playing (timeupdate fires only ~4x per second).
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      if (audio.current) setCurrent(audio.current.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const play = useCallback(async () => {
    const el = audio.current;
    if (!el) return;
    try {
      const ctx = getAudioContext();
      if (!sources.has(el)) {
        const node = ctx.createMediaElementSource(el);
        const an = ctx.createAnalyser();
        an.fftSize = 2048;
        node.connect(an);
        an.connect(ctx.destination);
        sources.set(el, node);
        setAnalyser(an);
      }
      if (ctx.state === "suspended") await ctx.resume();
      if (el.ended) el.currentTime = 0;
      await el.play();
    } catch {
      setError("Playback was blocked. Press play again.");
    }
  }, []);

  const pause = useCallback(() => audio.current?.pause(), []);
  const toggle = useCallback(() => (audio.current?.paused ? play() : pause()), [play, pause]);
  const seek = useCallback(
    (fraction: number) => {
      const el = audio.current;
      if (!el || !duration) return;
      el.currentTime = Math.min(duration, Math.max(0, fraction * duration));
      setCurrent(el.currentTime);
    },
    [duration],
  );
  const restart = useCallback(() => {
    if (audio.current) audio.current.currentTime = 0;
    setCurrent(0);
    return play();
  }, [play]);

  return { playing, current, duration, peaks, error, analyser, play, pause, toggle, seek, restart };
}

export function PlayerControls({
  player,
  disabled,
  label = "call audio",
}: {
  player: ReturnType<typeof usePlayer>;
  disabled?: boolean;
  label?: string;
}) {
  const { playing, current, duration, toggle, seek } = player;
  return (
    <div className="player-controls">
      <button className="icon-button play" onClick={toggle} disabled={disabled} aria-label={playing ? `Pause ${label}` : `Play ${label}`}>
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
      </button>
      <span className="time">{formatTime(current)}</span>
      <input
        type="range"
        className="seek"
        min={0}
        max={duration || 0}
        step={0.05}
        value={Math.min(current, duration || 0)}
        disabled={disabled || !duration}
        onChange={(e) => duration && seek(Number(e.target.value) / duration)}
        aria-label={`Seek ${label}`}
      />
      <span className="time">{formatTime(duration)}</span>
    </div>
  );
}
