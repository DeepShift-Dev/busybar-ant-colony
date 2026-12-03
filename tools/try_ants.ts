// Runs the ants of a grown colony for a few minutes outside the BUSY Bar and writes the frames, to see them move.
//
//   "$HOME/Applications/BUSY Bar Emulator.app/Contents/Resources/node/bin/node" tools/try_ants.ts <out.json> [days] [seed]
import { writeFileSync } from "node:fs";
import { DAY_MIN, catchUp, newColony } from "../src/colony.ts";
import { antLayer, dropCrumb, newCrowd, update } from "../src/ants.ts";
import { LOOKS, picture } from "../src/picture.ts";
import { randomOf } from "../src/random.ts";

const out = process.argv[2] ?? "ants.json";
const days = Number(process.argv[3] ?? 21);
const seed = Number(process.argv[4] ?? 2);
const start = Date.UTC(2026, 10, 1);
const colony = newColony(seed, start);
for (let d = 1; d <= days; d += 1) catchUp(colony, start + d * DAY_MIN * 60000, 1);
const crowd = newCrowd();
const rand = randomOf({ state: 99 });
const frames: { bg: string; ants: string }[] = [];
let now = start + days * DAY_MIN * 60000;
let bg = picture(colony, LOOKS.sand);
let worst = 0;
for (let t = 0; t < 1200; t += 1) {
  if (t === 300) dropCrumb(colony, crowd, rand);
  const t0 = performance.now();
  for (const c of crowd.crumbs) if (c.fall > 0) c.fall -= 1;
  update(colony, crowd, now, rand, false);
  worst = Math.max(worst, performance.now() - t0);
  if (crowd.pictureStale) {
    bg = picture(colony, LOOKS.sand, { crumbs: crowd.crumbs, sleepersShift: crowd.sleepersShift });
    crowd.pictureStale = false;
  }
  if (t % 2 === 0) frames.push({ bg, ants: antLayer(crowd, LOOKS.sand, crowd.ants[0]?.id ?? -1) });
  now += 100;
}
writeFileSync(out, JSON.stringify(frames));
console.log(`${frames.length} frames; ${crowd.ants.length} ants on the move; jobs: ${crowd.ants.map((a) => a.job).join(" ")}; worst update ${worst.toFixed(2)} ms`);
console.log(crowd.ants.map((a) => a.doing).join(" | "));
