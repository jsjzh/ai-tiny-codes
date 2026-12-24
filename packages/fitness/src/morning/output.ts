import chalk from "chalk";
import dayjs from "dayjs";

import type { DailyCheckin, Journey, JourneyStore, MorningCard } from "../journey/types";

function dateText(date: string): string {
  return date.replace(/-/g, ".");
}

function journeyLabel(journey: Journey): string {
  return journey.kind === "cut" ? `减脂 · ${journey.planName}` : "长期维持";
}

function deltaText(delta: number | null): string {
  if (delta === null) return "较上次 —";
  if (Math.abs(delta) < 0.005) return "较上次 → 0.00";
  return delta > 0 ? `较上次 ↓ ${delta.toFixed(2)}` : `较上次 ↑ ${Math.abs(delta).toFixed(2)}`;
}

function stripText(card: MorningCard): string {
  return card.recent.map((item) => (item.checkedIn ? "●" : "·")).join(" ");
}

export function milestoneLabel(key: string): string {
  const [kind, raw] = key.split(":");
  const value = Number(raw);
  if (kind === "streak") return `连续打卡 ${value} 天`;
  if (kind === "total") return `累计完成 ${value} 次打卡`;
  if (kind === "progress") return `减脂进度达到 ${value}%`;
  return key;
}

function journeyDay(card: MorningCard): number {
  return dayjs(card.date).diff(dayjs(card.journey.startedOn), "day") + 1;
}

export function renderMorningCard(card: MorningCard): string {
  const lines: string[] = [];
  const stamp = card.checkedIn ? chalk.green("今日已打卡") : chalk.yellow("今天尚未打卡");
  lines.push(chalk.bold("FITNESS DAILY"));
  lines.push(`${dateText(card.date)} · 本轮第 ${journeyDay(card)} 天 · ${stamp}`);
  lines.push(chalk.dim(journeyLabel(card.journey)));
  lines.push("");

  if (!card.checkedIn || !card.record) {
    lines.push("今天还没有新体重。");
    lines.push(
      card.latestDate
        ? `最新体重日期：${card.latestDate}。称重并同步后，今天才会产生打卡。`
        : "还没有体重记录。称重并同步后，今天才会产生打卡。"
    );
    lines.push("没有新体重不会产生今天的打卡。");
    lines.push("");
  } else {
    const { facts, verdict } = card.record;
    lines.push(`${chalk.bold(`${facts.weightKg.toFixed(2)} kg`)}  ${deltaText(facts.deltaKg)}`);
    if (card.journey.kind === "cut") {
      const distance = facts.targetDistanceKg ?? 0;
      const target =
        distance <= 0
          ? `已达到目标 ${Math.abs(distance).toFixed(2)} kg`
          : `距目标 ${distance.toFixed(2)} kg`;
      lines.push(`7 日均 ${facts.ma7.toFixed(2)} kg · ${target}`);
    } else {
      const delta = facts.baselineDeltaKg ?? 0;
      const sign = delta >= 0 ? "+" : "";
      const trend = facts.trendKgPerWeek === null ? "趋势待积累" : `四周 ${facts.trendKgPerWeek >= 0 ? "+" : ""}${facts.trendKgPerWeek.toFixed(2)} kg/周`;
      lines.push(`7 日均 ${facts.ma7.toFixed(2)} kg · 较毕业时 ${sign}${delta.toFixed(2)} kg · ${trend}`);
    }
    lines.push("");
    lines.push(`${chalk.bold("判断")} · ${verdict.title}`);
    lines.push(verdict.summary);
    if (verdict.action) lines.push(chalk.dim(`→ ${verdict.action}`));
    lines.push("");
  }

  lines.push(`最近 14 天  ${stripText(card)}`);
  lines.push(`连续 ${card.currentStreak} 天 · 本轮累计 ${card.totalCheckins} 次`);
  if (card.newMilestones.length > 0) {
    const text = card.newMilestones.map(milestoneLabel).join(" · ");
    lines.push(chalk.green(`里程碑 · ${text}`));
  }
  return lines.join("\n");
}

function renderCheckin(record: DailyCheckin): string[] {
  return [
    `${record.date}  ${record.facts.weightKg.toFixed(2)} kg  ${record.verdict.title}`,
    chalk.dim(`  ${record.verdict.summary}`),
  ];
}

export function renderHistory(store: JourneyStore): string {
  if (store.journeys.length === 0) return "还没有健身旅程，先用 pnpm fitness:morning 完成第一次打卡。";

  const lines = [chalk.bold("FITNESS HISTORY"), ""];
  for (const journey of store.journeys) {
    const records = store.checkins
      .filter((item) => item.journeyId === journey.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    const kind = journey.kind === "cut" ? `减脂旅程 · ${journey.planName}` : "长期维持";
    const end = journey.endedOn ?? "进行中";
    lines.push(`■ ${kind}`);
    lines.push(`${journey.startedOn} → ${end} · 累计 ${records.length} 次`);
    if (journey.shownMilestones.length > 0) {
      lines.push(chalk.dim(`里程碑：${journey.shownMilestones.map(milestoneLabel).join("、")}`));
    }
    if (records.length === 0) {
      lines.push(chalk.dim("  暂无打卡"));
    } else {
      for (const record of records) lines.push(...renderCheckin(record));
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

export function renderGraduation(card: MorningCard): string {
  const record = card.record;
  const lines = [chalk.bold("减脂这一轮完成了"), ""];
  if (record) {
    lines.push(`稳定收尾体重：7 日均 ${record.facts.ma7.toFixed(2)} kg`);
  }
  lines.push("今天仍记在减脂旅程里，明天起晨报会按四周趋势进入长期维持模式。");
  lines.push(chalk.dim("目标完成不是新的起点，先把已经做到的事情收好。"));
  return lines.join("\n");
}
