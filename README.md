# I NEED HOOD — Spell Fight 2.5D (CT vs Founders)

Standalone static MVP of **Spell Fight 2.5D**, a zero-button pure voice combat game in the **I Need Hood** universe (**CT / Crypto Twitter vs Founders**).

- **MVP Matchup**: pure 1v1, `0xYAS` (CT, Ronin) vs `SEE-ZED` (Founder), using the approved cel-shaded anime character art.
- **100% Pure Voice Combat**: Zero action buttons during battle. Speak in English; louder voice = stronger power (`NORMAL` → `MAX` → `OVERDRIVE`).
- **$0/month Static Hosting**: Built for **Cloudflare Pages** (no backend, no LLM APIs).

## Core English Voice Commands
- **`"Punch"`** — Fast 2.5D neon energy strike with hitstop and volume-scaled knockback.
- **`"Ban"`** — Drops a giant glowing `BAN` hammer onto `SEE-ZED`, interrupting active Founder telegraphs (`"4!"`, `"IGNORE FUD"`, `"SAFU SHIELD"`) and stunning him (stun scales with Voice Power).
- **`"Ronin Slash"`** — `0xYAS` dash-slashes with his katana, leaving a glowing cyan/steel anime slash arc across `SEE-ZED`, with speed-lines on `OVERDRIVE`, hitstop, and volume-scaled damage.
- **`"Rematch"`** — Restarts after Victory/Defeat.

## Local Development & Testing
```bash
npm install
npm test
npm run dev
npm run build
```

## Deploy to Cloudflare Pages ($0/month)

`public/_headers` is already included with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` so multithreaded local MiniLM inference works cleanly.

### Option 1: Wrangler CLI (Fastest)
```bash
npm run build
npx wrangler pages deploy dist --project-name=spell-fight-mvp
```

### Option 2: Cloudflare Dashboard (Git or Drag-and-Drop)
1. Run `npm run build` to generate `dist/`.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages**:
   - **Direct Upload**: drag and drop the `dist/` folder.
   - **Git Integration**: connect the repo with Build Command `npm run build` and Build Output Directory `dist`.
3. Attach your custom domain (e.g. `spell.ineedhood.com`) for automatic HTTPS (required by browser Microphone & Web Speech API).
