// Writes saved data for the app with a colony already grown, for tests in the emulator without waiting weeks.
//
//   "$HOME/Applications/BUSY Bar Emulator.app/Contents/Resources/node/bin/node" tools/make_saved_colony.ts <out.json> <days> <hours ago> [seed] [minutes short] [old]
//
// The colony is grown <days> days (less [minutes short], to see its day turn while the app runs), then saved as if
// the app was left <hours ago> hours before now, so opening it catches up that much. The file is what
// /api/storage/write takes for the app's localStorage, hints already seen. With "old" it is saved as versions before
// the "New colony?" card saved it, with a colony number, to check that an update keeps the colony.
import { writeFileSync } from "node:fs";
import { DAY_MIN, MAX_CATCH_UP_DAYS, catchUp, encode, newColony } from "../src/colony.ts";

const STEP_DAYS = MAX_CATCH_UP_DAYS - 20;

const [out, days, hoursAgo, seed, short] = [process.argv[2], Number(process.argv[3] ?? 30), Number(process.argv[4] ?? 0), Number(process.argv[5] ?? 7), Number(process.argv[6] ?? 0)];
const old = process.argv[7] === "old";
const end = Date.now() - hoursAgo * 3600000;
const colony = newColony(seed, end - (days * DAY_MIN - short) * 60000);
// Grown in steps: one catch-up covers at most MAX_CATCH_UP_DAYS (an older colony would lose the rest).
for (let t = end - (days - STEP_DAYS) * DAY_MIN * 60000; t < end; t += STEP_DAYS * DAY_MIN * 60000) catchUp(colony, t, 1);
catchUp(colony, end, 1);
const data: Record<string, string> = old ? { colony: encode(colony), number: "3", hint: "1" } : { colony: encode(colony), hint: "1" };
writeFileSync(out, JSON.stringify({ format_version: 1, data }));
console.log(`day ${Math.floor(colony.age / DAY_MIN) + 1} (${(DAY_MIN - (colony.age % DAY_MIN)).toFixed(0)} min to the next), ${Math.floor(colony.workers)} ants, ${colony.cells} cells, saved ${hoursAgo} h ago`);
