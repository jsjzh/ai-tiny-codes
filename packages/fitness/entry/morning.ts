import dayjs from "dayjs";

import { loadProjectEnv } from "@ai-tiny-codes/keepstrong";
import { syncWeights } from "../src/sync";
import { renderGraduation, renderMorningCard } from "../src/morning/output";
import { runLocalMorning } from "../src/morning/service";

async function syncToday(today: string): Promise<void> {
  const from = dayjs(today).subtract(364, "day").format("YYYY-MM-DD");
  try {
    await syncWeights({ from, to: today });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const earliest = message.match(/earliest allowed date \((\d{8})\)/)?.[1];
    if (!earliest) throw error;
    const earliestDate = `${earliest.slice(0, 4)}-${earliest.slice(4, 6)}-${earliest.slice(6, 8)}`;
    if (earliestDate <= from) throw error;
    await syncWeights({ from: earliestDate, to: today });
  }
}

async function main(): Promise<void> {
  const today = dayjs().format("YYYY-MM-DD");
  const nowIso = new Date().toISOString();
  const graduate = process.argv.includes("--graduate");

  loadProjectEnv();
  try {
    await syncToday(today);
  } catch (error) {
    console.error(`✗ 同步失败，今天没有产生打卡：${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }

  try {
    const result = runLocalMorning({ today, nowIso, graduate });
    console.log("");
    console.log(result.graduated ? renderGraduation(result.card) : renderMorningCard(result.card));
    console.log("");
  } catch (error) {
    if (graduate) {
      const daily = runLocalMorning({ today, nowIso, graduate: false });
      console.log("");
      console.log(renderMorningCard(daily.card));
      console.log("");
    }
    console.error(`✗ ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(`✗ 晨间打卡失败：${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
