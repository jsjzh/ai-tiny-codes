import { describe, expect, it } from "vitest";

import type { PlanFile } from "../plan/types";
import { emptyJourneyStore, ensureCutJourney, graduateJourney, runDailyCheckin } from "./run";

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
  const report = { input, baseMetabolism: "1800", exerciseBurn: "300", initialCalories: "2000", macroStages: [], monthlyTargets: [], weeklyTargets: [], estimatedGoalDate: "2026-03-01" };
  return { version: 1, createdAt: "2026-01-01T00:00:00.000Z", _note: "", input, report, checkpoints: [] };
}

describe("runDailyCheckin", () => {
  it("同一天重复运行只保留一次打卡", () => {
    const plan = planFixture();
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-10");
    const input = {
      today: "2026-01-10",
      nowIso: "2026-01-10T01:00:00.000Z",
      weights: [{ date: "2026-01-10", weightKg: 81.5 }],
      plan,
    };

    const first = runDailyCheckin(initial, input);
    const second = runDailyCheckin(first.state, { ...input, nowIso: "2026-01-10T02:00:00.000Z" });

    expect(first.card.checkedIn).toBe(true);
    expect(second.card.checkedIn).toBe(true);
    expect(second.state.checkins).toHaveLength(1);
    expect(second.state.checkins[0].completedAt).toBe("2026-01-10T01:00:00.000Z");
  });
});

describe("每日打卡完成规则", () => {
  it("今天没有新体重时不会产生打卡", () => {
    const plan = planFixture();
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-10");
    const result = runDailyCheckin(initial, {
      today: "2026-01-10",
      nowIso: "2026-01-10T01:00:00.000Z",
      weights: [{ date: "2026-01-09", weightKg: 81.5 }],
      plan,
    });

    expect(result.card.checkedIn).toBe(false);
    expect(result.card.latestDate).toBe("2026-01-09");
    expect(result.state.checkins).toHaveLength(0);
  });

  it("连续打卡里程碑只出现一次", () => {
    const plan = planFixture();
    let state = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-01");
    const weights: { date: string; weightKg: number }[] = [];
    let last = runDailyCheckin(state, {
      today: "2026-01-01",
      nowIso: "2026-01-01T01:00:00.000Z",
      weights: [{ date: "2026-01-01", weightKg: 81.5 }],
      plan,
    });
    weights.push({ date: "2026-01-01", weightKg: 81.5 });

    for (let day = 2; day <= 7; day += 1) {
      const date = `2026-01-0${day}`;
      weights.push({ date, weightKg: 82 - day * 0.05 });
      last = runDailyCheckin(last.state, {
        today: date,
        nowIso: `${date}T01:00:00.000Z`,
        weights: [...weights],
        plan,
      });
    }

    expect(last.card.currentStreak).toBe(7);
    expect(last.card.newMilestones).toContain("streak:7");
    expect(last.card.newMilestones).toContain("total:7");

    const rerun = runDailyCheckin(last.state, {
      today: "2026-01-07",
      nowIso: "2026-01-07T02:00:00.000Z",
      weights,
      plan,
    });
    expect(rerun.card.newMilestones).toEqual([]);
  });
});

describe("减脂到维持的阶段转换", () => {
  it("稳定达标后确认毕业，下一天进入维持模式", () => {
    const plan = { ...planFixture(), input: { ...planFixture().input, targetWeightKg: 80 } };
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-20");
    const weights = Array.from({ length: 20 }, (_, index) => ({
      date: `2026-01-${String(index + 1).padStart(2, "0")}`,
      weightKg: 80,
    }));
    const input = {
      today: "2026-01-20",
      nowIso: "2026-01-20T01:00:00.000Z",
      weights,
      plan,
    };

    const graduated = graduateJourney(initial, input);
    const cut = graduated.state.journeys.find((item) => item.kind === "cut");
    const maintenance = graduated.state.journeys.find((item) => item.kind === "maintenance");

    expect(cut?.endedOn).toBe("2026-01-20");
    expect(maintenance?.startedOn).toBe("2026-01-21");
    expect(maintenance?.kind).toBe("maintenance");
    expect(maintenance?.kind === "maintenance" ? maintenance.baselineMa7 : null).toBe(80);

    const nextDay = runDailyCheckin(graduated.state, {
      today: "2026-01-21",
      nowIso: "2026-01-21T01:00:00.000Z",
      weights: [...weights, { date: "2026-01-21", weightKg: 80 }],
      plan,
    });
    expect(nextDay.card.journey.kind).toBe("maintenance");
    expect(nextDay.state.checkins).toHaveLength(2);
  });

  it("没有达到毕业条件时确认不会改变状态", () => {
    const plan = { ...planFixture(), input: { ...planFixture().input, targetWeightKg: 80 } };
    const initial = ensureCutJourney(emptyJourneyStore(), plan, "2026-01-10");
    const input = {
      today: "2026-01-10",
      nowIso: "2026-01-10T01:00:00.000Z",
      weights: [{ date: "2026-01-10", weightKg: 82 }],
      plan,
    };

    expect(() => graduateJourney(initial, input)).toThrow("还不能结束");
    expect(initial.journeys).toHaveLength(1);
    expect(initial.checkins).toHaveLength(0);
  });
});
