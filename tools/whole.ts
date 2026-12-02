// The colony's whole ground as one XPM picture, for the tools: the app's own picture of each screen (picture.ts
// draws only the screen in view), put side by side and one level under the other. The levels have palettes of their
// own (the BUSY Bar takes at most 32 colors in a picture), so the letters are matched up through the colors.
import type { Colony } from "../src/colony.ts";
import { LEVELS, SCREENS, VIEW_H, VIEW_W } from "../src/nest.ts";
import { type Extras, type Look, picture } from "../src/picture.ts";
import { setView, view } from "../src/view.ts";

const LETTERS = ".abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+-=@";

export function wholePicture(colony: Colony, look: Look, extras: Extras = {}): string {
  const was = view();
  const letterOf = new Map<string, string>([["none", "."]]);
  const rows: string[] = Array.from({ length: VIEW_H * LEVELS }, () => "");
  for (let level = 0; level < LEVELS; level += 1) {
    for (let screen = 0; screen < SCREENS; screen += 1) {
      setView({ screen, level });
      const lines = picture(colony, look, extras).split("\n");
      const count = Number(lines[1].split(" ")[2]);
      const own = new Map<string, string>();
      for (const line of lines.slice(2, 2 + count)) {
        const [key, , color] = line.split(" ");
        if (!letterOf.has(color)) letterOf.set(color, LETTERS[letterOf.size]);
        own.set(key, letterOf.get(color) as string);
      }
      lines.slice(2 + count).forEach((row, y) => {
        rows[level * VIEW_H + y] += row.split("").map((k) => own.get(k) ?? ".").join("");
      });
    }
  }
  setView(was);
  const palette = [...letterOf].map(([color, letter]) => `${letter} c ${color}`);
  return ["! XPM2", `${VIEW_W * SCREENS} ${VIEW_H * LEVELS} ${palette.length} 1`, ...palette, ...rows].join("\n");
}
