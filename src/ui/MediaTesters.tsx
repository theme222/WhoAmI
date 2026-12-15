import { useEffect, useRef, useState } from "preact/hooks";

export function CameraTester() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<Record<string, string>>({});

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera API unavailable in this environment (requires HTTPS).");
      return;
    }
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setActive(true);

      const [track] = stream.getVideoTracks();
      const s = track?.getSettings ? track.getSettings() : {};
      const caps =
        track && typeof track.getCapabilities === "function"
          ? (track.getCapabilities() as Record<string, unknown>)
          : {};
      const maxW = (caps.width as { max?: number } | undefined)?.max;
      const maxH = (caps.height as { max?: number } | undefined)?.max;
      const maxFps = (caps.frameRate as { max?: number } | undefined)?.max;

      setMeta({
        Device: track?.label || "Camera",
        Resolution: s.width && s.height ? `${s.width} × ${s.height} px` : "Unknown",
        "Frame Rate": s.frameRate ? `${Number(s.frameRate.toFixed(1))} fps` : "Unknown",
        "Facing Mode": s.facingMode || "N/A",
        "Max Capability": maxW && maxH ? `${maxW}×${maxH}${maxFps ? ` @${Math.round(maxFps)}fps` : ""}` : "Not reported",
      });

      // Attach stream after render commits video element
      setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().catch(() => {});
        }
      }, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open camera");
    }
  };

  return (
    <div class="media-tester">
      <div class="section-label">
        <span>Live Camera Preview</span>
        <button
          type="button"
          class={active ? "pill-secondary" : "pill-action"}
          onClick={active ? stopCamera : () => void startCamera()}
        >
          {active ? "Stop Camera" : "Start Live Video"}
        </button>
      </div>

      {error && <div class="privacy-callout">{error}</div>}

      {active ? (
        <>
          <div class="camera-frame">
            <video ref={videoRef} class="camera-video" autoplay playsinline muted />
          </div>
          <div class="mouse-stats">
            {Object.entries(meta).map(([k, v]) => (
              <span key={k}>
                {k}: <strong>{v}</strong>
              </span>
            ))}
          </div>
        </>
      ) : (
        <div class="media-placeholder">
          Camera is off. Click <strong>Start Live Video</strong> to inspect the live feed and hardware stream specs (stops automatically when you close this modal).
        </div>
      )}
    </div>
  );
}

export function MicrophoneTester() {
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [levelPct, setLevelPct] = useState(0);
  const [peakPct, setPeakPct] = useState(0);
  const [dbStr, setDbStr] = useState("-∞ dB");
  const [meta, setMeta] = useState<Record<string, string>>({});

  const stopMic = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setActive(false);
    setLevelPct(0);
  };

  useEffect(() => () => stopMic(), []);

  const startMic = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Microphone API unavailable in this environment (requires HTTPS).");
      return;
    }
    try {
      stopMic();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const [track] = stream.getAudioTracks();
      const s = (track?.getSettings ? track.getSettings() : {}) as MediaTrackSettings & {
        latency?: number;
      };
      setMeta({
        Device: track?.label || "Microphone",
        "Sample Rate": s.sampleRate ? `${s.sampleRate} Hz` : "Default",
        Channels: s.channelCount ? String(s.channelCount) : "Default",
        "Echo Cancel": String(s.echoCancellation ?? "?"),
        "Noise Suppress": String(s.noiseSuppression ?? "?"),
        "Auto Gain": String(s.autoGainControl ?? "?"),
      });

      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        setActive(true);
        return;
      }

      const ctx = new AudioCtor();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const buf = new Uint8Array(analyser.fftSize);
      setPeakPct(0);
      setActive(true);

      // Lightweight 50ms interval (zero continuous rAF GPU burn)
      timerRef.current = setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const norm = (buf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / buf.length);
        const pct = Math.min(100, Math.round(rms * 260));
        const db = rms > 0.0001 ? `${(20 * Math.log10(rms)).toFixed(1)} dB` : "-∞ dB";
        setLevelPct(pct);
        setPeakPct((prev) => Math.max(prev, pct));
        setDbStr(db);
      }, 50);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open microphone");
    }
  };

  return (
    <div class="media-tester">
      <div class="section-label">
        <span>Live Microphone Amplitude</span>
        <button
          type="button"
          class={active ? "pill-secondary" : "pill-action"}
          onClick={active ? stopMic : () => void startMic()}
        >
          {active ? "Stop Microphone" : "Start Live Mic Meter"}
        </button>
      </div>

      {error && <div class="privacy-callout">{error}</div>}

      {active ? (
        <div class="mic-panel">
          <div class="mic-meter-head">
            <span>Amplitude: <strong>{levelPct}%</strong></span>
            <span>RMS Level: <strong>{dbStr}</strong></span>
            <span>Peak Held: <strong>{peakPct}%</strong></span>
          </div>
          <div class="mic-meter-track" role="meter" aria-valuenow={levelPct} aria-valuemin={0} aria-valuemax={100}>
            <div class="mic-meter-fill" style={{ width: `${levelPct}%` }} />
          </div>
          <div class="mouse-stats">
            {Object.entries(meta).map(([k, v]) => (
              <span key={k}>
                {k}: <strong>{v}</strong>
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div class="media-placeholder">
          Microphone is off. Click <strong>Start Live Mic Meter</strong> to monitor live audio amplitude and inspect hardware DSP settings (AudioContext closes automatically when you close this modal).
        </div>
      )}
    </div>
  );
}
