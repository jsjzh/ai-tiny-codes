import { createRunner } from "../src/core/runner";
import { CheckinCli } from "../src/checkin/input/cli";
import { TrackJsonOutput } from "../src/checkin/output/json";
import { TrackTableOutput } from "../src/checkin/output/table";
import { buildTrackReport } from "../src/checkin";
import { TrackReport } from "../src/checkin/types";
import { InputPort, OutputPort } from "../src/core/types";
import { renderHistory, renderMorningCard } from "../src/morning/output";
import { historyFromStore, runLocalMorning } from "../src/morning/service";
import dayjs from "dayjs";

const argv = process.argv.slice(2);
if (argv.includes("--history")) {
  console.log("");
  console.log(renderHistory(historyFromStore()));
  console.log("");
  process.exit(0);
}

if (argv.includes("--brief")) {
  const result = runLocalMorning({
    today: dayjs().format("YYYY-MM-DD"),
    nowIso: new Date().toISOString(),
  });
  console.log("");
  console.log(renderMorningCard(result.card));
  console.log("");
  process.exit(0);
}

const runner = createRunner<string, TrackReport>(buildTrackReport);
const input: InputPort<string> = new CheckinCli();
const output: OutputPort<TrackReport> = process.argv.includes("--json")
  ? new TrackJsonOutput()
  : new TrackTableOutput();

runner.use(input, output);
