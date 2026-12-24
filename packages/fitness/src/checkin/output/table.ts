import { newTable } from "@ai-tiny-codes/utils";
import { OutputPort } from "../../core/types";
import { dimText } from "../style";
import { TrackReport, TrackSection } from "../types";

export class TrackTableOutput implements OutputPort<TrackReport> {
  write(report: TrackReport): void {
    renderTrack(report);
  }
}

function formatSection(section: TrackSection): string[] {
  const prefix = section.level === "error" ? "✗ " : section.level === "warn" ? "⚠ " : "";
  const lines = ["", `■ ${prefix}${section.title}`];

  if (section.rows && section.head) {
    const table = newTable(section.head, section.colAligns);
    for (const row of section.rows) table.push(row);
    lines.push(table.toString());
  } else if (section.lines) {
    for (const line of section.lines) lines.push(`  ${line}`);
  }

  if (section.notes) {
    for (const note of section.notes) lines.push(dimText(`  ${note}`));
  }
  return lines;
}

/** 把同一套复盘 section 渲染成可复用的终端文本 */
export function formatReport(title: string, subtitle: string, sections: TrackSection[]): string {
  const lines = ["", `==================== ${title} ====================`, subtitle];
  for (const section of sections) lines.push(...formatSection(section));
  lines.push("", "=====================================================");
  return lines.join("\n");
}

export function formatTrack(report: TrackReport): string {
  return formatReport("减脂打卡复盘", `计划：${report.planName}`, report.sections);
}

export function renderTrack(report: TrackReport): void {
  console.log(formatTrack(report));
}
