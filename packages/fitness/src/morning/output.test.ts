import { describe, expect, it } from "vitest";

import type { PlanFile } from "../plan/types";
import { renderHistory, renderMorningCard } from "./output";
import { emptyJourneyStore, ensureCutJourney, runDailyCheckin } from "./run";

function planFixture(): PlanFile {
  const input = {
    gender: "male" as const,
    weightKg: 82,
    targetWeightKg: 80,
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

describe("renderMorningCard", () => {
  it("新体重生成短晨报并明确今日已打卡", () => {
    const plan = planFixture();
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-10");
    const result = runDailyCheckin(initial, {
      today: "2026-01-10",
      nowIso: "2026-01-10T01:00:00.000Z",
      weights: [{ date: "2026-01-10", weightKg: 81.5 }],
      plan,
    });

    const output = renderMorningCard(result.card);

    expect(output).toContain("今日已打卡");
    expect(output).toContain("81.50 kg");
    expect(output).toContain("本轮累计 1 次");
    expect(output.split("\n").length).toBeLessThanOrEqual(24);
  });

  it("当天未称重时显示未打卡和最新日期", () => {
    const plan = planFixture();
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-10");
    const result = runDailyCheckin(initial, {
      today: "2026-01-10",
      nowIso: "2026-01-10T01:00:00.000Z",
      weights: [{ date: "2026-01-09", weightKg: 81.5 }],
      plan,
    });

    const output = renderMorningCard(result.card);

    expect(output).toContain("今天尚未打卡");
    expect(output).toContain("2026-01-09");
    expect(output).toContain("不会产生今天的打卡");
  });
});

describe("renderHistory", () => {
  it("按旅程显示打卡记录和判断摘要", () => {
    const plan = planFixture();
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-10");
    const result = runDailyCheckin(initial, {
      today: "2026-01-10",
      nowIso: "2026-01-10T01:00:00.000Z",
      weights: [{ date: "2026-01-10", weightKg: 81.5 }],
      plan,
    });

    const output = renderHistory(result.state);

    expect(output).toContain("减脂旅程");
    expect(output).toContain("2026-01-10");
    expect(output).toContain(result.card.record?.verdict.title ?? "");
  });
});
