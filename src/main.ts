import "./style.css";
import { RetroSfx } from "./audio/sfx";
import { GameEngine } from "./game/engine";
import { ArenaRenderer } from "./game/renderer";
import { VoiceEngine } from "./voice/voiceEngine";
import type { MatchStats } from "./types";

const canvas = document.getElementById("arena-canvas") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const splashOverlay = document.getElementById("splash-overlay") as HTMLDivElement;
const endOverlay = document.getElementById("end-overlay") as HTMLDivElement;
const endTitle = document.getElementById("end-title") as HTMLHeadingElement;
const endSubtitle = document.getElementById("end-subtitle") as HTMLDivElement;
const endStats = document.getElementById("end-stats") as HTMLDivElement;

const sfx = new RetroSfx();
const renderer = new ArenaRenderer();

function showEndOverlay(winner: "CT" | "FOUNDER", stats: MatchStats): void {
  endTitle.textContent = winner === "CT" ? "CT WINS" : "FOUNDER WINS";
  endSubtitle.textContent =
    winner === "CT" ? "SEE-ZED DEFEATED — CT WINS THE HOOD" : "0xYAS GOT RUGGED — RUN IT BACK!";

  endStats.innerHTML =
    '<div class="stat-box"><div class="stat-val">' +
    stats.maxVoicePercent +
    '%</div><div class="stat-lbl">PEAK VOICE</div></div>' +
    '<div class="stat-box"><div class="stat-val">' +
    stats.commandsCast +
    '</div><div class="stat-lbl">COMMANDS</div></div>' +
    '<div class="stat-box"><div class="stat-val">' +
    stats.overdrives +
    '</div><div class="stat-lbl">OVERDRIVES</div></div>';

  endOverlay.classList.add("visible");
}

const engine = new GameEngine(sfx, showEndOverlay);

const voice = new VoiceEngine({
  onInterim: (text, volume01) => {
    engine.setInterimSpeech(text, volume01);
  },
  onCommand: (intent, text, volume01) => {
    if (intent === "rematch" && (engine.phase === "victory" || engine.phase === "defeat")) {
      endOverlay.classList.remove("visible");
    }
    engine.triggerVoiceCommand(intent, text, volume01);
  },
  onMicStatus: (status) => {
    engine.hud.micStatus = status;
  },
  onMapperStatus: (status) => {
    engine.hud.mapperStatus = status;
  }
});

let entered = false;
async function enterArena(): Promise<void> {
  if (entered) return;
  entered = true;
  splashOverlay.classList.remove("visible");
  engine.startMatch();
  const audioCtx = await voice.start();
  sfx.attachContext(audioCtx);
}

splashOverlay.addEventListener("click", () => {
  void enterArena();
});
splashOverlay.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    void enterArena();
  }
});

endOverlay.addEventListener("click", () => {
  endOverlay.classList.remove("visible");
  engine.startMatch();
});
endOverlay.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    endOverlay.classList.remove("visible");
    engine.startMatch();
  }
});

// Responsive high-DPI canvas sizing
let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  canvas.width = Math.floor(viewWidth * dpr);
  canvas.height = Math.floor(viewHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

// 60fps main loop
let lastTs = performance.now();
function frame(ts: number): void {
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;

  voice.sampleAudio(dt);
  engine.update(dt, voice.getUtterancePeak01());
  renderer.render(ctx, viewWidth, viewHeight, engine, voice.getWaveform());

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Hidden debug hook for automated verification (no visible UI buttons)
interface SpellFightDebugApi {
  enterArena: () => Promise<void>;
  triggerVoice: (text: string, volume01?: number) => void;
  setInterim: (text: string, volume01?: number) => void;
  getState: () => {
    phase: string;
    playerHp: number;
    enemyHp: number;
    enemyName: string;
    playerState: string;
    enemyState: string;
    slashActive: boolean;
    banActive: boolean;
    powerTier: string;
    powerPercent: number;
    transcript: string;
    mapperStatus: string;
    micStatus: string;
  };
}

(window as unknown as { __spellFightDebug?: SpellFightDebugApi }).__spellFightDebug = {
  enterArena,
  triggerVoice: (text: string, volume01 = 0.72) => {
    voice.processTranscript(text, volume01);
  },
  setInterim: (text: string, volume01 = 0.6) => {
    engine.setInterimSpeech(text, volume01);
  },
  getState: () => ({
    phase: engine.phase,
    playerHp: engine.player.hp,
    enemyHp: engine.enemy.hp,
    enemyName: engine.enemy.name,
    playerState: engine.player.state,
    enemyState: engine.enemy.state,
    slashActive: engine.slashArc !== null,
    banActive: engine.banHammer !== null,
    powerTier: engine.hud.powerScale.tier,
    powerPercent: engine.hud.powerScale.percent,
    transcript: engine.hud.transcript,
    mapperStatus: engine.hud.mapperStatus,
    micStatus: engine.hud.micStatus
  })
};
