// The app's two sounds, made by tools/make_sounds.py: a soft patter when food the person dropped lands on the grass,
// and a soft low note when the wheel reaches either end of the ground (the view also nudges, so it shows with sounds
// off). Both play only with "Sounds" on, off by default: the piece is ambient.
import { device } from "@shared/device";

/** How long each sound lasts, in ms (tools/make_sounds.py prints it). */
const LASTS_MS = { patter: 200, edge: 230 } as const;

export interface Sound {
  /** Plays the patter, if "Sounds" is on. */
  patter(): void;
  /** Plays the end-of-the-ground note, if "Sounds" is on. */
  edge(): void;
  /** Stops either, if it is still playing. */
  stop(): void;
}

export function createSound(app: string, enabled: () => boolean, report: (err: unknown) => void): Sound {
  /** When the sound that plays now ends, in ms since 1970. */
  let until = 0;
  const play = (name: keyof typeof LASTS_MS): void => {
    if (!enabled()) return;
    until = Date.now() + LASTS_MS[name];
    void device.AudioPlay({ application_name: app, path: `sounds/${name}.snd` }).catch(report);
  };
  return {
    patter: () => play("patter"),
    edge: () => play("edge"),
    stop() {
      // The BUSY Bar refuses a stop when no sound plays: ask only while one does.
      if (Date.now() >= until - 80) return;
      until = 0;
      void device.AudioStop().catch(() => undefined);
    },
  };
}
