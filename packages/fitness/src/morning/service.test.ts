import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";

import type { PlanFile } from "../plan/types";
import { loadJourneyStore } from "../journey/store";
import { runLocalMorning, type MorningIO } from "./service";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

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

function ioWith(weights: { date: string; weightKg: number }[]): { io: MorningIO; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fitness-morning-"));
  dirs.push(dir);
  const file = path.join(dir, "journeys.json");
  const plan = planFixture();
  const name = "plan-82-80-2026-01-01";
  return {
    file,
    io: {
      storeFile: file,
      latestPlan: () => ({ name, plan }),
      loadPlan: (candidate) => (candidate === name ? plan : null),
      loadWeights: () => weights,
    },
  };
}

describe("runLocalMorning", () => {
  it("首次运行用最新计划建立旅程并保存打卡", () => {
    const { io, file } = ioWith([{ date: "2026-01-10", weightKg: 81.5 }]);

    const result = runLocalMorning(
      { today: "2026-01-10", nowIso: "2026-01-10T01:00:00.000Z" },
      io
    );

    expect(result.card.checkedIn).toBe(true);
    expect(loadJourneyStore(file)?.journeys).toHaveLength(1);
    expect(loadJourneyStore(file)?.checkins).toHaveLength(1);
  });

  it("没有当天新体重时只建立旅程，不伪造打卡", () => {
    const { io, file } = ioWith([{ date: "2026-01-09", weightKg: 81.5 }]);

    runLocalMorning(
      { today: "2026-01-10", nowIso: "2026-01-10T01:00:00.000Z" },
      io
    );

    expect(loadJourneyStore(file)?.journeys).toHaveLength(1);
    expect(loadJourneyStore(file)?.checkins).toHaveLength(0);
  });
});
