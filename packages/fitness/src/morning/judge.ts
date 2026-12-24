import dayjs from "dayjs";
import { roundTo } from "@ai-tiny-codes/utils";

import { buildPlan } from "../calculate/plan";
import {
  average,
  computeMA,
  daysBetween,
  recentPoints,
  regressionLossPerWeek,
} from "../checkin/analyze";
import type {
  CheckinFacts,
  CutJourney,
  Journey,
  MorningVerdict,
  WeightEntry,
} from "../journey/types";
import type { PlanFile } from "../plan/types";

export const CUT_RECENT_DAYS = 14;
export const MAINTENANCE_DAYS = 28;
export const MAINTENANCE_STABLE_KG_PER_WEEK = 0.25;
export const GRADUATION_CONFIRM_DAYS = 7;

export interface DayAssessment {
  facts: CheckinFacts;
  verdict: MorningVerdict;
  candidate: boolean;
}

function normalize(weights: WeightEntry[], today: string): WeightEntry[] {
  const byDate = new Map<string, number>();
  for (const item of weights) {
    if (item.date <= today && Number.isFinite(item.weightKg)) byDate.set(item.date, item.weightKg);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, weightKg]) => ({ date, weightKg }));
}

function rounded(value: number | null): number | null {
  return value === null ? null : roundTo(value, 2);
}

function cutTrendLine(trend: number, style: "window" | "recent"): string {
  if (Math.abs(trend) < 0.005) return style === "window" ? "近 14 天体重基本持平" : "近况基本持平";
  const direction = trend > 0 ? "下降" : "上升";
  const prefix = style === "window" ? "近 14 天约" : "近况约";
  return `${prefix}每周${direction} ${Math.abs(trend).toFixed(2)} kg`;
}

function hasEnoughMaintenanceHistory(points: { date: string }[]): boolean {
  return (
    points.length >= 8 &&
    daysBetween(points[points.length - 1].date, points[0].date) >= 21
  );
}

function sustainedTargetReached(weights: WeightEntry[], today: string, target: number): boolean {
  const byDate = new Map(weights.map((item) => [item.date, item.weightKg] as const));
  const recentDates = Array.from({ length: 7 }, (_, index) =>
    dayjs(today).subtract(index, "day").format("YYYY-MM-DD")
  );
  if (recentDates.filter((date) => byDate.has(date)).length < 5) return false;

  for (const end of recentDates) {
    const window: number[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const date = dayjs(end).subtract(offset, "day").format("YYYY-MM-DD");
      const value = byDate.get(date);
      if (value !== undefined) window.push(value);
    }
    if (window.length < 3 || average(window) > target + 0.005) return false;
  }
  return true;
}

function cutVerdict(
  facts: CheckinFacts,
  plan: PlanFile,
  today: string,
  candidate: boolean
): MorningVerdict {
  if (candidate) {
    return {
      key: "cut-goal-candidate",
      title: "目标已经稳定达到",
      summary: "7 日均线连续 7 天达到目标，可以亲手结束这一轮减脂。",
      action: "确认后运行 pnpm fitness:morning --graduate",
      tone: "good",
    };
  }

  const remaining = facts.targetDistanceKg ?? 0;
  if (remaining <= 0) {
    return {
      key: "cut-at-goal",
      title: "刚碰到目标",
      summary: "今天已经到达目标附近，继续观察几天，确认不是单日波动。",
      tone: "good",
    };
  }

  const trend = facts.trendKgPerWeek;
  if (trend === null) {
    return {
      key: "cut-insufficient",
      title: "趋势还看不清",
      summary: "记录还少，先继续每天留下体重；今天不根据单日数字下判断。",
      tone: "neutral",
    };
  }

  const planRate = buildPlan(plan.input).dailyLossKg * 7;
  if (today > plan.report.estimatedGoalDate) {
    return {
      key: "cut-overdue",
      title: "已经超过计划日",
      summary: `${cutTrendLine(trend, "window")}，当前 7 日均线还差 ${remaining.toFixed(2)} kg。`,
      action: "先看持续趋势与执行情况，不为今天的一次读数调整方案。",
      tone: "attention",
    };
  }
  if (trend > planRate * 1.5) {
    return {
      key: "cut-fast",
      title: "下降偏快",
      summary: `${cutTrendLine(trend, "window")}，明显快于计划。`,
      action: "留意恢复与营养，确认这个节奏能持续。",
      tone: "attention",
    };
  }
  if (trend < planRate * 0.5) {
    return {
      key: "cut-slow",
      title: "进度偏慢",
      summary: `${cutTrendLine(trend, "window")}，慢于计划节奏。`,
      action: "回看最近两周的执行情况，不因一天波动临时改变方案。",
      tone: "attention",
    };
  }
  if (remaining <= Math.max(1, planRate)) {
    return {
      key: "cut-near",
      title: "离目标很近了",
      summary: `7 日均线距目标 ${remaining.toFixed(2)} kg，${cutTrendLine(trend, "recent")}。`,
      action: "保持当前节奏，等稳定达到后再结束这一轮。",
      tone: "good",
    };
  }
  return {
    key: "cut-steady",
    title: "仍在按计划前进",
    summary: `${cutTrendLine(trend, "window")}，节奏接近计划。`,
    action: "继续当前方案，不需要追着单日数字调整。",
    tone: "good",
  };
}

function maintenanceVerdict(facts: CheckinFacts): MorningVerdict {
  const trend = facts.trendKgPerWeek;
  if (trend === null) {
    return {
      key: "maintenance-insufficient",
      title: "还在积累维持趋势",
      summary: "至少需要跨过三周的八次记录，才会判断长期是在稳定、上升还是下降。",
      tone: "neutral",
    };
  }
  if (Math.abs(trend) <= MAINTENANCE_STABLE_KG_PER_WEEK) {
    return {
      key: "maintenance-stable",
      title: "体重保持稳定",
      summary: `近四周平均每周变化 ${trend >= 0 ? "+" : ""}${trend.toFixed(2)} kg，长期趋势平稳。`,
      action: "继续当前节奏，日常波动不需要处理。",
      tone: "good",
    };
  }
  if (trend > 0) {
    return {
      key: "maintenance-rising",
      title: "近四周缓慢上升",
      summary: `近四周平均每周上升 ${trend.toFixed(2)} kg。`,
      action: "先回看这段时间的饮食与训练，不根据今天的一次读数调整。",
      tone: "attention",
    };
  }
  return {
    key: "maintenance-falling",
    title: "近四周缓慢下降",
    summary: `近四周平均每周下降 ${Math.abs(trend).toFixed(2)} kg。`,
    action: "留意能量摄入与恢复，长期继续下降时再复核维持方案。",
    tone: "attention",
  };
}

export function assessDay(
  journey: Journey,
  weightsInput: WeightEntry[],
  today: string,
  plan?: PlanFile
): DayAssessment {
  const weights = normalize(weightsInput, today);
  const daily = computeMA(weights);
  const latest = daily.find((item) => item.date === today);
  if (!latest) throw new Error(`没有找到 ${today} 的体重`);

  const priorIndex = weights.findIndex((item) => item.date === today) - 1;
  const deltaKg = priorIndex >= 0 ? weights[priorIndex].weightKg - latest.weightKg : null;

  if (journey.kind === "cut") {
    if (!plan) throw new Error(`减脂阶段缺少计划：${journey.planName}`);
    const recent = recentPoints(daily, today, CUT_RECENT_DAYS);
    const trend = recent.length >= 2 ? regressionLossPerWeek(recent) : null;
    const targetDistance = latest.ma7 - plan.input.targetWeightKg;
    const total = plan.input.weightKg - plan.input.targetWeightKg;
    const progress = total > 0 ? ((plan.input.weightKg - latest.ma7) / total) * 100 : null;
    const facts: CheckinFacts = {
      weightKg: roundTo(latest.weightKg, 2),
      ma7: latest.ma7,
      deltaKg: rounded(deltaKg),
      trendKgPerWeek: rounded(trend),
      targetDistanceKg: roundTo(targetDistance, 2),
      baselineDeltaKg: null,
      progressPct: progress === null ? null : roundTo(Math.min(100, Math.max(0, progress)), 2),
    };
    const candidate = sustainedTargetReached(weights, today, plan.input.targetWeightKg);
    return { facts, verdict: cutVerdict(facts, plan, today, candidate), candidate };
  }

  const points = recentPoints(daily, today, MAINTENANCE_DAYS);
  const risePerWeek = hasEnoughMaintenanceHistory(points)
    ? -regressionLossPerWeek(points)
    : null;
  const facts: CheckinFacts = {
    weightKg: roundTo(latest.weightKg, 2),
    ma7: latest.ma7,
    deltaKg: rounded(deltaKg),
    trendKgPerWeek: rounded(risePerWeek),
    targetDistanceKg: null,
    baselineDeltaKg: roundTo(latest.ma7 - journey.baselineMa7, 2),
    progressPct: null,
  };
  return { facts, verdict: maintenanceVerdict(facts), candidate: false };
}
