// Grows colonies outside the BUSY Bar, with the app's own code, and writes what they looked like day by day.
//
//   "$HOME/Applications/BUSY Bar Emulator.app/Contents/Resources/node/bin/node" tools/grow.ts <out.json> [days] [seed...]
//
// For each seed: one picture a day (the whole ground, four screens by two levels, as the app draws each screen), the
// day's numbers, and how long the colony took to catch up. Food is dropped once a day for seeds given with a "+" in
// front (+7), to see what feeding does.
// tools/render_growth.py turns the file into pictures.
import { writeFileSync } from "node:fs";
import { type Colony, DAY_MIN, MAX_CATCH_UP_DAYS, catchUp, decode, encode, newColony, young } from "../src/colony.ts";
import { LOOKS } from "../src/picture.ts";
import { wholePicture as picture } from "./whole.ts";

const out = process.argv[2] ?? "growth.json";
const days = Number(process.argv[3] ?? 42);
const seeds = process.argv.slice(4).length > 0 ? process.argv.slice(4) : ["1", "2", "3", "+4"];

const runs = seeds.map((arg) => {
  const fed = arg.startsWith("+");
  const seed = Number(arg.replace("+", ""));
  const start = Date.UTC(2026, 10, 1);
  let colony: Colony = newColony(seed, start);
  const frames: string[] = [picture(colony, LOOKS.sand)];
  const stats: number[][] = [];
  let worst = 0;
  for (let d = 1; d <= days; d += 1) {
    // In hourly visits, as if the app were opened every hour: the same code path as a catch-up.
    for (let h = 0; h < 24; h += 1) {
      const t0 = performance.now();
      catchUp(colony, start + (d - 1) * DAY_MIN * 60000 + (h + 1) * 3600000, 1);
      worst = Math.max(worst, performance.now() - t0);
    }
    if (fed) colony.dropped += 6;
    // Saved and read back every day, as the app does: what is saved must be enough.
    const text = encode(colony);
    const back = decode(text);
    if (back === null) throw new Error(`day ${d}: the saved colony could not be read back`);
    colony = back;
    frames.push(picture(colony, LOOKS.sand));
    stats.push([d, Math.floor(colony.workers), Math.floor(young(colony)), Math.floor(colony.food), colony.cells, colony.nest.rooms.length, colony.nest.entrances.length, text.length]);
  }
  // The same days in the longest catch-ups the app allows, to time them.
  const fresh = newColony(seed, start);
  const t0 = performance.now();
  for (let d = MAX_CATCH_UP_DAYS; d < days + MAX_CATCH_UP_DAYS; d += MAX_CATCH_UP_DAYS) catchUp(fresh, start + Math.min(d, days) * DAY_MIN * 60000, 1);
  const whole = performance.now() - t0;
  const roles = colony.nest.rooms.map((r) => r.role);
  return { seed, fed, frames, stats, roles, whole, worst, earth: picture(colony, LOOKS.earth), lapse: [0, 3, 7, 14, 21, 28].map((d) => picture(colony, LOOKS.sand, { day: d })) };
});
writeFileSync(out, JSON.stringify(runs));
for (const r of runs) {
  const last = r.stats[r.stats.length - 1];
  console.log(`seed ${r.seed}${r.fed ? " (fed daily)" : ""}: day ${last[0]}: ${last[1]} ants, ${last[2]} young, food ${last[3]}, ${last[4]} cells, ${last[5]} chambers (${r.roles.join(", ")}), ${last[6]} entrances; saved ${last[7]} chars; catch-up of ${days} days at once ${r.whole.toFixed(0)} ms`);
  console.log("   ants by week:", [7, 14, 21, 28, 35, 42].filter((d) => d <= days).map((d) => r.stats[d - 1][1]).join(" "), " cells:", [7, 14, 21, 28, 35, 42].filter((d) => d <= days).map((d) => r.stats[d - 1][4]).join(" "));
}
