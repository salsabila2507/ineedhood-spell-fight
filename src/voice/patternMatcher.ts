import type { CommandIntent, MatchResult, PowerScale, VoicePowerTier } from "../types";

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

export function getPowerScale(volume01: number): PowerScale {
  const v = clamp01(volume01);
  const percent = Math.round(v * 100);
  let tier: VoicePowerTier = "NORMAL";
  let multiplier = 1.0;

  if (v >= 0.8) {
    tier = "OVERDRIVE";
    multiplier = 2.0;
  } else if (v >= 0.5) {
    tier = "MAX";
    multiplier = 1.45;
  } else {
    tier = "NORMAL";
    multiplier = 0.85 + v * 0.4;
  }

  return { tier, multiplier, percent, volume01: v };
}

export function normalizeTranscript(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface PatternRule {
  intent: CommandIntent;
  patterns: RegExp[];
  confidence: number;
}

const RULES: PatternRule[] = [
  {
    intent: "slash",
    confidence: 0.95,
    patterns: [
      /\bslash(?:es|ing)?\b/,
      /\bkatana\b/,
      /\bronin\b/,
      /\bcut\s*(?:him|them|down|it)?\b/,
      /\bsword\b/,
      /\bslice\b/,
      /\bblade\b/
    ]
  },
  {
    intent: "ban",
    confidence: 0.94,
    patterns: [
      /\bban(?:ned|ning)?\b/,
      /shadow\s*ban/,
      /\bban\s*hammer\b/,
      /\bhammer\b/,
      /\bcancel\b/,
      /\bsuspend\b/,
      /\bsilence\b/,
      /\bmute\b/,
      /\bblock\s*(?:him|them|founder|that)?\b/,
      /\binterrupt\b/,
      /\bratio(?:ed)?\b/,
      /\bstop\s*(?:him|that|it|charging|founder)?\b/,
      /^(?:ben|band|van)$/
    ]
  },
  {
    intent: "punch",
    confidence: 0.94,
    patterns: [
      /\bpunch(?:es|ing)?\b/,
      /\bstrike\b/,
      /\bhit\s*(?:him|them|hard|founder)?\b/,
      /\bjab\b/,
      /\buppercut\b/,
      /\bsmack\b/,
      /\bbonk\b/,
      /\bsmash\b/,
      /\bblast\b/,
      /\bbeam\b/,
      /\boverdrive\b/,
      /\battack\b/,
      /\bknock\s*(?:out|him)\b/,
      /^(?:panch|bunch|paunch|lunch)$/
    ]
  },
  {
    intent: "rematch",
    confidence: 0.95,
    patterns: [
      /\brematch\b/,
      /\bplay\s*again\b/,
      /\brestart\b/,
      /\brun\s*it\s*back\b/,
      /\bretry\b/,
      /\bone\s*more\b/,
      /\bagain\b/
    ]
  }
];

export function matchPattern(rawText: string): MatchResult {
  const norm = normalizeTranscript(rawText);
  if (!norm) {
    return { intent: null, confidence: 0, matchedBy: "none", rawText };
  }

  for (const rule of RULES) {
    for (const re of rule.patterns) {
      if (re.test(norm)) {
        return {
          intent: rule.intent,
          confidence: rule.confidence,
          matchedBy: "pattern",
          rawText
        };
      }
    }
  }

  return { intent: null, confidence: 0, matchedBy: "none", rawText };
}

/**
 * Anchor phrases used by the local all-MiniLM-L6-v2 Web Worker
 * when a player speaks free-form English outside deterministic patterns.
 */
export const INTENT_ANCHORS: Record<CommandIntent, readonly string[]> = {
  punch: [
    "punch the founder right in the face",
    "fire an overdrive energy blast strike",
    "hit him hard with a fast melee attack",
    "knock out the enemy with a power blow"
  ],
  ban: [
    "ban the founder and drop the ban hammer",
    "cancel and silence the enemy attack right now",
    "interrupt his charge and stun him with a report",
    "mute and suspend this scammer immediately"
  ],
  slash: [
    "slash the founder with the katana",
    "ronin slash cut him down",
    "draw the sword and slice through the enemy",
    "dash forward with a katana slash"
  ],
  rematch: [
    "start a rematch and play again",
    "restart the battle and run it back"
  ]
};
