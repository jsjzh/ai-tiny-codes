import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";

import { loadJourneyStore, saveJourneyStore } from "./store";
import type { JourneyStore } from "./types";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("journey store", () => {
  it("保存后能完整读回旅程和打卡", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fitness-journey-"));
    dirs.push(dir);
    const file = path.join(dir, "journeys.json");
    const store: JourneyStore = {
      version: 1,
      journeys: [{ id: "cut:1", kind: "cut", planName: "plan", startedOn: "2026-01-01", shownMilestones: ["streak:7"] }],
      checkins: [],
    };

    saveJourneyStore(store, file);

    expect(loadJourneyStore(file)).toEqual(store);
  });

  it("记录损坏时明确报错，避免覆盖历史", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fitness-journey-"));
    dirs.push(dir);
    const file = path.join(dir, "journeys.json");
    fs.writeFileSync(file, "{broken", "utf8");

    expect(() => loadJourneyStore(file)).toThrow("旅程记录无法读取");
  });
});
