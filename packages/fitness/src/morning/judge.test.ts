import { describe, expect, it } from "vitest";

import type { MaintenanceJourney } from "../journey/types";
import type { PlanFile } from "../plan/types";
import { assessDay } from "./judge";
import { ensureCutJourney, emptyJourneyStore } from "./run";

function planWithTarget(targetWeightKg: number): PlanFile {
  const input = {
    gender: "male" as const,
    weightKg: 82,
    targetWeightKg,
    heightCm: 180,
    birthYear: 1990,
    trainingMinutes: 150,
    trainingIntensity: 8 as const,
    dietPlan: "532" as const,
    pace: "medium" as const,
    startDate: "2026-01-01",
  };
  return {
    version: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    _note: "",
    input,
    report: { input, baseMetabolism: "1800", exerciseBurn: "300", initialCalories: "2000", macroStages: [], monthlyTargets: [], weeklyTargets: [], estimatedGoalDate: "2026-03-01" },
    checkpoints: [],
  };
}

function datesWithWeights(start: string, count: number, weightAt: (index: number) => number) {
  const startDate = new Date(`${start}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(startDate);
    date.setUTCDate(date.getUTCDate() + index);
    return { date: date.toISOString().slice(0, 10), weightKg: weightAt(index) };
  });
}

describe("assessDay 减脂判断", () => {
  it("用两周趋势判断偏快，而不是依据单日变化", () => {
    const plan = planWithTarget(75);
    const journey = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-14").journeys[0];
    const weights = datesWithWeights("2026-01-01", 14, (index) => 82 - index * 0.25);

    const result = assessDay(journey, weights, "2026-01-14", plan);

    expect(result.facts.trendKgPerWeek).toBeGreaterThan(1.2);
    expect(result.verdict.key).toBe("cut-fast");
    expect(JSON.stringify(result.verdict)).not.toContain("碳水");
  });

  it("体重持续上升时明确写上升，不出现下降负数", () => {
    const plan = planWithTarget(75);
    const journey = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-14").journeys[0];
    const weights = datesWithWeights("2026-01-01", 14, (index) => 81 + index * 0.1);

    const result = assessDay(journey, weights, "2026-01-14", plan);

    expect(result.facts.trendKgPerWeek).toBeLessThan(0);
    expect(result.verdict.key).toBe("cut-slow");
    expect(result.verdict.summary).toContain("上升");
    expect(result.verdict.summary).not.toContain("下降 -");
  });
});

describe("assessDay 维持判断", () => {
  it("四周持续上升时给出上升趋势", () => {
    const journey: MaintenanceJourney = {
      id: "maintenance:2026-01-01",
      kind: "maintenance",
      startedOn: "2026-01-01",
      baselineMa7: 80,
      shownMilestones: [],
    };
    const weights = datesWithWeights("2026-01-01", 28, (index) => 80 + index * 0.05);

    const result = assessDay(journey, weights, "2026-01-28");

    expect(result.facts.trendKgPerWeek).toBeGreaterThan(0.25);
    expect(result.verdict.key).toBe("maintenance-rising");
  });

  it("历史不足时明确不判断趋势", () => {
    const journey: MaintenanceJourney = {
      id: "maintenance:2026-01-01",
      kind: "maintenance",
      startedOn: "2026-01-01",
      baselineMa7: 80,
      shownMilestones: [],
    };
    const weights = datesWithWeights("2026-01-01", 7, () => 80);

    const result = assessDay(journey, weights, "2026-01-07");

    expect(result.facts.trendKgPerWeek).toBeNull();
    expect(result.verdict.key).toBe("maintenance-insufficient");
  });
});
