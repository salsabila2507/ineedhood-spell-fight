import type { CommandIntent, MapperStatus, MicStatus } from "../types";
import { clamp01, matchPattern } from "./patternMatcher";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export interface VoiceEngineCallbacks {
  onInterim: (text: string, volume01: number) => void;
  onCommand: (intent: CommandIntent, text: string, volume01: number, matchedBy: "pattern" | "minilm") => void;
  onMicStatus: (status: MicStatus) => void;
  onMapperStatus: (status: MapperStatus) => void;
}

export class VoiceEngine {
  private callbacks: VoiceEngineCallbacks;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timeDomainData: Uint8Array<ArrayBuffer> | null = null;
  private mediaStream: MediaStream | null = null;
  private recognition: SpeechRecognitionLike | null = null;
  private worker: Worker | null = null;

  private active = false;
  private micStatus: MicStatus = "idle";
  private mapperStatus: MapperStatus = "pattern_only";
  private restartTimer: number | null = null;

  // Volume tracking
  private currentVolume01 = 0;
  private utterancePeak01 = 0;
  private peakHoldTimer = 0;
  private syntheticWaveTimer = 0;
  private waveformBars: number[] = new Array(32).fill(0.04);

  // Deduplication so interim + final don't double-fire the same utterance
  private lastFireTime = 0;
  private lastFiredPhrase = "";
  private nextClassifyId = 1;
  private pendingVolumeById = new Map<number, number>();

  constructor(callbacks: VoiceEngineCallbacks) {
    this.callbacks = callbacks;
  }

  public getAudioContext(): AudioContext | null {
    return this.audioCtx;
  }

  public getWaveform(): readonly number[] {
    return this.waveformBars;
  }

  public getCurrentVolume01(): number {
    return this.currentVolume01;
  }

  public getUtterancePeak01(): number {
    return this.utterancePeak01;
  }

  public getMicStatus(): MicStatus {
    return this.micStatus;
  }

  public getMapperStatus(): MapperStatus {
    return this.mapperStatus;
  }

  public async start(): Promise<AudioContext | null> {
    this.active = true;

    // 1. Unlock AudioContext on user gesture
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxCtor && !this.audioCtx) {
      this.audioCtx = new AudioCtxCtor();
    }
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }

    // 2. Start MiniLM Web Worker in background (non-blocking)
    this.initWorker();

    // 3. Request Microphone for Web Audio AnalyserNode (60fps volume/waveform)
    await this.initMicAudio();

    // 4. Start Web Speech API (en-US, continuous + interim)
    this.initSpeechRecognition();

    return this.audioCtx;
  }

  private initWorker(): void {
    if (this.worker) return;
    try {
      this.worker = new Worker(new URL("./mapper.worker.ts", import.meta.url), {
        type: "module"
      });
      this.worker.addEventListener("message", (event: MessageEvent) => {
        const msg = event.data as
          | { type: "status"; status: MapperStatus }
          | { type: "result"; id: number; intent: CommandIntent | null; confidence: number; rawText: string };

        if (msg.type === "status") {
          this.mapperStatus = msg.status;
          this.callbacks.onMapperStatus(msg.status);
        } else if (msg.type === "result") {
          const vol = this.pendingVolumeById.get(msg.id) ?? Math.max(this.utterancePeak01, 0.35);
          this.pendingVolumeById.delete(msg.id);
          if (msg.intent) {
            this.fireIfFresh(msg.intent, msg.rawText, vol, "minilm");
          }
        }
      });
      this.worker.addEventListener("error", () => {
        this.mapperStatus = "fallback";
        this.callbacks.onMapperStatus("fallback");
      });
      this.worker.postMessage({ type: "init" });
    } catch {
      this.mapperStatus = "fallback";
      this.callbacks.onMapperStatus("fallback");
    }
  }

  private async initMicAudio(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || !this.audioCtx) {
      this.setMicStatus("unsupported");
      return;
    }

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false
        }
      });
      const source = this.audioCtx.createMediaStreamSource(this.mediaStream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.65;
      source.connect(this.analyser);
      this.timeDomainData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
    } catch {
      this.setMicStatus("denied");
    }
  }

  private initSpeechRecognition(): void {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechCtor) {
      if (this.micStatus !== "denied") {
        this.setMicStatus("unsupported");
      }
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      if (this.micStatus !== "denied") {
        this.setMicStatus("listening");
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        this.setMicStatus("denied");
        this.active = false;
      }
    };

    rec.onend = () => {
      if (!this.active || this.micStatus === "denied") return;
      if (this.restartTimer !== null) {
        window.clearTimeout(this.restartTimer);
      }
      this.restartTimer = window.setTimeout(() => {
        if (!this.active) return;
        try {
          rec.start();
        } catch {
          // Ignore already-started race on iOS Safari/Chrome
        }
      }, 220);
    };

    rec.onresult = (ev) => {
      let interimChunk = "";
      let finalChunk = "";

      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const transcript = res[0]?.transcript?.trim() ?? "";
        if (!transcript) continue;
        if (res.isFinal) {
          finalChunk += (finalChunk ? " " : "") + transcript;
        } else {
          interimChunk += (interimChunk ? " " : "") + transcript;
        }
      }

      const activeVol = Math.max(this.utterancePeak01, this.currentVolume01, 0.25);

      if (interimChunk) {
        this.callbacks.onInterim(interimChunk, activeVol);
        // Fast-trigger clear deterministic commands on interim for crisp combat feel
        const quick = matchPattern(interimChunk);
        if (quick.intent) {
          this.fireIfFresh(quick.intent, interimChunk, activeVol, "pattern");
        }
      }

      if (finalChunk) {
        this.processTranscript(finalChunk, activeVol);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      // Ignore start race
    }
  }

  /**
   * Processes any transcript (real mic or debug hook) through Pattern Matcher -> MiniLM Worker.
   */
  public processTranscript(text: string, overrideVolume01?: number): void {
    const vol = clamp01(
      overrideVolume01 !== undefined
        ? overrideVolume01
        : Math.max(this.utterancePeak01, this.currentVolume01, 0.35)
    );

    // Update visual waveform pulse when triggered programmatically
    if (overrideVolume01 !== undefined) {
      this.currentVolume01 = vol;
      this.utterancePeak01 = vol;
      this.peakHoldTimer = 0.85;
      this.syntheticWaveTimer = 0.45;
      for (let i = 0; i < this.waveformBars.length; i++) {
        const distFromCenter = Math.abs(i - (this.waveformBars.length - 1) / 2) / (this.waveformBars.length / 2);
        const envelope = Math.max(0.15, 1 - distFromCenter * 0.85);
        this.waveformBars[i] = clamp01(vol * envelope * (0.65 + Math.random() * 0.45));
      }
    }

    const patternHit = matchPattern(text);
    if (patternHit.intent) {
      this.fireIfFresh(patternHit.intent, text, vol, "pattern");
      return;
    }

    // Free-form English fallback via local MiniLM Web Worker
    if (this.worker && this.mapperStatus === "minilm_ready") {
      const id = this.nextClassifyId++;
      this.pendingVolumeById.set(id, vol);
      this.worker.postMessage({ type: "classify", id, text });
    }
  }

  private fireIfFresh(
    intent: CommandIntent,
    rawText: string,
    volume01: number,
    matchedBy: "pattern" | "minilm"
  ): void {
    const now = performance.now();
    const norm = rawText.toLowerCase().trim();
    if (now - this.lastFireTime < 650 && (norm === this.lastFiredPhrase || norm.includes(this.lastFiredPhrase))) {
      return;
    }
    this.lastFireTime = now;
    this.lastFiredPhrase = norm;
    this.callbacks.onCommand(intent, rawText, clamp01(volume01), matchedBy);
  }

  /**
   * Called every animation frame (60fps) to update RMS/dB Voice Power & waveform bars.
   */
  public sampleAudio(dt: number): void {
    if (this.syntheticWaveTimer > 0) {
      this.syntheticWaveTimer = Math.max(0, this.syntheticWaveTimer - dt);
    } else if (this.analyser && this.timeDomainData) {
      this.analyser.getByteTimeDomainData(this.timeDomainData);
      let sumSq = 0;
      for (let i = 0; i < this.timeDomainData.length; i++) {
        const centered = (this.timeDomainData[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / this.timeDomainData.length);
      // Map RMS (-52dB .. -6dB) to 0..1
      const db = 20 * Math.log10(Math.max(rms, 0.0001));
      const normalized = clamp01((db + 50) / 42);

      this.currentVolume01 = this.currentVolume01 * 0.72 + normalized * 0.28;
      if (normalized > this.utterancePeak01) {
        this.utterancePeak01 = normalized;
        this.peakHoldTimer = 0.75;
      }

      // Build 32 mirrored waveform bars
      const step = Math.floor(this.timeDomainData.length / this.waveformBars.length);
      for (let i = 0; i < this.waveformBars.length; i++) {
        const sample = Math.abs((this.timeDomainData[i * step] - 128) / 128);
        const boosted = clamp01(sample * 3.4);
        this.waveformBars[i] = this.waveformBars[i] * 0.55 + Math.max(0.04, boosted) * 0.45;
      }
    } else {
      // Smooth idle decay when no mic stream is active (e.g. headless test or mic denied)
      this.currentVolume01 = Math.max(0, this.currentVolume01 - dt * 0.9);
      for (let i = 0; i < this.waveformBars.length; i++) {
        const target = 0.04 + this.currentVolume01 * 0.65;
        this.waveformBars[i] = this.waveformBars[i] * 0.85 + target * 0.15;
      }
    }

    if (this.peakHoldTimer > 0) {
      this.peakHoldTimer -= dt;
    } else {
      this.utterancePeak01 = Math.max(this.currentVolume01, this.utterancePeak01 - dt * 0.75);
    }
  }

  public stop(): void {
    this.active = false;
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.recognition?.stop();
    } catch {
      // Ignore stop race
    }
    this.mediaStream?.getTracks().forEach((t) => t.stop());
  }

  private setMicStatus(status: MicStatus): void {
    this.micStatus = status;
    this.callbacks.onMicStatus(status);
  }
}
