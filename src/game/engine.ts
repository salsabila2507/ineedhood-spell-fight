import type {
  CommandIntent,
  MapperStatus,
  MatchPhase,
  MatchStats,
  MicStatus,
  PowerScale,
  VoicePowerTier
} from "../types";
import { getPowerScale } from "../voice/patternMatcher";
import type { RetroSfx } from "../audio/sfx";

export type FighterAnimState =
  | "idle"
  | "charge"
  | "punch"
  | "ban_cast"
  | "slash"
  | "hit"
  | "stunned"
  | "telegraph"
  | "enemy_attack"
  | "ko";

export interface Fighter {
  id: "0xYAS" | "SEE-ZED";
  name: string;
  factionLabel: "CT" | "FOUNDER";
  hp: number;
  maxHp: number;
  displayHp: number;
  x: number;
  baseX: number;
  y: number;
  vx: number;
  facing: 1 | -1;
  state: FighterAnimState;
  stateTimer: number;
  flashTimer: number;
  stunTimer: number;
  chargeGlow: number;
  telegraphLabel: string;
  telegraphProgress: number;
}

export interface EnergyBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  tier: VoicePowerTier;
  color: string;
}

export interface BanHammerEffect {
  x: number;
  y: number;
  phase: "falling" | "slammed";
  timer: number;
  tier: VoicePowerTier;
  interrupted: boolean;
}

export interface SlashArcEffect {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  tier: VoicePowerTier;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: "spark" | "smoke" | "ember" | "ring";
}

export interface Shockwave {
  x: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface AsphaltCrack {
  x: number;
  scale: number;
  color: string;
  alpha: number;
  seed: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface HudVoiceState {
  transcript: string;
  isFinal: boolean;
  transcriptTimer: number;
  powerScale: PowerScale;
  lastPowerScale: PowerScale;
  micStatus: MicStatus;
  mapperStatus: MapperStatus;
  comboCount: number;
}

export class GameEngine {
  public phase: MatchPhase = "splash";
  public time = 0;

  public player: Fighter;
  public enemy: Fighter;

  public beams: EnergyBeam[] = [];
  public banHammer: BanHammerEffect | null = null;
  public slashArc: SlashArcEffect | null = null;

  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public cracks: AsphaltCrack[] = [];
  public popups: FloatingPopup[] = [];

  public hitstopTimer = 0;
  public shakeIntensity = 0;
  public cameraZoom = 1.0;
  public targetZoom = 1.0;
  public cameraFocusX = 0;
  public targetFocusX = 0;
  public screenFlash = 0;
  public screenFlashColor = "#ffffff";

  private aiDecisionTimer = 2.4;
  private attackIndex = 0;
  private readonly founderTelegraphs = ["4!", "IGNORE FUD", "SAFU SHIELD"];

  public hud: HudVoiceState = {
    transcript: "",
    isFinal: false,
    transcriptTimer: 0,
    powerScale: getPowerScale(0),
    lastPowerScale: getPowerScale(0),
    micStatus: "idle",
    mapperStatus: "pattern_only",
    comboCount: 0
  };

  public stats: MatchStats = {
    maxVoicePercent: 0,
    commandsCast: 0,
    overdrives: 0,
    interrupts: 0,
    slashes: 0
  };

  private sfx: RetroSfx;
  private onMatchEnd: (winner: "CT" | "FOUNDER", stats: MatchStats) => void;

  constructor(sfx: RetroSfx, onMatchEnd: (winner: "CT" | "FOUNDER", stats: MatchStats) => void) {
    this.sfx = sfx;
    this.onMatchEnd = onMatchEnd;
    this.player = this.createPlayer();
    this.enemy = this.createEnemy();
  }

  private createPlayer(): Fighter {
    return {
      id: "0xYAS",
      name: "0xYAS",
      factionLabel: "CT",
      hp: 100,
      maxHp: 100,
      displayHp: 100,
      x: -0.52,
      baseX: -0.52,
      y: 0,
      vx: 0,
      facing: 1,
      state: "idle",
      stateTimer: 0,
      flashTimer: 0,
      stunTimer: 0,
      chargeGlow: 0,
      telegraphLabel: "",
      telegraphProgress: 0
    };
  }

  private createEnemy(): Fighter {
    return {
      id: "SEE-ZED",
      name: "SEE-ZED",
      factionLabel: "FOUNDER",
      hp: 140,
      maxHp: 140,
      displayHp: 140,
      x: 0.52,
      baseX: 0.52,
      y: 0,
      vx: 0,
      facing: -1,
      state: "idle",
      stateTimer: 0,
      flashTimer: 0,
      stunTimer: 0,
      chargeGlow: 0,
      telegraphLabel: "",
      telegraphProgress: 0
    };
  }

  public startMatch(): void {
    this.phase = "fighting";
    this.player = this.createPlayer();
    this.enemy = this.createEnemy();
    this.beams = [];
    this.banHammer = null;
    this.slashArc = null;
    this.particles = [];
    this.shockwaves = [];
    this.cracks = [];
    this.popups = [];
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.cameraZoom = 1.0;
    this.targetZoom = 1.0;
    this.cameraFocusX = 0;
    this.targetFocusX = 0;
    this.screenFlash = 0;
    this.aiDecisionTimer = 2.6;
    this.attackIndex = 0;

    this.hud.transcript = 'SAY "PUNCH", "BAN", OR "RONIN SLASH"';
    this.hud.isFinal = false;
    this.hud.transcriptTimer = 4.0;
    this.hud.comboCount = 0;

    this.stats = {
      maxVoicePercent: 0,
      commandsCast: 0,
      overdrives: 0,
      interrupts: 0,
      slashes: 0
    };
  }

  public setInterimSpeech(text: string, volume01: number): void {
    const scale = getPowerScale(volume01);
    this.hud.transcript = text.toUpperCase();
    this.hud.isFinal = false;
    this.hud.transcriptTimer = 2.0;
    this.hud.powerScale = scale;

    if (this.phase === "fighting" && this.player.state === "idle") {
      this.player.chargeGlow = Math.max(this.player.chargeGlow, 0.45 + volume01 * 0.55);
    }
  }

  public triggerVoiceCommand(intent: CommandIntent, rawText: string, volume01: number): void {
    const scale = getPowerScale(volume01);

    if (this.phase === "victory" || this.phase === "defeat") {
      if (intent === "rematch") {
        this.startMatch();
      }
      return;
    }

    if (this.phase !== "fighting") return;
    if (intent === "rematch") return;

    this.hud.transcript = rawText.toUpperCase();
    this.hud.isFinal = true;
    this.hud.transcriptTimer = 2.4;
    this.hud.lastPowerScale = scale;
    this.hud.powerScale = scale;

    this.stats.commandsCast += 1;
    if (scale.percent > this.stats.maxVoicePercent) {
      this.stats.maxVoicePercent = scale.percent;
    }
    if (scale.tier === "OVERDRIVE") {
      this.stats.overdrives += 1;
    }

    if (intent === "punch") {
      this.castPunch(scale);
    } else if (intent === "ban") {
      this.castBan(scale);
    } else if (intent === "slash") {
      this.castSlash(scale);
    }
  }

  private castPunch(scale: PowerScale): void {
    this.player.state = "punch";
    this.player.stateTimer = 0.42;
    this.player.x = -0.34;
    this.player.y = 0.14;
    this.player.chargeGlow = 1;

    const baseDamage = 14;
    const dmg = Math.round(baseDamage * scale.multiplier);
    const knockback = 0.14 * scale.multiplier;

    this.hud.transcript = scale.tier === "OVERDRIVE" ? "OVERDRIVE PUNCH!!" : "PUNCH!!";
    this.sfx.playPunch(scale.tier);

    this.beams.push({
      x1: this.player.x + 0.15,
      y1: 0.43,
      x2: this.enemy.x - 0.04,
      y2: 0.28,
      life: 0.34,
      maxLife: 0.34,
      tier: scale.tier,
      color: scale.tier === "OVERDRIVE" ? "#3df5ff" : "#56e4ff"
    });

    this.damageEnemy(dmg, knockback, scale, false);

    if (scale.tier === "OVERDRIVE") {
      this.spawnPopup(this.player.x - 0.2, 0.62, "OVERDRIVE!", "#ffdf4f", 1.2);
      this.screenFlash = 0.32;
      this.screenFlashColor = "#3df5ff";
    }
  }

  private castBan(scale: PowerScale): void {
    this.player.state = "ban_cast";
    this.player.stateTimer = 0.46;
    this.player.chargeGlow = 1;

    const wasTelegraphing = this.enemy.state === "telegraph";
    this.hud.transcript = wasTelegraphing ? "BAN!! INTERRUPTED!!" : "BAN HAMMER!!";
    this.sfx.playBan(scale.tier);

    this.banHammer = {
      x: this.enemy.x,
      y: 1.35,
      phase: "falling",
      timer: 0.16,
      tier: scale.tier,
      interrupted: wasTelegraphing
    };

    const baseDmg = wasTelegraphing ? 18 : 11;
    const dmg = Math.round(baseDmg * scale.multiplier);
    const stunDuration = (wasTelegraphing ? 2.6 : 1.7) * (0.85 + scale.volume01 * 0.65);

    this.damageEnemy(dmg, 0.08 * scale.multiplier, scale, false);
    this.enemy.state = "stunned";
    this.enemy.stunTimer = stunDuration;
    this.enemy.telegraphLabel = "";
    this.enemy.telegraphProgress = 0;

    if (wasTelegraphing) {
      this.stats.interrupts += 1;
      this.spawnPopup(this.enemy.x - 0.34, 0.95, "INTERRUPTED!", "#ffdf4f", 1.0);
    }
    this.spawnPopup(this.enemy.x + 0.24, 0.42, "BANNED!", "#ff58d6", scale.tier === "OVERDRIVE" ? 1.25 : 1.05);

    this.cracks.push({
      x: this.enemy.x,
      scale: 0.65 + scale.volume01 * 0.55,
      color: "#ff48c8",
      alpha: 0.9,
      seed: Math.random() * 100
    });
    if (this.cracks.length > 5) this.cracks.shift();

    this.shockwaves.push({
      x: this.enemy.x,
      radius: 0.05,
      maxRadius: 0.42 + scale.volume01 * 0.35,
      color: "#ff48c8",
      life: 0.42,
      maxLife: 0.42,
      lineWidth: 4
    });
  }

  private castSlash(scale: PowerScale): void {
    this.player.state = "slash";
    this.player.stateTimer = 0.5;
    this.player.x = this.enemy.x - 0.62;
    this.player.chargeGlow = 1;
    this.stats.slashes += 1;

    const baseDamage = 18;
    const dmg = Math.round(baseDamage * scale.multiplier);
    const knockback = 0.12 * scale.multiplier;

    this.hud.transcript = scale.tier === "OVERDRIVE" ? "OVERDRIVE RONIN SLASH!!" : "RONIN SLASH!!";
    this.sfx.playSlash(scale.tier);

    this.slashArc = {
      x: this.enemy.x,
      y: 0.3,
      life: 0.42,
      maxLife: 0.42,
      tier: scale.tier
    };

    this.damageEnemy(dmg, knockback, scale, false);
    this.hitstopTimer = scale.tier === "OVERDRIVE" ? 0.09 : 0.06;

    if (scale.tier === "OVERDRIVE") {
      this.spawnPopup(this.player.x - 0.2, 0.62, "OVERDRIVE!", "#ffdf4f", 1.2);
      this.screenFlash = 0.3;
      this.screenFlashColor = "#7df9ff";
    }
  }

  private damageEnemy(
    dmg: number,
    knockback: number,
    scale: PowerScale,
    heavy: boolean
  ): void {
    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    this.enemy.flashTimer = 0.16;
    this.enemy.vx = Math.min(0.9, knockback * 4.2);
    if (this.enemy.state !== "stunned") {
      this.enemy.state = "hit";
      this.enemy.stateTimer = 0.28;
    }

    this.hud.comboCount += 1;
    // Drop stale "CHARGING ..." hints so they never overlap the attack effects.
    this.popups = this.popups.filter((p) => !p.text.startsWith("CHARGING"));
    this.hitstopTimer = heavy ? 0.085 : scale.tier === "OVERDRIVE" ? 0.065 : 0.038;
    this.shakeIntensity = Math.max(
      this.shakeIntensity,
      heavy ? 22 * scale.multiplier : 8 + scale.volume01 * 12
    );

    this.spawnPopup(
      this.enemy.x + 0.17 + (Math.random() - 0.5) * 0.04,
      0.24,
      "-" + dmg,
      heavy ? "#ff3b4e" : scale.tier === "OVERDRIVE" ? "#ffdf4f" : "#56f7ff",
      heavy ? 1.55 : scale.tier === "OVERDRIVE" ? 1.35 : 1.05
    );

    const sparkCount = heavy ? 38 : scale.tier === "OVERDRIVE" ? 26 : 16;
    const sparkColor = heavy ? "#ff3548" : scale.tier === "OVERDRIVE" ? "#46f7ff" : "#ff52d8";
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.4 + Math.random() * 1.4;
      this.particles.push({
        x: this.enemy.x,
        y: 0.26 + Math.random() * 0.14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.35,
        size: 2.5 + Math.random() * 4.5,
        color: i % 3 === 0 ? "#ffffff" : sparkColor,
        life: 0.3 + Math.random() * 0.35,
        maxLife: 0.65,
        kind: "spark"
      });
    }

    if (this.enemy.hp <= 0) {
      this.enemy.state = "ko";
      this.phase = "victory";
      this.sfx.playVictory();
      this.onMatchEnd("CT", { ...this.stats });
    }
  }

  private damagePlayer(dmg: number, label: string): void {
    if (this.phase !== "fighting") return;
    this.player.hp = Math.max(0, this.player.hp - dmg);
    this.player.flashTimer = 0.2;
    this.player.state = "hit";
    this.player.stateTimer = 0.32;
    this.player.vx = -0.6;
    this.hud.comboCount = 0;
    this.shakeIntensity = Math.max(this.shakeIntensity, 12);
    this.sfx.playEnemyHit();

    this.spawnPopup(this.player.x, 0.48, label + " -" + dmg, "#ff5e78", 1.15);

    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      this.particles.push({
        x: this.player.x,
        y: 0.25,
        vx: Math.cos(angle) * (0.3 + Math.random() * 0.9),
        vy: Math.sin(angle) * 0.7 + 0.3,
        size: 3 + Math.random() * 3,
        color: "#ff4870",
        life: 0.35,
        maxLife: 0.35,
        kind: "spark"
      });
    }

    if (this.player.hp <= 0) {
      this.player.state = "ko";
      this.phase = "defeat";
      this.onMatchEnd("FOUNDER", { ...this.stats });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    this.popups.push({
      x,
      y,
      vy: 0.26,
      text,
      color,
      scale,
      life: 1.15,
      maxLife: 1.15
    });
  }

  public update(dt: number, liveVolume01: number): void {
    const clampedDt = Math.min(dt, 0.05);
    this.time += clampedDt;

    this.cameraZoom += (this.targetZoom - this.cameraZoom) * Math.min(1, clampedDt * 7);
    this.cameraFocusX += (this.targetFocusX - this.cameraFocusX) * Math.min(1, clampedDt * 6);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - clampedDt * 42);
    this.screenFlash = Math.max(0, this.screenFlash - clampedDt * 2.2);

    this.player.displayHp += (this.player.hp - this.player.displayHp) * Math.min(1, clampedDt * 6);
    this.enemy.displayHp += (this.enemy.hp - this.enemy.displayHp) * Math.min(1, clampedDt * 6);

    if (liveVolume01 > 0.08) {
      this.hud.powerScale = getPowerScale(liveVolume01);
      if (this.phase === "fighting") {
        this.player.chargeGlow = Math.max(this.player.chargeGlow, liveVolume01 * 0.85);
      }
    } else if (this.hud.transcriptTimer <= 0) {
      this.hud.powerScale = getPowerScale(Math.max(0, this.hud.powerScale.volume01 - clampedDt * 1.4));
    }

    if (this.hud.transcriptTimer > 0) {
      this.hud.transcriptTimer -= clampedDt;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= clampedDt;
      return;
    }

    this.updateFighter(this.player, clampedDt);
    this.updateFighter(this.enemy, clampedDt);

    if (this.phase === "fighting") {
      this.updateEnemyAI(clampedDt);
    }

    this.updateBanHammer(clampedDt);
    this.updateSlashArc(clampedDt);
    this.updateEffects(clampedDt);
  }

  private updateFighter(f: Fighter, dt: number): void {
    f.flashTimer = Math.max(0, f.flashTimer - dt);
    f.chargeGlow = Math.max(0, f.chargeGlow - dt * 1.8);

    f.x += f.vx * dt;
    f.vx *= Math.pow(0.02, dt);
    const spring = f.state === "punch" || f.state === "slash" ? 3.2 : 5.0;
    f.x += (f.baseX - f.x) * Math.min(1, dt * spring);
    f.x = Math.max(-0.82, Math.min(0.82, f.x));

    if (f.y > 0) {
      f.y = Math.max(0, f.y - dt * 0.85);
    }

    if (f.state === "stunned") {
      f.stunTimer -= dt;
      if (f.stunTimer <= 0 && f.hp > 0) {
        f.state = "idle";
      }
      return;
    }

    if (f.state !== "idle" && f.state !== "telegraph" && f.state !== "ko") {
      f.stateTimer -= dt;
      if (f.stateTimer <= 0 && f.hp > 0) {
        f.state = "idle";
      }
    }
  }

  private updateEnemyAI(dt: number): void {
    if (this.enemy.state === "ko" || this.enemy.state === "stunned") return;

    if (this.enemy.state === "telegraph") {
      this.enemy.telegraphProgress += dt / 2.2;
      if (this.enemy.telegraphProgress >= 1) {
        const label = this.enemy.telegraphLabel || "4!";
        this.enemy.state = "enemy_attack";
        this.enemy.stateTimer = 0.45;
        this.enemy.x = 0.16;
        this.enemy.telegraphLabel = "";
        this.enemy.telegraphProgress = 0;

        this.beams.push({
          x1: this.enemy.x - 0.1,
          y1: 0.28,
          x2: this.player.x + 0.05,
          y2: 0.28,
          life: 0.28,
          maxLife: 0.28,
          tier: "MAX",
          color: "#ff355e"
        });

        this.damagePlayer(label === "SAFU SHIELD" ? 16 : label === "IGNORE FUD" ? 14 : 12, label);
        this.aiDecisionTimer = 2.6 + Math.random() * 1.1;
      }
      return;
    }

    if (this.enemy.state === "idle") {
      this.aiDecisionTimer -= dt;
      if (this.aiDecisionTimer <= 0) {
        const label = this.founderTelegraphs[this.attackIndex % this.founderTelegraphs.length];
        this.attackIndex += 1;
        this.enemy.state = "telegraph";
        this.enemy.telegraphLabel = label;
        this.enemy.telegraphProgress = 0;
        this.sfx.playEnemyTelegraph();
        this.spawnPopup(this.enemy.x - 0.3, 0.6, 'CHARGING "' + label + '" — SAY "BAN"!', "#ffcf56", 0.78);
      }
    }
  }

  private updateBanHammer(dt: number): void {
    if (!this.banHammer) return;
    if (this.banHammer.phase === "falling") {
      this.banHammer.y = Math.max(0.08, this.banHammer.y - dt * 11.5);
      this.banHammer.timer -= dt;
      if (this.banHammer.y <= 0.08 || this.banHammer.timer <= 0) {
        this.banHammer.phase = "slammed";
        this.banHammer.timer = 0.55;
        this.banHammer.y = 0.08;
      }
    } else {
      this.banHammer.timer -= dt;
      if (this.banHammer.timer <= 0) {
        this.banHammer = null;
      }
    }
  }

  private updateSlashArc(dt: number): void {
    if (!this.slashArc) return;
    this.slashArc.life -= dt;
    if (this.slashArc.life <= 0) this.slashArc = null;
  }

  private updateEffects(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = sw.maxRadius * (1 - Math.pow(1 - progress, 3));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "ember" || p.kind === "spark") {
        p.vy -= 2.2 * dt;
        if (p.y < 0) {
          p.y = 0;
          p.vy *= -0.35;
        }
      } else if (p.kind === "smoke") {
        p.vx *= 0.96;
        p.size += dt * 16;
      }
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y += pop.vy * dt;
      pop.vy *= 0.95;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    for (let i = this.cracks.length - 1; i >= 0; i--) {
      this.cracks[i].alpha -= dt * 0.06;
      if (this.cracks[i].alpha <= 0) this.cracks.splice(i, 1);
    }
  }
}
