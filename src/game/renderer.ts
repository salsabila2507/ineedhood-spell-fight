import type { Fighter, GameEngine } from "./engine";


type SpriteKey = "0xyas" | "seezed";

interface LoadedSprite {
  img: HTMLImageElement;
  ready: boolean;
}

const SPRITE_URLS: Record<SpriteKey, string> = {
  "0xyas": "sprites/0xyas.png",
  seezed: "sprites/seezed.png"
};

export class ArenaRenderer {
  private stars: { x: number; y: number; r: number; twinkle: number }[] = [];
  private buildings: { x: number; w: number; h: number; layer: 0 | 1; hue: string }[] = [];
  private sprites: Record<SpriteKey, LoadedSprite>;
  private scratch: HTMLCanvasElement;
  private scratchCtx: CanvasRenderingContext2D;

  constructor() {
    this.sprites = {
      "0xyas": this.loadSprite("0xyas"),
      seezed: this.loadSprite("seezed")
    };
    this.scratch = document.createElement("canvas");
    this.scratchCtx = this.scratch.getContext("2d")!;
    for (let i = 0; i < 60; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.45,
        r: 0.7 + Math.random() * 1.4,
        twinkle: Math.random() * Math.PI * 2
      });
    }

    for (let i = 0; i < 18; i++) {
      this.buildings.push({
        x: i / 17 - 0.03,
        w: 0.055 + (i % 3) * 0.02,
        h: 0.16 + ((i * 37) % 24) * 0.01,
        layer: 0,
        hue: i % 2 === 0 ? "#181336" : "#12102a"
      });
    }
    for (let i = 0; i < 12; i++) {
      this.buildings.push({
        x: i / 11 - 0.04,
        w: 0.08 + (i % 4) * 0.022,
        h: 0.22 + ((i * 53) % 22) * 0.011,
        layer: 1,
        hue: i % 2 === 0 ? "#120c28" : "#1a1034"
      });
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    engine: GameEngine,
    waveform: readonly number[]
  ): void {
    ctx.save();

    const shakeX = (Math.random() - 0.5) * engine.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * engine.shakeIntensity;

    const horizonY = height * 0.62;
    const groundY = height * 0.73;

    ctx.save();
    ctx.translate(width / 2 + shakeX, height * 0.55 + shakeY);
    ctx.scale(engine.cameraZoom, engine.cameraZoom);
    ctx.translate(-width / 2 - engine.cameraFocusX * width * 0.25, -height * 0.55);

    this.drawSkyAndSkyline(ctx, width, height, horizonY, engine);
    this.drawNeonBillboards(ctx, width, height, horizonY, engine.time);
    this.drawWetAsphalt(ctx, width, height, horizonY, groundY, engine);
    this.drawAsphaltCracks(ctx, width, groundY, engine);
    this.drawShockwaves(ctx, width, groundY, engine);

    this.drawFighter(ctx, width, height, groundY, engine.player, engine.time);
    this.drawFighter(ctx, width, height, groundY, engine.enemy, engine.time, engine.banHammer !== null);

    if (engine.slashArc) {
      this.drawSlashArc(ctx, width, height, groundY, engine);
    }

    if (engine.banHammer) {
      this.drawBanHammer(ctx, width, height, groundY, engine);
    }

    this.drawEnergyBeams(ctx, width, height, groundY, engine);
    this.drawParticles(ctx, width, height, groundY, engine);
    this.drawPopups(ctx, width, height, groundY, engine);

    ctx.restore();

    if (engine.screenFlash > 0.01) {
      ctx.fillStyle = engine.screenFlashColor;
      ctx.globalAlpha = engine.screenFlash * 0.45;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }

    if (engine.hud.powerScale.tier === "OVERDRIVE") {
      const vg = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.28,
        width / 2,
        height / 2,
        width * 0.72
      );
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, "rgba(255, 42, 160, 0.24)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
    }

    this.drawSpeedLines(ctx, width, height, engine);

    this.drawTopHud(ctx, width, height, engine);
    this.drawBottomVoiceHud(ctx, width, height, engine, waveform);

    ctx.restore();
  }

  private loadSprite(key: SpriteKey): LoadedSprite {
    const img = new Image();
    const slot: LoadedSprite = { img, ready: false };
    img.decoding = "async";
    img.onload = () => {
      slot.ready = img.naturalWidth > 0;
    };
    img.onerror = () => {
      slot.ready = false;
    };
    img.src = new URL(SPRITE_URLS[key], document.baseURI).href;
    return slot;
  }

  private arenaToScreenX(normX: number, width: number): number {
    return width * 0.5 + normX * width * 0.42;
  }

  private arenaToScreenY(normY: number, groundY: number, height: number): number {
    return groundY - normY * height * 0.36;
  }

  private drawSkyAndSkyline(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    horizonY: number,
    engine: GameEngine
  ): void {
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, "#070516");
    sky.addColorStop(0.5, "#140b30");
    sky.addColorStop(1, "#2a124a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizonY + 10);

    for (const s of this.stars) {
      const alpha = 0.35 + 0.55 * Math.sin(engine.time * 1.8 + s.twinkle);
      ctx.fillStyle = "rgba(210, 225, 255, " + alpha.toFixed(2) + ")";
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const haze = ctx.createRadialGradient(
      width * 0.5,
      horizonY,
      20,
      width * 0.5,
      horizonY,
      width * 0.6
    );
    haze.addColorStop(0, "rgba(200, 42, 255, 0.25)");
    haze.addColorStop(1, "rgba(10, 6, 26, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizonY - height * 0.4, width, height * 0.45);

    for (const layer of [0, 1] as const) {
      for (const b of this.buildings) {
        if (b.layer !== layer) continue;
        const bx = b.x * width;
        const bw = b.w * width;
        const bh = b.h * height;
        const by = horizonY - bh;

        ctx.fillStyle = b.hue;
        ctx.fillRect(bx, by, bw, bh + 6);

        ctx.strokeStyle = layer === 1 ? "rgba(130, 82, 255, 0.24)" : "rgba(70, 190, 255, 0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);

        const cols = Math.max(2, Math.floor(bw / 16));
        const rows = Math.max(3, Math.floor(bh / 18));
        for (let r = 1; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hash = Math.sin((bx + c * 17 + r * 31) * 12.9898) * 43758.5453;
            if (hash - Math.floor(hash) > 0.66) {
              ctx.fillStyle =
                (r + c) % 3 === 0
                  ? "rgba(62, 240, 255, 0.45)"
                  : (r + c) % 3 === 1
                    ? "rgba(255, 86, 210, 0.4)"
                    : "rgba(255, 206, 98, 0.35)";
              ctx.fillRect(bx + 6 + c * 14, by + 8 + r * 16, 6, 8);
            }
          }
        }
      }
    }
  }

  private drawNeonBillboards(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    horizonY: number,
    time: number
  ): void {
    const pulse = 0.88 + 0.12 * Math.sin(time * 4.2);

    const cx = width * 0.5;
    const bw = Math.min(220, width * 0.22);
    const bh = Math.min(185, height * 0.26);
    const by = horizonY - bh - height * 0.08;

    ctx.fillStyle = "#0e0a22";
    ctx.fillRect(cx - bw * 0.55, by - 14, bw * 1.1, bh + height * 0.1 + 14);
    ctx.strokeStyle = "rgba(255, 68, 210, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - bw * 0.55, by - 14, bw * 1.1, bh + height * 0.1 + 14);

    ctx.save();
    ctx.strokeStyle = "rgba(255, 82, 220, " + pulse.toFixed(2) + ")";
    ctx.shadowColor = "#ff3ec8";
    ctx.shadowBlur = 18;
    ctx.lineWidth = 2.6;
    const crownY = by + 28;
    ctx.beginPath();
    ctx.moveTo(cx - 24, crownY + 12);
    ctx.lineTo(cx - 28, crownY - 8);
    ctx.lineTo(cx - 10, crownY + 2);
    ctx.lineTo(cx, crownY - 14);
    ctx.lineTo(cx + 10, crownY + 2);
    ctx.lineTo(cx + 28, crownY - 8);
    ctx.lineTo(cx + 24, crownY + 12);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 110, 232, " + pulse.toFixed(2) + ")";
    ctx.font = "900 " + Math.max(15, Math.round(bw * 0.14)) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("I NEED", cx, by + 70);
    ctx.font = "900 " + Math.max(22, Math.round(bw * 0.24)) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("HOOD", cx, by + 114);
    ctx.restore();

    const rx = width * 0.85;
    const rw = Math.min(180, width * 0.19);
    const rh = Math.min(110, height * 0.16);
    const ry = horizonY - rh - height * 0.1;

    ctx.save();
    ctx.fillStyle = "rgba(18, 8, 36, 0.92)";
    ctx.strokeStyle = "#ff44cc";
    ctx.shadowColor = "#ff32c4";
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2.5;
    ctx.fillRect(rx - rw / 2, ry, rw, rh);
    ctx.strokeRect(rx - rw / 2, ry, rw, rh);

    ctx.fillStyle = "#ff7be2";
    ctx.font = "italic 900 " + Math.max(16, Math.round(rw * 0.17)) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("SPELL", rx, ry + rh * 0.44);
    ctx.fillText("FIGHT", rx, ry + rh * 0.82);
    ctx.restore();

    const lx = width * 0.11;
    const lw = Math.min(125, width * 0.13);
    const lh = Math.min(82, height * 0.12);
    const ly = horizonY - lh - height * 0.12;

    ctx.save();
    ctx.fillStyle = "rgba(8, 18, 38, 0.88)";
    ctx.strokeStyle = "#36f0ff";
    ctx.shadowColor = "#24e8ff";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2;
    ctx.fillRect(lx - lw / 2, ly, lw, lh);
    ctx.strokeRect(lx - lw / 2, ly, lw, lh);
    ctx.fillStyle = "#5cf6ff";
    ctx.font = "900 " + Math.max(11, Math.round(lw * 0.14)) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("CT VS", lx, ly + lh * 0.42);
    ctx.fillStyle = "#ff72da";
    ctx.fillText("FOUNDERS", lx, ly + lh * 0.76);
    ctx.restore();
  }

  private drawWetAsphalt(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    horizonY: number,
    groundY: number,
    _engine: GameEngine
  ): void {
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    floorGrad.addColorStop(0, "#120c26");
    floorGrad.addColorStop(0.35, "#0d0a1e");
    floorGrad.addColorStop(1, "#06040f");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    ctx.strokeStyle = "rgba(92, 118, 200, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 2);
    ctx.lineTo(width, horizonY + 2);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = "rgba(94, 198, 255, 0.08)";
    ctx.lineWidth = 1;
    const vanishX = width * 0.5;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(vanishX + i * width * 0.04, horizonY);
      ctx.lineTo(vanishX + i * width * 0.18, height);
      ctx.stroke();
    }
    for (let r = 1; r <= 6; r++) {
      const t = Math.pow(r / 6, 1.55);
      const y = horizonY + t * (height - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const reflCenter = ctx.createRadialGradient(
      width * 0.5,
      groundY + 26,
      10,
      width * 0.5,
      groundY + 26,
      width * 0.34
    );
    reflCenter.addColorStop(
      0,
      "rgba(255, 58, 196, 0.16)"
    );
    reflCenter.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = reflCenter;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    const reflLeft = ctx.createRadialGradient(
      width * 0.22,
      groundY + 20,
      6,
      width * 0.22,
      groundY + 20,
      width * 0.22
    );
    reflLeft.addColorStop(0, "rgba(46, 240, 255, 0.16)");
    reflLeft.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = reflLeft;
    ctx.fillRect(0, horizonY, width, height - horizonY);
    ctx.restore();
  }

  private drawAsphaltCracks(
    ctx: CanvasRenderingContext2D,
    width: number,
    groundY: number,
    engine: GameEngine
  ): void {
    for (const c of engine.cracks) {
      const cx = this.arenaToScreenX(c.x, width);
      const cy = groundY + 4;
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.alpha);
      ctx.strokeStyle = c.color;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.5;

      const rays = 8;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + c.seed;
        const len = (36 + ((i * 19) % 34)) * c.scale;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        const mx = cx + Math.cos(ang) * len * 0.52;
        const my = cy + Math.sin(ang) * len * 0.16;
        const ex = cx + Math.cos(ang + 0.18) * len;
        const ey = cy + Math.sin(ang + 0.18) * len * 0.26;
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawShockwaves(
    ctx: CanvasRenderingContext2D,
    width: number,
    groundY: number,
    engine: GameEngine
  ): void {
    for (const sw of engine.shockwaves) {
      const cx = this.arenaToScreenX(sw.x, width);
      const alpha = Math.max(0, sw.life / sw.maxLife);
      const rx = sw.radius * width * 0.5;
      const ry = rx * 0.24;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = sw.lineWidth;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    f: Fighter,
    time: number,
    hideStunLabel = false
  ): void {
    const sx = this.arenaToScreenX(f.x, width);
    const sy = this.arenaToScreenY(f.y, groundY, height);
    const unit = Math.min(width, height) * 0.0022;
    const isPlayer = f.id === "0xYAS";
    const bob = f.state === "ko" ? 0 : Math.sin(time * 3.2 + (isPlayer ? 0 : 1.3)) * 1.6 * unit;
    const key: SpriteKey = isPlayer ? "0xyas" : "seezed";
    const sprite = this.sprites[key];
    const drawH = this.fighterDrawHeight(f, height);
    const drawW = sprite.ready ? sprite.img.naturalWidth * (drawH / sprite.img.naturalHeight) : drawH * 0.5;

    // Grounded contact shadow directly under the feet (stays on the floor when airborne)
    const airborne = Math.max(0, Math.min(1, f.y / 0.2));
    const shadowW = isPlayer ? drawW * 0.42 : drawW * 0.5;
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, " + (0.55 - airborne * 0.25).toFixed(2) + ")";
    ctx.beginPath();
    ctx.ellipse(sx, groundY + 3, shadowW * (1 - airborne * 0.25), drawH * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = isPlayer ? "#3df5ff" : "#ffc23d";
    ctx.beginPath();
    ctx.ellipse(sx, groundY + 16, shadowW * 0.9, drawH * 0.022, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy + bob);
    // 0xYAS art faces right. SEE-ZED art is frontal with his raised (aura) hand on the
    // viewer-left, so keep him unmirrored: the raised hand points toward 0xYAS.
    ctx.scale(isPlayer ? f.facing : 1, 1);

    if (f.state === "ko") {
      ctx.rotate(-Math.PI * 0.42);
      ctx.translate(0, 26 * unit);
    }

    if (isPlayer && f.chargeGlow > 0.08) {
      ctx.save();
      const g = Math.min(0.95, f.chargeGlow);
      const aura = ctx.createRadialGradient(0, -drawH * 0.5, drawH * 0.2, 0, -drawH * 0.5, drawH * 0.68);
      aura.addColorStop(0, "rgba(62, 244, 255, " + (g * 0.28).toFixed(2) + ")");
      aura.addColorStop(1, "rgba(62, 244, 255, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -drawH * 0.5, drawH * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (!isPlayer && f.state === "telegraph") {
      ctx.save();
      const pulse = 0.55 + 0.45 * Math.sin(time * 18);
      const shield = f.telegraphLabel === "SAFU SHIELD";
      ctx.strokeStyle = shield
        ? "rgba(255, 204, 64, " + pulse.toFixed(2) + ")"
        : "rgba(255, 150, 62, " + pulse.toFixed(2) + ")";
      ctx.shadowColor = shield ? "#ffc23d" : "#ff8a2b";
      ctx.shadowBlur = 24;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.5, drawW * 0.62 + f.telegraphProgress * 10, drawH * 0.56 + f.telegraphProgress * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const isFlash = f.flashTimer > 0;

    if (sprite.ready) {
      this.drawAnimeFighter(ctx, sprite.img, f, height, time, isFlash);
    }

    ctx.restore();

    const headY = sy - drawH;
    if (!isPlayer && f.state === "telegraph") {
      ctx.save();
      const tagY = headY - 16;
      ctx.font = "900 " + Math.max(12, Math.round(14 * unit)) + 'px "Segoe UI", system-ui, sans-serif';
      const label = '"' + f.telegraphLabel + '"';
      const barW = Math.max(120 * unit, ctx.measureText(label).width + 28);
      ctx.fillStyle = "rgba(24, 14, 4, 0.9)";
      ctx.strokeStyle = "#ffcf56";
      ctx.lineWidth = 2;
      ctx.fillRect(sx - barW / 2, tagY - 24, barW, 26);
      ctx.strokeRect(sx - barW / 2, tagY - 24, barW, 26);
      ctx.fillStyle = "#ffb02e";
      ctx.fillRect(sx - barW / 2 + 2, tagY - 4, (barW - 4) * f.telegraphProgress, 4);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(label, sx, tagY - 7);
      ctx.restore();
    }

    if (f.state === "stunned" && !hideStunLabel) {
      ctx.save();
      const haloY = headY - 18;
      for (let i = 0; i < 3; i++) {
        const ang = time * 5 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = "#ffe066";
        ctx.shadowColor = "#ffb02e";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(ang) * 22, haloY - 12 + Math.sin(ang) * 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ff7be2";
      ctx.shadowColor = "#ff32c8";
      ctx.shadowBlur = 12;
      ctx.font = "900 " + Math.max(11, Math.round(13 * unit)) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText("STUNNED", sx, haloY + 8);
      ctx.restore();
    }
  }

  /**
   * Both approved illustrations are full-body with a little padding. 0xYAS is in a wide
   * crouched stance, so his drawn height is scaled slightly up to match SEE-ZED's upright
   * body proportions (head size / torso) when they face each other.
   */
  private fighterDrawHeight(f: Fighter, height: number): number {
    const base = Math.min(height * 0.47, 380);
    return f.id === "0xYAS" ? base * 1.06 : base;
  }

  private drawAnimeFighter(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    f: Fighter,
    height: number,
    time: number,
    isFlash: boolean
  ): void {
    const dh = this.fighterDrawHeight(f, height);
    const scale = dh / img.naturalHeight;
    const dw = img.naturalWidth * scale;

    // Both approved illustrations face toward screen-right / front; the parent transform
    // applies f.facing, and the enemy faces left.
    const breathe = 1 + Math.sin(time * 2.4 + (f.id === "0xYAS" ? 0 : 1.3)) * 0.01;
    const attacking =
      f.state === "punch" || f.state === "slash" || f.state === "enemy_attack" || f.state === "ban_cast";
    const lean = attacking ? (f.state === "slash" ? 0.14 : 0.09) : f.state === "hit" ? -0.08 : 0;
    const lunge = attacking ? dw * 0.04 : 0;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (attacking) {
      for (let i = 3; i >= 1; i--) {
        ctx.save();
        ctx.globalAlpha = 0.09 * i;
        ctx.translate(-i * dw * 0.08 - lunge * 0.2, 0);
        this.blitSprite(ctx, img, -dw / 2, -dh, dw, dh * breathe, "rgba(80, 230, 255, 0.55)");
        ctx.restore();
      }
    }

    ctx.translate(lunge, 0);
    ctx.rotate(lean);
    ctx.scale(1, breathe);

    // Silhouette-masked hit flash: tint is applied with source-atop, so only sprite pixels change.
    const tint = isFlash ? "rgba(255, 70, 80, 0.2)" : null;
    this.blitSprite(ctx, img, -dw / 2, -dh, dw, dh, tint);
    ctx.restore();
  }

  private blitSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    tint: string | null
  ): void {
    if (!tint) {
      ctx.drawImage(img, dx, dy, dw, dh);
      return;
    }
    const w = Math.max(1, Math.ceil(dw));
    const h = Math.max(1, Math.ceil(dh));
    if (this.scratch.width < w || this.scratch.height < h) {
      this.scratch.width = w;
      this.scratch.height = h;
    }
    const sctx = this.scratchCtx;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, this.scratch.width, this.scratch.height);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.globalCompositeOperation = "source-over";
    sctx.drawImage(img, 0, 0, w, h);
    sctx.globalCompositeOperation = "source-atop";
    sctx.fillStyle = tint;
    sctx.fillRect(0, 0, w, h);
    sctx.globalCompositeOperation = "source-over";
    ctx.drawImage(this.scratch, 0, 0, w, h, dx, dy, dw, dh);
  }

  private drawSlashArc(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    engine: GameEngine
  ): void {
    const arc = engine.slashArc;
    if (!arc) return;
    const t = 1 - Math.max(0, arc.life / arc.maxLife); // 0..1
    const cx = this.arenaToScreenX(arc.x, width);
    const cy = this.arenaToScreenY(arc.y, groundY, height);
    const overdrive = arc.tier === "OVERDRIVE";
    const R = Math.min(width, height) * (overdrive ? 0.34 : 0.28);
    const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const sweep = Math.min(1, t / 0.35);

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(cx, cy);
    // diagonal anime slash across SEE-ZED's torso (kept below the face so details stay readable)
    ctx.rotate(Math.PI * 0.2);
    ctx.translate(0, R * 0.42);

    const a0 = -Math.PI * 0.78;
    const a1 = a0 + Math.PI * 0.62 * sweep;
    const thick = (overdrive ? 26 : 18) * (1 - t * 0.5);

    const strokes: { r: number; w: number; color: string; glow: number; rot: number }[] = [
      { r: R, w: thick * 1.6, color: "rgba(40, 190, 255, 0.55)", glow: 36, rot: 0 },
      { r: R, w: thick, color: "#7df3ff", glow: 26, rot: 0 },
      { r: R, w: thick * 0.38, color: "#ffffff", glow: 14, rot: 0 }
    ];
    if (overdrive || arc.tier === "MAX") {
      strokes.push({ r: R * 0.82, w: thick * 0.45, color: "#c9fbff", glow: 18, rot: 0.42 });
    }
    if (overdrive) {
      strokes.push({ r: R * 1.12, w: thick * 0.35, color: "#9ff7ff", glow: 18, rot: -0.36 });
    }

    for (const st of strokes) {
      ctx.save();
      ctx.rotate(st.rot);
      ctx.strokeStyle = st.color;
      ctx.shadowColor = "#3fe6ff";
      ctx.shadowBlur = st.glow;
      ctx.lineWidth = st.w;
      ctx.lineCap = "round";
      ctx.beginPath();
      // crescent: outer arc forward, inner arc back with tapered ends
      ctx.arc(0, 0, st.r, a0, a1);
      const endAng = a1;
      ctx.arc(0, 0, st.r - st.w * 1.1, endAng, a0, true);
      ctx.closePath();
      ctx.fillStyle = st.color;
      ctx.fill();
      ctx.restore();
    }

    // spark streaks along the cut
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const ang = a0 + (a1 - a0) * ((i + 0.5) / 6);
      const r0 = R * 1.02;
      const r1 = R * (1.12 + (i % 3) * 0.05);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    engine: GameEngine
  ): void {
    const od = engine.hud.lastPowerScale.tier === "OVERDRIVE";
    const overdriveSlash = od && engine.player.state === "slash";
    const overdrivePunch = od && engine.player.state === "punch";
    if (!overdriveSlash && !overdrivePunch) return;

    const cx = width * 0.5;
    const cy = height * 0.48;
    const color = overdriveSlash ? "rgba(170, 245, 255," : "rgba(180, 245, 255,";
    ctx.save();
    ctx.lineWidth = 2;
    const count = overdriveSlash ? 40 : 28;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + engine.time * 0.4;
      const inner = Math.min(width, height) * (0.22 + (i % 3) * 0.03);
      const outer = Math.max(width, height) * 0.72;
      ctx.strokeStyle = color + (0.18 + (i % 4) * 0.06).toFixed(2) + ")";
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
      ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBanHammer(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    engine: GameEngine
  ): void {
    const bh = engine.banHammer;
    if (!bh) return;

    const sx = this.arenaToScreenX(bh.x, width);
    // Hammer head slams onto SEE-ZED's head/shoulders (head top ~0.47 arena height)
    const sy = this.arenaToScreenY(bh.y, groundY, height) - height * 0.43;
    const alpha = bh.phase === "slammed" ? Math.min(1, bh.timer / 0.35) : 1;
    const scale = bh.tier === "OVERDRIVE" ? 0.95 : 0.8;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);

    ctx.fillStyle = "#2b1647";
    ctx.strokeStyle = "#ff56da";
    ctx.lineWidth = 2.5;
    ctx.fillRect(-7, -104, 14, 72);
    ctx.strokeRect(-7, -104, 14, 72);

    ctx.shadowColor = "#ff38c8";
    ctx.shadowBlur = 24;
    ctx.fillStyle = "#480e3d";
    ctx.strokeStyle = "#ff68e0";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-58, -44, 116, 48, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = '900 26px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("BAN", 0, -11);
    ctx.restore();
  }

  private drawEnergyBeams(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    engine: GameEngine
  ): void {
    for (const b of engine.beams) {
      const x1 = this.arenaToScreenX(b.x1, width);
      const y1 = this.arenaToScreenY(b.y1, groundY, height);
      const x2 = this.arenaToScreenX(b.x2, width);
      const y2 = this.arenaToScreenY(b.y2, groundY, height);
      const alpha = Math.max(0, b.life / b.maxLife);
      const thickness = (b.tier === "OVERDRIVE" ? 30 : b.tier === "MAX" ? 20 : 13) * alpha;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 28;
      ctx.lineWidth = thickness;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(2, thickness * 0.36);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    engine: GameEngine
  ): void {
    for (const p of engine.particles) {
      const sx = this.arenaToScreenX(p.x, width);
      const sy = this.arenaToScreenY(p.y, groundY, height);
      const alpha = Math.max(0, p.life / p.maxLife);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.kind !== "smoke") {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPopups(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    engine: GameEngine
  ): void {
    for (const pop of engine.popups) {
      const sx = this.arenaToScreenX(pop.x, width);
      const sy = this.arenaToScreenY(pop.y, groundY, height);
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "italic 900 " + Math.round(20 * pop.scale) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8, 5, 20, 0.9)";
      ctx.strokeText(pop.text, sx, sy);
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 12;
      ctx.fillText(pop.text, sx, sy);
      ctx.restore();
    }
  }

  private drawTopHud(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    engine: GameEngine
  ): void {
    const padX = Math.max(18, width * 0.03);
    const topY = Math.max(14, height * 0.025);
    const barW = Math.min(width * 0.36, 400);
    const barH = Math.max(16, Math.min(24, height * 0.032));

    this.drawHealthBar(ctx, padX, topY, barW, barH, engine.player, "left", "#36f4ff");
    this.drawHealthBar(ctx, width - padX - barW, topY, barW, barH, engine.enemy, "right", "#ffc23d");

    // Clean center VS badge
    ctx.save();
    const badgeR = Math.max(17, barH * 0.95);
    const badgeY = topY + barH / 2;
    const badgeGrad = ctx.createLinearGradient(width / 2 - badgeR, badgeY - badgeR, width / 2 + badgeR, badgeY + badgeR);
    badgeGrad.addColorStop(0, "#1b1440");
    badgeGrad.addColorStop(1, "#0b0820");
    ctx.fillStyle = badgeGrad;
    ctx.strokeStyle = "#ffd257";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#ffb52e";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(width / 2, badgeY, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#ffffff";
    ctx.font = "italic 900 " + Math.round(badgeR * 0.95) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("VS", width / 2, badgeY + 1);
    ctx.restore();
  }

  private drawHealthBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    f: Fighter,
    align: "left" | "right",
    accent: string
  ): void {
    ctx.save();
    const hpRatio = Math.max(0, f.hp / f.maxHp);
    const dispRatio = Math.max(0, f.displayHp / f.maxHp);

    ctx.fillStyle = "rgba(10, 8, 24, 0.86)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
    if (align === "left") {
      ctx.fillRect(x + 2, y + 2, (w - 4) * dispRatio, h - 4);
    } else {
      const dw = (w - 4) * dispRatio;
      ctx.fillRect(x + w - 2 - dw, y + 2, dw, h - 4);
    }

    const grad = ctx.createLinearGradient(x, y, x + w, y);
    if (align === "left") {
      grad.addColorStop(0, "#24e8ff");
      grad.addColorStop(1, "#4dffb8");
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, (w - 4) * hpRatio, h - 4);
    } else {
      grad.addColorStop(0, "#ff9f1c");
      grad.addColorStop(1, "#ffd257");
      ctx.fillStyle = grad;
      const hw = (w - 4) * hpRatio;
      ctx.fillRect(x + w - 2 - hw, y + 2, hw, h - 4);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = 'italic 900 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align;
    const labelX = align === "left" ? x : x + w;
    ctx.fillText(f.name + "  [" + f.factionLabel + "]", labelX, y + h + 18);

    ctx.fillStyle = "#9aa7da";
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = align === "left" ? "right" : "left";
    const hpX = align === "left" ? x + w : x;
    ctx.fillText(Math.ceil(f.hp) + " / " + f.maxHp, hpX, y + h + 18);
    ctx.restore();
  }

  private drawBottomVoiceHud(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    engine: GameEngine,
    waveform: readonly number[]
  ): void {
    const hudW = Math.min(620, width * 0.9);
    const hudX = (width - hudW) / 2;
    const waveY = height - 118;

    ctx.save();
    const barCount = waveform.length;
    const gap = hudW / barCount;
    for (let i = 0; i < barCount; i++) {
      const amp = waveform[i] ?? 0.04;
      const bh = Math.max(4, amp * 46);
      const bx = hudX + i * gap + gap * 0.25;
      const t = i / Math.max(1, barCount - 1);
      const color = t < 0.5 ? "#38f4ff" : "#ff4ad2";
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillRect(bx, waveY - bh / 2, Math.max(3, gap * 0.48), bh);
    }
    ctx.restore();

    ctx.save();
    const transcript = engine.hud.transcript || 'LISTENING... SAY "PUNCH", "BAN", OR "RONIN SLASH"';
    ctx.font = "italic 900 " + Math.max(15, Math.min(24, Math.round(width * 0.022))) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(6, 4, 16, 0.95)";
    ctx.strokeText(transcript, width / 2, height - 76);

    const tierColor =
      engine.hud.powerScale.tier === "OVERDRIVE"
        ? "#ff4a62"
        : engine.hud.powerScale.tier === "MAX"
          ? "#ff62dc"
          : "#ffffff";
    ctx.fillStyle = engine.hud.isFinal ? tierColor : "#a4f6ff";
    ctx.shadowColor = tierColor;
    ctx.shadowBlur = 12;
    ctx.fillText(transcript, width / 2, height - 76);
    ctx.restore();

    const boxH = 44;
    const boxY = height - 62;
    ctx.save();
    ctx.fillStyle = "rgba(10, 8, 24, 0.88)";
    ctx.strokeStyle =
      engine.hud.powerScale.tier === "OVERDRIVE"
        ? "rgba(255, 58, 92, 0.85)"
        : "rgba(132, 92, 255, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(hudX, boxY, hudW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    const segCount = 18;
    const segAreaW = hudW * 0.62;
    const segGap = segAreaW / segCount;
    const activeSegs = Math.round(engine.hud.powerScale.volume01 * segCount);

    for (let i = 0; i < segCount; i++) {
      const ratio = (i + 1) / segCount;
      const sh = 10 + ratio * 18;
      const sx = hudX + 14 + i * segGap;
      const sy = boxY + boxH - 8 - sh;

      if (i < activeSegs) {
        const segColor = ratio > 0.78 ? "#ff3b5c" : ratio > 0.48 ? "#e24cff" : "#36f4ff";
        ctx.fillStyle = segColor;
        ctx.shadowColor = segColor;
        ctx.shadowBlur = 8;
      } else {
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(sx, sy, Math.max(4, segGap - 4), sh);
    }
    ctx.shadowBlur = 0;

    const infoX = hudX + segAreaW + 24;
    ctx.textAlign = "left";
    ctx.fillStyle =
      engine.hud.powerScale.tier === "OVERDRIVE"
        ? "#ff4a62"
        : engine.hud.powerScale.tier === "MAX"
          ? "#ff62dc"
          : "#46f6ff";
    ctx.font = 'italic 900 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      engine.hud.powerScale.percent + "% " + engine.hud.powerScale.tier,
      infoX,
      boxY + 20
    );

    ctx.fillStyle = "#9aa8da";
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText("VOICE POWER • LOUDER = STRONGER", infoX, boxY + 35);
    ctx.restore();

    ctx.save();
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    const micText =
      engine.hud.micStatus === "listening"
        ? "● MIC LIVE (EN-US)"
        : engine.hud.micStatus === "denied"
          ? "● MIC DENIED"
          : engine.hud.micStatus === "unsupported"
            ? "● SPEECH API UNSUPPORTED"
            : "● MIC IDLE";
    ctx.fillStyle = engine.hud.micStatus === "listening" ? "#4dffb8" : "#ff8a96";
    ctx.textAlign = "left";
    ctx.fillText(micText, 14, height - 10);

    const mapperText =
      engine.hud.mapperStatus === "minilm_ready"
        ? "MAPPER: MINILM READY"
        : engine.hud.mapperStatus === "loading_minilm"
          ? "MAPPER: PATTERN READY (LOADING MINILM...)"
          : engine.hud.mapperStatus === "fallback"
            ? "MAPPER: PATTERN READY (OFFLINE)"
            : "MAPPER: PATTERN READY";
    ctx.fillStyle = engine.hud.mapperStatus === "minilm_ready" ? "#56f7ff" : "#9aa8da";
    ctx.textAlign = "right";
    ctx.fillText(mapperText, width - 14, height - 10);
    ctx.restore();
  }
}
