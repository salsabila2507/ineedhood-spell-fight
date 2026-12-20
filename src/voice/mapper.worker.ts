/// <reference lib="webworker" />
import { env, pipeline } from "@huggingface/transformers";
import type { CommandIntent } from "../types";
import { INTENT_ANCHORS } from "./patternMatcher";

type WorkerInMessage =
  | { type: "init" }
  | { type: "classify"; id: number; text: string };

type WorkerOutMessage =
  | { type: "status"; status: "loading_minilm" | "minilm_ready" | "fallback"; detail?: string }
  | { type: "result"; id: number; intent: CommandIntent | null; confidence: number; rawText: string };

interface ExtractorOutput {
  data: Float32Array;
}

type FeatureExtractor = (
  text: string,
  options?: { pooling?: "mean"; normalize?: boolean }
) => Promise<ExtractorOutput>;

let extractor: FeatureExtractor | null = null;
const anchorVectors: { intent: CommandIntent; vec: Float32Array }[] = [];

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

async function initMiniLM(): Promise<void> {
  self.postMessage({ type: "status", status: "loading_minilm" } satisfies WorkerOutMessage);

  try {
    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const pipe = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
      dtype: "q8"
    });
    extractor = pipe as unknown as FeatureExtractor;

    anchorVectors.length = 0;
    const intents = Object.keys(INTENT_ANCHORS) as CommandIntent[];
    for (const intent of intents) {
      for (const phrase of INTENT_ANCHORS[intent]) {
        const out = await extractor(phrase, { pooling: "mean", normalize: true });
        anchorVectors.push({ intent, vec: new Float32Array(out.data) });
      }
    }

    self.postMessage({ type: "status", status: "minilm_ready" } satisfies WorkerOutMessage);
  } catch (err) {
    extractor = null;
    const detail = err instanceof Error ? err.message : "MiniLM unavailable";
    self.postMessage({ type: "status", status: "fallback", detail } satisfies WorkerOutMessage);
  }
}

async function classifyText(id: number, text: string): Promise<void> {
  if (!extractor || anchorVectors.length === 0) {
    self.postMessage({
      type: "result",
      id,
      intent: null,
      confidence: 0,
      rawText: text
    } satisfies WorkerOutMessage);
    return;
  }

  try {
    const out = await extractor(text, { pooling: "mean", normalize: true });
    const vec = out.data;

    let bestIntent: CommandIntent | null = null;
    let bestScore = -1;

    for (const anchor of anchorVectors) {
      const score = dot(vec, anchor.vec);
      if (score > bestScore) {
        bestScore = score;
        bestIntent = anchor.intent;
      }
    }

    const threshold = 0.42;
    self.postMessage({
      type: "result",
      id,
      intent: bestScore >= threshold ? bestIntent : null,
      confidence: Math.max(0, bestScore),
      rawText: text
    } satisfies WorkerOutMessage);
  } catch {
    self.postMessage({
      type: "result",
      id,
      intent: null,
      confidence: 0,
      rawText: text
    } satisfies WorkerOutMessage);
  }
}

self.addEventListener("message", (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (msg.type === "init") {
    void initMiniLM();
  } else if (msg.type === "classify") {
    void classifyText(msg.id, msg.text);
  }
});
