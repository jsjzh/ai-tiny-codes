import dayjs from "dayjs";

import { buildTrackReport } from "../checkin";
import { formatReport, formatTrack } from "../checkin/output/table";
import type { TrackReport, TrackSection } from "../checkin/types";
import type { DailyCheckin, JourneyStore, MorningCard } from "../journey/types";
import { milestoneLabel } from "./output";

export interface MorningDetailsOptions {
  buildCutReport?: (planName: string) => TrackReport;
}

function signed(value: number, digits = 2): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}`;
}

function deltaText(delta: number | null): string {
  if (delta === null) return "—";
  if (Math.abs(delta) < 0.005) return "→ 0.00";
  return delta > 0 ? `↓ ${delta.toFixed(2)}` : `↑ ${Math.abs(delta).toFixed(2)}`;
}

function maintenanceTrendText(trend: number | null): string {
  if (trend === null) return "待积累（至少 8 次且跨 21 天）";
  if (Math.abs(trend) <= 0.25) return `${signed(trend)} kg/周（稳定）`;
  return `${signed(trend)} kg/周（${trend > 0 ? "上升" : "下降"}）`;
}

function journeyDay(card: MorningCard): number {
  return dayjs(card.date).diff(dayjs(card.journey.startedOn), "day") + 1;
}

function latestRecord(card: MorningCard, state: JourneyStore): DailyCheckin | null {
  if (card.record) return card.record;
  return (
    state.checkins
      .filter((item) => item.journeyId === card.journey.id && item.date <= card.date)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
  );
}

function maintenanceSections(card: MorningCard, state: JourneyStore): TrackSection[] {
  const latest = latestRecord(card, state);
  const facts = latest?.facts;
  const overviewRows: string[][] = [
    ["今日状态", card.checkedIn ? "✓ 今日已打卡" : "今天尚未打卡"],
    ["阶段", `长期维持 · 第 ${journeyDay(card)} 天`],
    ["最近记录", facts && latest ? `${facts.weightKg.toFixed(2)} kg（${latest.date}）` : "暂无"],
    ["7 日均", facts ? `${facts.ma7.toFixed(2)} kg` : "—"],
    ["日环比", facts ? deltaText(facts.deltaKg) : "—"],
    ["较毕业时", facts?.baselineDeltaKg != null ? `${signed(facts.baselineDeltaKg)} kg` : "—"],
    ["近四周趋势", maintenanceTrendText(facts?.trendKgPerWeek ?? null)],
    ["连续打卡", `${card.currentStreak} 天`],
    ["本轮累计", `${card.totalCheckins} 次`],
    ["最近 14 天", card.recent.map((item) => (item.checkedIn ? "●" : "·")).join(" ")],
  ];
  if (card.newMilestones.length > 0) {
    overviewRows.push(["今日里程碑", card.newMilestones.map(milestoneLabel).join("、")]);
  }

  const sections: TrackSection[] = [
    {
      key: "maintenance-overview",
      title: "维持概览",
      head: ["指标", "数值"],
      colAligns: ["left", "left"],
      rows: overviewRows,
    },
  ];

  const records = state.checkins
    .filter((item) => item.journeyId === card.journey.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 28);

  if (records.length === 0) {
    sections.push({
      key: "maintenance-checkins",
      title: "最近打卡",
      lines: ["还没有维持期打卡记录。"],
    });
  } else {
    sections.push({
      key: "maintenance-checkins",
      title: "最近 28 次打卡",
      head: ["日期", "体重(kg)", "7日均(kg)", "日变化", "四周趋势", "判断"],
      colAligns: ["left", "right", "right", "right", "right", "left"],
      rows: records.map((record) => [
        record.date,
        record.facts.weightKg.toFixed(2),
        record.facts.ma7.toFixed(2),
        deltaText(record.facts.deltaKg),
        record.facts.trendKgPerWeek === null
          ? "待积累"
          : `${signed(record.facts.trendKgPerWeek)} kg/周`,
        record.verdict.title,
      ]),
    });
  }

  return sections;
}

/** 默认的完整晨报复盘：减脂阶段复用原 checkin 全部表格，维持阶段输出维持明细 */
export function renderMorningDetails(
  card: MorningCard,
  state: JourneyStore,
  options: MorningDetailsOptions = {}
): string {
  if (card.journey.kind === "cut") {
    const build = options.buildCutReport ?? buildTrackReport;
    return formatTrack(build(card.journey.planName));
  }
  return formatReport(
    "长期维持复盘",
    `阶段：长期维持（自 ${card.journey.startedOn} 起）`,
    maintenanceSections(card, state)
  );
}
