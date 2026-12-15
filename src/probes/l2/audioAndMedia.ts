import { fnv1aHash, safeTry } from "@/core/runner";
import { UnsupportedError, type ProbeDefinition } from "@/core/types";

async function runOfflineAudioHash(): Promise<{ hash: string; sampleRate: number }> {
  const w = window as unknown as {
    OfflineAudioContext?: typeof OfflineAudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const OfflineCtx = w.OfflineAudioContext || w.webkitOfflineAudioContext;
  if (!OfflineCtx) throw new UnsupportedError("OfflineAudioContext unsupported");

  const ctx = new OfflineCtx(1, 4410, 44100);
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(10000, ctx.currentTime);
  const comp = ctx.createDynamicsCompressor();
  osc.connect(comp);
  comp.connect(ctx.destination);
  osc.start(0);
  const buffer = await ctx.startRendering();
  const data = buffer.getChannelData(0);
  let sum = 0;
  for (let i = 1000; i < 2000; i++) {
    sum += Math.abs(data[i]);
  }
  return {
    hash: fnv1aHash(sum.toFixed(12)),
    sampleRate: ctx.sampleRate,
  };
}

export const l2AudioAndMediaProbes: ProbeDefinition[] = [
  {
    id: "l2-webaudio",
    name: "WebAudio Specs & Fingerprint",
    layer: "l2",
    category: "WebAudio & Speech",
    tags: ["audio", "webaudio", "audiocontext", "fingerprint", "samplerate"],
    summary: "Silent OfflineAudioContext render hash + audio hardware sample rate.",
    explanation:
      "Renders a silent 0.1s oscillator through a DynamicsCompressor offline to inspect audio DSP floating-point differences, and reads AudioContext hardware specs before immediately closing the context.",
    privacyNote:
      "AudioContext fingerprints differentiate OS audio stacks and browser DSP implementations without playing any sound.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `const ctx = new OfflineAudioContext(1, 4410, 44100);
const osc = ctx.createOscillator();
osc.connect(ctx.destination);
osc.start(0);
const buf = await ctx.startRendering();`,
    detect: async () => {
      const w = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const AudioCtor = w.AudioContext || w.webkitAudioContext;
      let hwSampleRate: number | string = "N/A";
      let maxChannels: number | string = "N/A";
      let baseLatency: string = "N/A";

      if (AudioCtor) {
        try {
          const ac = new AudioCtor();
          hwSampleRate = `${ac.sampleRate} Hz`;
          maxChannels = ac.destination?.maxChannelCount ?? "N/A";
          baseLatency =
            typeof ac.baseLatency === "number"
              ? `${(ac.baseLatency * 1000).toFixed(2)} ms`
              : "N/A";
          await ac.close().catch(() => {});
        } catch {
          // may be blocked by autoplay policy
        }
      }

      const offline1 = await runOfflineAudioHash();
      const offline2 = await runOfflineAudioHash();
      const randomized = offline1.hash !== offline2.hash;
      const inferred = randomized
        ? "Audio Fingerprint Noise Active"
        : `Deterministic Audio Stack (${hwSampleRate}, ${maxChannels} ch)`;
      return {
        display: `${inferred} · Hash #${offline1.hash}`,
        flagged: randomized,
        details: {
          "Inferred Audio Profile": inferred,
          "How It Was Inferred":
            "Rendered a silent 10kHz triangle wave through a DynamicsCompressor twice; differing hashes indicate anti-fingerprinting noise, while stable hashes distinguish OS/browser DSP math.",
          "Offline DSP Hash #1": `#${offline1.hash}`,
          "Offline DSP Hash #2": `#${offline2.hash}`,
          "Hardware Sample Rate": hwSampleRate,
          "Max Audio Channels": maxChannels,
          "Base Latency": baseLatency,
        },
      };
    },
  },
  {
    id: "l2-speech-voices",
    name: "Speech Synthesis Voices",
    layer: "l2",
    category: "WebAudio & Speech",
    tags: ["speech", "tts", "voices", "fingerprint", "os"],
    summary: "Passive list of OS text-to-speech voices exposed via speechSynthesis.",
    explanation:
      "window.speechSynthesis.getVoices() exposes installed OS and browser TTS voice packs (e.g. Microsoft David, Apple Samantha, Google US English) with zero permissions—making it a surprisingly strong OS & locale fingerprint.",
    privacyNote:
      "Installed voice packs vary widely by OS language packs and browser vendor.",
    standard: "standard",
    updateMode: "hook",
    lazy: true,
    code: `const voices = window.speechSynthesis.getVoices();
console.log(voices.length, voices.map(v => v.name));`,
    detect: () => {
      if (typeof window === "undefined" || !window.speechSynthesis?.getVoices) {
        throw new UnsupportedError("SpeechSynthesis API unsupported");
      }
      const voices = window.speechSynthesis.getVoices();
      const sample = voices
        .slice(0, 4)
        .map((v) => `${v.name} (${v.lang})`)
        .join(", ");
      const localCount = voices.filter((v) => v.localService).length;
      return {
        display: voices.length
          ? `${voices.length} voices (${localCount} local) · ${voices[0].name}`
          : "0 voices loaded yet (async)",
        details: {
          "Total Voices": voices.length,
          "Local OS Voices": localCount,
          "Remote Cloud Voices": voices.length - localCount,
          "Sample": sample || "None yet",
        },
      };
    },
    subscribe: (emit) => {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      const onVoices = () => {
        const voices = safeTry(() => window.speechSynthesis.getVoices(), []);
        const localCount = voices.filter((v) => v.localService).length;
        emit({
          display: voices.length
            ? `${voices.length} voices (${localCount} local) · ${voices[0].name}`
            : "0 voices available",
          details: {
            "Total Voices": voices.length,
            "Local OS Voices": localCount,
            "Sample": voices.slice(0, 5).map((v) => `${v.name} (${v.lang})`).join(", ") || "None",
          },
        });
      };
      try {
        window.speechSynthesis.addEventListener("voiceschanged", onVoices);
        return () => window.speechSynthesis.removeEventListener("voiceschanged", onVoices);
      } catch {
        return;
      }
    },
  },
  {
    id: "l2-video-codecs",
    name: "Video Codec Matrix",
    layer: "l2",
    category: "Media, Codecs & DRM",
    tags: ["video", "codec", "h264", "hevc", "h265", "vp9", "av1", "mp4", "webm"],
    summary: "Checks playback support for H.264, H.265/HEVC, VP8, VP9, AV1, and Theora.",
    explanation:
      "Codec support varies greatly between open-source Linux Chromium builds, proprietary Chrome/Edge/Safari builds (H.264/HEVC), and embedded CEF WebViews.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `const v = document.createElement("video");
v.canPlayType('video/mp4; codecs="av01.0.04M.08"'); // AV1
v.canPlayType('video/mp4; codecs="avc1.42E01E"');   // H.264`,
    detect: () => {
      if (typeof document === "undefined") throw new UnsupportedError("DOM unavailable");
      const v = document.createElement("video");
      if (!v.canPlayType) throw new UnsupportedError("HTML5 Video unsupported");
      const codecs: [string, string][] = [
        ["H.264", 'video/mp4; codecs="avc1.42E01E"'],
        ["HEVC", 'video/mp4; codecs="hvc1.1.6.L93.B0"'],
        ["VP8", 'video/webm; codecs="vp8"'],
        ["VP9", 'video/webm; codecs="vp9"'],
        ["AV1", 'video/mp4; codecs="av01.0.04M.08"'],
        ["Theora", 'video/ogg; codecs="theora"'],
      ];
      const details: Record<string, string> = {};
      const summaryParts: string[] = [];
      codecs.forEach(([name, mime]) => {
        const res = safeTry(() => v.canPlayType(mime), "");
        details[name] = res || "unsupported";
        if (name !== "Theora") {
          summaryParts.push(`${res ? "✓" : "✕"} ${name}`);
        }
      });
      return {
        display: summaryParts.join("  "),
        details,
      };
    },
  },
  {
    id: "l2-audio-codecs",
    name: "Audio Codec & Image Format Matrix",
    layer: "l2",
    category: "Media, Codecs & DRM",
    tags: ["audio", "aac", "opus", "flac", "mp3", "webp", "avif", "codec"],
    summary: "Checks AAC, MP3, Opus, Vorbis, FLAC playback plus WebP/AVIF canvas encoding.",
    explanation:
      "Tests HTML5 audio codec decoding alongside browser support for modern compressed image formats.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `const a = document.createElement("audio");
a.canPlayType('audio/ogg; codecs="opus"');
a.canPlayType("audio/flac");`,
    detect: () => {
      if (typeof document === "undefined") throw new UnsupportedError("DOM unavailable");
      const a = document.createElement("audio");
      if (!a.canPlayType) throw new UnsupportedError("HTML5 Audio unsupported");
      const codecs: [string, string][] = [
        ["AAC", 'audio/mp4; codecs="mp4a.40.2"'],
        ["MP3", "audio/mpeg"],
        ["Opus", 'audio/ogg; codecs="opus"'],
        ["Vorbis", 'audio/ogg; codecs="vorbis"'],
        ["FLAC", "audio/flac"],
        ["WAV", 'audio/wav; codecs="1"'],
      ];
      const details: Record<string, string> = {};
      const parts: string[] = [];
      codecs.forEach(([name, mime]) => {
        const res = safeTry(() => a.canPlayType(mime), "");
        details[name] = res || "unsupported";
        parts.push(`${res ? "✓" : "✕"} ${name}`);
      });
      const webpEncode = safeTry(() => {
        const c = document.createElement("canvas");
        c.width = 2;
        c.height = 2;
        return c.toDataURL("image/webp").indexOf("data:image/webp") === 0;
      }, false);
      details["Canvas WebP Export"] = webpEncode ? "Supported" : "Unsupported";
      return {
        display: parts.slice(0, 5).join("  "),
        details,
      };
    },
  },
  {
    id: "l2-drm-eme",
    name: "DRM / EME Key Systems",
    layer: "l2",
    category: "Media, Codecs & DRM",
    tags: ["drm", "eme", "widevine", "playready", "fairplay", "netflix", "encrypted"],
    summary: "Checks Widevine, PlayReady, FairPlay, and ClearKey DRM availability.",
    explanation:
      "Encrypted Media Extensions (navigator.requestMediaKeySystemAccess) determine whether streaming services can play protected HD/4K streams in this browser.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `await navigator.requestMediaKeySystemAccess("com.widevine.alpha", [{
  initDataTypes: ["cenc"],
  videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }]
}]);`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.requestMediaKeySystemAccess) {
        throw new UnsupportedError("EME (DRM) API unsupported");
      }
      const config = [
        {
          initDataTypes: ["cenc"],
          videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }],
        },
      ];
      const systems: [string, string][] = [
        ["Widevine", "com.widevine.alpha"],
        ["PlayReady", "com.microsoft.playready"],
        ["FairPlay", "com.apple.fps.1_0"],
        ["ClearKey", "org.w3.clearkey"],
      ];
      const details: Record<string, string> = {};
      const supported: string[] = [];
      await Promise.all(
        systems.map(async ([label, id]) => {
          try {
            await navigator.requestMediaKeySystemAccess(id, config);
            details[label] = "Supported";
            supported.push(label);
          } catch {
            details[label] = "Unavailable";
          }
        })
      );
      return {
        display: supported.length ? supported.join(" · ") : "No EME key systems available",
        details,
      };
    },
  },
];
