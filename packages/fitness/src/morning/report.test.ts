import { describe, expect, it } from "vitest";

import type { TrackReport } from "../checkin/types";
import type {
  CutJourney,
  DailyCheckin,
  JourneyStore,
  MaintenanceJourney,
  MorningCard,
} from "../journey/types";
import { renderMorningDetails } from "./report";

function cutCard(): MorningCard {
  const journey: CutJourney = {
    id: "cut:2026-01-01:82:80",
    kind: "cut",
    planName: "plan-82-80-2026-01-01",
    startedOn: "2026-01-01",
    shownMilestones: [],
  };
  return {
    checkedIn: true,
    date: "2026-01-10",
    journey,
    latestDate: "2026-01-10",
    record: null,
    newMilestones: [],
    recent: [{ date: "2026-01-10", checkedIn: true }],
    currentStreak: 1,
    totalCheckins: 1,
    candidate: false,
  };
}

describe("renderMorningDetails", () => {
  it("减脂阶段默认带出原 checkin 的完整复盘 section", () => {
    const fakeReport: TrackReport = {
      planName: "plan-82-80-2026-01-01",
      sections: [
        {
          key: "weight",
          title: "每日概览",
          head: ["指标", "数值"],
          rows: [["最新体重", "81.50 kg（2026-01-10）"]],
        },
        { key: "trend", title: "趋势与平台期", lines: ["趋势：下降中（0.80 kg/周）"] },
      ],
    };

    const output = renderMorningDetails(
      cutCard(),
      { version: 1, journeys: [], checkins: [] },
      { buildCutReport: () => fakeReport }
    );

    expect(output).toContain("减脂打卡复盘");
    expect(output).toContain("■ 每日概览");
    expect(output).toContain("81.50 kg");
    expect(output).toContain("■ 趋势与平台期");
    expect(output).toContain("下降中");
  });

  it("维持阶段输出概览表和最近 28 次打卡表", () => {
    const journey: MaintenanceJourney = {
      id: "maintenance:2026-02-01",
      kind: "maintenance",
      startedOn: "2026-02-01",
      baselineMa7: 75,
      shownMilestones: [],
    };
    const record: DailyCheckin = {
      id: `${journey.id}:2026-02-10`,
      journeyId: journey.id,
      date: "2026-02-10",
      facts: {
        weightKg: 75.4,
        ma7: 75.5,
        deltaKg: 0.2,
        trendKgPerWeek: 0.12,
        targetDistanceKg: null,
        baselineDeltaKg: 0.5,
        progressPct: null,
      },
      verdict: {
        key: "maintenance-stable",
        title: "体重保持稳定",
        summary: "长期趋势平稳。",
        tone: "good",
      },
      completedAt: "2026-02-10T01:00:00.000Z",
      updatedAt: "2026-02-10T01:00:00.000Z",
    };
    const state: JourneyStore = { version: 1, journeys: [journey], checkins: [record] };
    const card: MorningCard = {
      checkedIn: true,
      date: "2026-02-10",
      journey,
      latestDate: "2026-02-10",
      record,
      newMilestones: ["streak:7"],
      recent: [{ date: "2026-02-10", checkedIn: true }],
      currentStreak: 7,
      totalCheckins: 10,
      candidate: false,
    };

    const output = renderMorningDetails(card, state);

    expect(output).toContain("长期维持复盘");
    expect(output).toContain("■ 维持概览");
    expect(output).toContain("75.50 kg");
    expect(output).toContain("+0.12 kg/周（稳定）");
    expect(output).toContain("■ 最近 28 次打卡");
    expect(output).toContain("体重保持稳定");
    expect(output).toContain("连续打卡");
  });
});
