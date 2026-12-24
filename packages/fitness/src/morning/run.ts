import dayjs from "dayjs";
import type { PlanFile } from "../plan/types";
import { planName } from "../plan/store";
import { assessDay } from "./judge";
import type {
  CutJourney,
  DailyCheckin,
  Journey,
  JourneyStore,
  MorningCard,
  WeightEntry,
} from "../journey/types";

export interface RunDailyInput {
  today: string;
  nowIso: string;
  weights: WeightEntry[];
  plan?: PlanFile;
}

export interface RunDailyResult {
  state: JourneyStore;
  card: MorningCard;
}

export function emptyJourneyStore(): JourneyStore {
  return { version: 1, journeys: [], checkins: [] };
}

export function ensureCutJourney(store: JourneyStore, plan: PlanFile, today: string): JourneyStore {
  if (store.journeys.length > 0) return store;
  const journey: CutJourney = {
    id: `cut:${plan.input.startDate}:${plan.input.weightKg}:${plan.input.targetWeightKg}`,
    kind: "cut",
    planName: planName(plan.report),
    startedOn: plan.input.startDate <= today ? plan.input.startDate : today,
    shownMilestones: [],
  };
  return { ...store, journeys: [journey] };
}

export function currentJourneyForDate(state: JourneyStore, today: string): Journey {
  const journey = [...state.journeys]
    .sort((a, b) => a.startedOn.localeCompare(b.startedOn))
    .find((item) => item.startedOn <= today && (!item.endedOn || today <= item.endedOn));
  if (!journey) throw new Error(`找不到 ${today} 对应的健身阶段`);
  return journey;
}

export function runDailyCheckin(state: JourneyStore, input: RunDailyInput): RunDailyResult {
  const journey = currentJourneyForDate(state, input.today);
  const todayWeight = input.weights.find(
    (item) => item.date === input.today && Number.isFinite(item.weightKg)
  );
  const previous = [...state.checkins]
    .filter((item) => item.journeyId === journey.id && item.date === input.today)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];

  if (!todayWeight) {
    return {
      state,
      card: {
        checkedIn: false,
        date: input.today,
        journey,
        latestDate: input.weights[input.weights.length - 1]?.date ?? "",
        record: null,
        newMilestones: [],
        recent: recentCheckins(state, journey.id, input.today),
        currentStreak: 0,
        totalCheckins: countCheckins(state, journey.id),
        candidate: false,
      },
    };
  }

  const assessment = assessDay(journey, input.weights, input.today, input.plan);
  const { facts, verdict, candidate } = assessment;
  const record: DailyCheckin = {
    id: `${journey.id}:${input.today}`,
    journeyId: journey.id,
    date: input.today,
    facts,
    verdict,
    completedAt: previous?.completedAt ?? input.nowIso,
    updatedAt: input.nowIso,
  };
  const checkins = [
    ...state.checkins.filter((item) => item.id !== record.id),
    record,
  ];
  const currentStreak = streakFor(checkins, journey.id, input.today);
  const totalCheckins = checkins.filter((item) => item.journeyId === journey.id).length;
  const earned = earnedMilestones(currentStreak, totalCheckins, facts.progressPct);
  const newlyEarned = earned.filter((key) => !journey.shownMilestones.includes(key));
  const newMilestones = newestMilestonePerKind(newlyEarned);
  const nextJourney = {
    ...journey,
    shownMilestones: [...journey.shownMilestones, ...newlyEarned],
  };
  const nextState: JourneyStore = {
    ...state,
    journeys: state.journeys.map((item) => (item.id === journey.id ? nextJourney : item)),
    checkins,
  };

  return {
    state: nextState,
    card: {
      checkedIn: true,
      date: input.today,
      journey,
      latestDate: input.today,
      record,
      newMilestones,
      recent: recentCheckins(nextState, journey.id, input.today),
      currentStreak,
      totalCheckins,
      candidate,
    },
  };
}

function countCheckins(state: JourneyStore, journeyId: string): number {
  return state.checkins.filter((item) => item.journeyId === journeyId).length;
}

function streakFor(checkins: DailyCheckin[], journeyId: string, today: string): number {
  const dates = new Set(checkins.filter((item) => item.journeyId === journeyId).map((item) => item.date));
  let streak = 0;
  let cursor = dayjs(today);
  while (dates.has(cursor.format("YYYY-MM-DD"))) {
    streak += 1;
    cursor = cursor.subtract(1, "day");
  }
  return streak;
}

function earnedMilestones(streak: number, total: number, progressPct: number | null): string[] {
  const milestones: string[] = [];
  for (const threshold of [7, 30, 100]) {
    if (streak >= threshold) milestones.push(`streak:${threshold}`);
    if (total >= threshold) milestones.push(`total:${threshold}`);
  }
  for (const threshold of [25, 50, 75, 90, 100]) {
    if (progressPct !== null && progressPct >= threshold) milestones.push(`progress:${threshold}`);
  }
  return milestones;
}

export interface GraduationResult extends RunDailyResult {
  maintenance: Extract<Journey, { kind: "maintenance" }>;
}

export function graduateJourney(state: JourneyStore, input: RunDailyInput): GraduationResult {
  const journey = currentJourneyForDate(state, input.today);
  if (journey.kind !== "cut" || journey.endedOn) {
    throw new Error("这一轮已经结束，不需要重复确认");
  }

  const daily = runDailyCheckin(state, input);
  if (!daily.card.checkedIn || !daily.card.record) {
    throw new Error("今天还没有完成新体重打卡，还不能结束这一轮");
  }
  if (!daily.card.candidate) {
    throw new Error("7 日均线还没有连续 7 天稳定达到目标，还不能结束这一轮");
  }

  const closed = { ...journey, endedOn: input.today };
  const maintenance: Extract<Journey, { kind: "maintenance" }> = {
    id: `maintenance:${input.today}`,
    kind: "maintenance",
    startedOn: dayjs(input.today).add(1, "day").format("YYYY-MM-DD"),
    baselineMa7: daily.card.record.facts.ma7,
    shownMilestones: [],
  };
  const nextState: JourneyStore = {
    ...daily.state,
    journeys: [
      ...daily.state.journeys.map((item) => (item.id === journey.id ? closed : item)),
      maintenance,
    ],
  };
  return { ...daily, state: nextState, maintenance };
}

function recentCheckins(state: JourneyStore, journeyId: string, today: string) {
  const dates = new Set(
    state.checkins.filter((item) => item.journeyId === journeyId).map((item) => item.date)
  );
  return Array.from({ length: 14 }, (_, index) => {
    const date = dayjs(today).subtract(13 - index, "day").format("YYYY-MM-DD");
    return { date, checkedIn: dates.has(date) };
  });
}

function newestMilestonePerKind(keys: string[]): string[] {
  const newest = new Map<string, { key: string; value: number }>();
  for (const key of keys) {
    const [kind, raw] = key.split(":");
    const value = Number(raw);
    const current = newest.get(kind);
    if (!current || value > current.value) newest.set(kind, { key, value });
  }
  return [...newest.values()].map((item) => item.key);
}
