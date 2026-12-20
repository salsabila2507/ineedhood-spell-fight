export type CommandIntent = "punch" | "ban" | "slash" | "rematch";

export type VoicePowerTier = "NORMAL" | "MAX" | "OVERDRIVE";

export type Faction = "CT" | "FOUNDER";

export type FighterId = "0xYAS" | "SEE-ZED";

export type MapperStatus = "pattern_only" | "loading_minilm" | "minilm_ready" | "fallback";

export type MicStatus = "idle" | "listening" | "denied" | "unsupported";

export type MatchPhase = "splash" | "fighting" | "victory" | "defeat";

export interface PowerScale {
  tier: VoicePowerTier;
  multiplier: number;
  percent: number;
  volume01: number;
}

export interface MatchResult {
  intent: CommandIntent | null;
  confidence: number;
  matchedBy: "pattern" | "minilm" | "none";
  rawText: string;
}

export interface RosterSlot {
  id: string;
  displayName: string;
  faction: Faction;
  role: string;
  playableInMvp: boolean;
}

/**
 * 3 CT (Crypto Twitter) vs 3 Founders architecture.
 * MVP ships a pure 1v1: 0xYAS (CT) vs SEE-ZED (Founder).
 */
export const ROSTER_3V3: readonly RosterSlot[] = [
  { id: "0xYAS", displayName: "0xYAS", faction: "CT", role: "Voice Striker", playableInMvp: true },
  { id: "MEMEMASTER", displayName: "MEMEMASTER", faction: "CT", role: "Meme Disruptor", playableInMvp: false },
  { id: "MEDUSA", displayName: "MEDUSA", faction: "CT", role: "Stun Caster", playableInMvp: false },
  { id: "SEE-ZED", displayName: "SEE-ZED", faction: "FOUNDER", role: "Founder", playableInMvp: true },
  { id: "FOUNDER_B", displayName: "THE PITCH", faction: "FOUNDER", role: "Roadmap Tank", playableInMvp: false },
  { id: "FOUNDER_C", displayName: "EXIT LIQ", faction: "FOUNDER", role: "Dump Striker", playableInMvp: false }
] as const;

export interface MatchStats {
  maxVoicePercent: number;
  commandsCast: number;
  overdrives: number;
  interrupts: number;
  slashes: number;
}
