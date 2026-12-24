import type { PlanFile } from "../plan/types";
import { listPlans, loadPlan } from "../plan/store";
import { weightsByDate } from "../dataset/weights";
import type { JourneyStore, MorningCard, WeightEntry } from "../journey/types";
import {
  defaultJourneyStorePath,
  loadJourneyStore,
  saveJourneyStore,
} from "../journey/store";
import {
  currentJourneyForDate,
  emptyJourneyStore,
  ensureCutJourney,
  graduateJourney,
  runDailyCheckin,
} from "./run";

export interface MorningIO {
  storeFile: string;
  latestPlan(): { name: string; plan: PlanFile } | null;
  loadPlan(name: string): PlanFile | null;
  loadWeights(plan?: PlanFile): WeightEntry[];
}

export interface LocalMorningOptions {
  today: string;
  nowIso: string;
  graduate?: boolean;
}

export interface LocalMorningResult {
  state: JourneyStore;
  card: MorningCard;
  graduated: boolean;
}

function latestStoredPlan(): { name: string; plan: PlanFile } | null {
  let best: { name: string; plan: PlanFile } | null = null;
  for (const name of listPlans()) {
    const plan = loadPlan(name);
    if (!plan) continue;
    if (!best || plan.createdAt > best.plan.createdAt) best = { name, plan };
  }
  return best;
}

function storedWeights(plan?: PlanFile): WeightEntry[] {
  const merged = new Map<string, number>();
  for (const [date, weightKg] of Object.entries(plan?.dailyWeights ?? {})) {
    if (typeof weightKg === "number" && Number.isFinite(weightKg)) merged.set(date, weightKg);
  }
  for (const [date, weightKg] of Object.entries(weightsByDate())) {
    merged.set(date, weightKg);
  }
  return [...merged.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, weightKg]) => ({ date, weightKg }));
}

export const defaultMorningIO: MorningIO = {
  storeFile: defaultJourneyStorePath(),
  latestPlan: latestStoredPlan,
  loadPlan,
  loadWeights: storedWeights,
};

export function runLocalMorning(
  options: LocalMorningOptions,
  io: MorningIO = defaultMorningIO
): LocalMorningResult {
  let store = loadJourneyStore(io.storeFile) ?? emptyJourneyStore();
  if (store.journeys.length === 0) {
    const latest = io.latestPlan();
    if (!latest) {
      throw new Error("还没有可用计划。请先运行 pnpm fitness:calculate 建立减脂计划。");
    }
    store = ensureCutJourney(store, latest.plan, options.today);
  }

  const journey = currentJourneyForDate(store, options.today);
  let plan: PlanFile | undefined;
  if (journey.kind === "cut") {
    const loaded = io.loadPlan(journey.planName);
    if (!loaded) throw new Error(`找不到旅程引用的计划：${journey.planName}`);
    plan = loaded;
  }

  const input = {
    today: options.today,
    nowIso: options.nowIso,
    weights: io.loadWeights(plan),
    plan,
  };
  const daily = runDailyCheckin(store, input);
  saveJourneyStore(daily.state, io.storeFile);

  if (!options.graduate) {
    return { ...daily, graduated: false };
  }

  const graduated = graduateJourney(daily.state, input);
  saveJourneyStore(graduated.state, io.storeFile);
  return { ...graduated, graduated: true };
}

export function historyFromStore(io: MorningIO = defaultMorningIO): JourneyStore {
  return loadJourneyStore(io.storeFile) ?? emptyJourneyStore();
}
