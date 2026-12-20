import { describe, expect, it } from "vitest";
import { getPowerScale, matchPattern } from "../src/voice/patternMatcher";

describe("Voice Command Mapper (Pattern Matcher + Volume Power Tiers)", () => {
  it("routes punch commands and phonetic variations", () => {
    expect(matchPattern("Punch!").intent).toBe("punch");
    expect(matchPattern("overdrive punch him now").intent).toBe("punch");
    expect(matchPattern("strike the founder").intent).toBe("punch");
    expect(matchPattern("panch").intent).toBe("punch");
    expect(matchPattern("hit him").intent).toBe("punch");
    expect(matchPattern("smash").intent).toBe("punch");
  });

  it("routes ban commands and interrupt phrases", () => {
    expect(matchPattern("BAN!").intent).toBe("ban");
    expect(matchPattern("drop the ban hammer").intent).toBe("ban");
    expect(matchPattern("cancel that scammer").intent).toBe("ban");
    expect(matchPattern("stop him").intent).toBe("ban");
    expect(matchPattern("ratio").intent).toBe("ban");
    expect(matchPattern("Ban hammer!").intent).toBe("ban");
    expect(matchPattern("ban him").intent).toBe("ban");
    expect(matchPattern("shadowban").intent).toBe("ban");
  });

  it("routes slash commands and ronin katana phrases", () => {
    expect(matchPattern("Slash!").intent).toBe("slash");
    expect(matchPattern("Overdrive slash!").intent).toBe("slash");
    expect(matchPattern("Ronin slash").intent).toBe("slash");
    expect(matchPattern("katana").intent).toBe("slash");
    expect(matchPattern("cut him").intent).toBe("slash");
    expect(matchPattern("blade").intent).toBe("slash");
  });

  it("routes rematch commands", () => {
    expect(matchPattern("rematch").intent).toBe("rematch");
    expect(matchPattern("play again").intent).toBe("rematch");
    expect(matchPattern("run it back").intent).toBe("rematch");
  });

  it("returns null for unmatched free-form text so MiniLM worker can handle it", () => {
    const res = matchPattern("send this vaporware founder back to zero");
    expect(res.intent).toBeNull();
    expect(res.matchedBy).toBe("none");
  });

  it("maps volume01 to NORMAL, MAX, and OVERDRIVE power tiers", () => {
    const normal = getPowerScale(0.32);
    expect(normal.tier).toBe("NORMAL");
    expect(normal.percent).toBe(32);
    expect(normal.multiplier).toBeLessThan(1.2);

    const max = getPowerScale(0.68);
    expect(max.tier).toBe("MAX");
    expect(max.percent).toBe(68);
    expect(max.multiplier).toBe(1.45);

    const overdrive = getPowerScale(0.94);
    expect(overdrive.tier).toBe("OVERDRIVE");
    expect(overdrive.percent).toBe(94);
    expect(overdrive.multiplier).toBe(2.0);
  });
});
