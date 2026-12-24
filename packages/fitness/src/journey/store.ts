import fs from "fs";
import path from "path";

import { datasDir } from "../utils/project";
import type { JourneyStore } from "./types";

export function defaultJourneyStorePath(): string {
  return datasDir("fitness", "journeys.json");
}

function isStore(value: unknown): value is JourneyStore {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<JourneyStore>;
  return candidate.version === 1 && Array.isArray(candidate.journeys) && Array.isArray(candidate.checkins);
}

export function loadJourneyStore(file = defaultJourneyStorePath()): JourneyStore | null {
  if (!fs.existsSync(file)) return null;
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!isStore(parsed)) throw new Error("结构不正确");
    return parsed;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`旅程记录无法读取：${file}（${reason}）。请先修复文件，不会自动覆盖历史。`);
  }
}

export function saveJourneyStore(store: JourneyStore, file = defaultJourneyStorePath()): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  fs.renameSync(temporary, file);
}
