# Ant Colony

A living ant colony in a cut through the ground, on the BUSY Bar's 72x16 display. Tiny ants dig tunnels and
chambers, carry soil up to the heap, bring food home and look after their queen. The colony grows over days and
months, remembers everything, and lives on while the app is closed: open it again and it has grown. Its ground is
four screens wide and two levels deep, and the display shows one screen at a time: a colony starts on one and
spreads along and down. No two colonies are alike.

![Ant Colony: a grown colony, the deep level, the hill above ground, and an ant followed in the spotlight](media/ant-colony.png)

## Controls

| Control | Does |
| --- | --- |
| **Start** | Drops food on the grass. It falls from the sky, an ant finds it, others come and carry it in bite by bite (seeds to a granary, the rest to a pantry). A fed colony grows faster. Off the top level (the deep level, the hill), Start first goes to the top level, so you see the food land. |
| **Start, held** | A time-lapse of the colony's whole life, from its first day to today, at an even pace: every picture moves on the same number of days, and none is skipped. It moves to the screen where the colony was growing most at each moment, the small map in the corner showing where (above ground, it stays on the hill, which grows). Any control stops it. |
| **Wheel** | Scrolls the view: **across** the four screens, or **up and down** (the hill, the top level, the deep level). Following an ant, it goes from ant to ant instead: past the last ant on a screen the view moves to the next screen with ants, along the top level and back along the deep level. Counter-clockwise goes back. At either end the picture nudges a pixel and back, with a soft low note when Sounds is on. |
| **OK** | Switches the wheel between across and up and down ("TURN: UP-DOWN" at the top right, the back display's help line too). A slow press counts too, however long it is held. |
| **Back** | Follows an ant (the first on the screen, in a spotlight, with its story on the back display), or stops following. |
| **Back, held** | Leaves (the bar's own way out). The colony lives on, and the app opens again on the same screen; the food dropped and the screen in view are kept at once. |

A press held a moment too long still counts once: a slow press of Start/Pause on the card or of OK does what a quick
one does (Start/Pause has a hold of its own here, the time-lapse). A new colony is not a control: it is started from
the settings ("New colony", below), so it cannot be pressed by accident.

Opening the app shows the colony as it is today, like checking in on a real one: the time it was closed is run first,
up to a week of the colony's days, behind one card ("Catching up" / "Day 204 of 211") when that takes more than a
moment, with no pictures of the days (a play-test found a show of one screen's days tiresome). Between the card's two
lines a line of little ants marches across, carrying eggs, a leaf and a seed: an animation the bar plays by itself, so
it stays smooth while the app is busy running the days. The controls wait for
it (a held Back still leaves), and then the back display says what went by ("3 days went by: 48 cells dug"). To watch
the days go by, hold Start/Pause for the time-lapse.

A new colony starts with a head start: it has dug for five colony days already, so there are tunnels and ants at work
from the first moment, but its day counter starts at Day 1. The first launch shows seven tips: that the colony grows a
little every day, and right after it "Hold Start" / "to watch it grow" (the time-lapse, the one way to see the days go
by); then one card a control: drop food, scroll across, OK for up and down, Back to follow an ant; and last, "Faster
or slower?" / "Set Pace in Setup". Each control's card pictures its
button on the left, the same pictures as in the project's other apps: the Start/Pause plate (amber for a hold) and the
wheel with its ring lit for a turn, its centre white for OK; the first and last cards teach no
control and have no picture. On every card the control's name is in blue, as in all these apps ("Press **Start**",
"**Turn**: up-down"). Each press moves on one card and does nothing else (a turn of the wheel counts once), the cards
move on by themselves too, and Back puts them away and stays in the app. They count as seen once the last card has
shown or Back ended them; "Show tips: Always" shows them at every launch.

Arriving on another screen, a small map, the locator, shows in the top right corner for a moment: the four screens
across and three rows (above ground, the top level, the deep level), the screen in view in white, the screens the nest
has reached lighter than the rest, and a line of grass under the row above ground. It shows during the time-lapse too,
as the view moves to where the colony grew. A control that cannot do its job just then says why in a word or two in
the same corner, in white letters with a dark shadow and nothing behind them.

The back display ends with every control, in the format all these apps share: `START: FOOD   OK: UP-DOWN`, then
`TURN: ACROSS   HOLD START: REPLAY`, then `BACK: FOLLOW` (following: `TURN: ANTS` and
`BACK: STOP`). While the time-lapse plays every control says `STOP`; while the colony catches up, `HOLD BACK: LEAVE`
(the other controls wait), under "Catching up: day 204 of 211"; the tips and the card have their own lines.

**Visitors.** Now and then something passes by, about six times in a day of watching (two or three an hour at the
Quick and Rapid paces), often enough to be seen and rarely enough to be a find: a beetle walking through on the grass,
a short rain shower, a leaf blowing in, or a butterfly (a moth at night) that may rest on a flower. The ants keep out
of the beetle's way and hurry inside when it rains, and a leaf that lands is food they carry in. The back display says
who is visiting.

## Settings

| Setting | Values |
| --- | --- |
| Look | Sand (light sand, dark ants) or Earth (dark earth, red ants) |
| Sky | Clock (dawn, day, dusk and night follow the time), Day or Night |
| Brightness | Bright, Dim or Night (for a dark room) |
| Pace | Natural (a colony day a day), Quick (a colony day every hour) or Rapid (one every ten minutes) |
| Sounds | Off, or On: a soft patter when food you drop lands, and a low note when the wheel reaches an end (the picture also nudges, so nothing is lost with sounds off) |
| Show tips | Once (the tips show the first time the app opens) or Always (every time it opens) |
| Replay on open | Off, or On: once the colony has spread over all eight soil screens, each launch plays its whole life back, after any tips (any control stops it) |
| Skip ahead | A number of days, 0 to 5, 0 unless you set it: each time you change it, the colony lives that many days at once, the same way as on opening, behind a "Skipping ahead" card when that takes more than a moment, then today (five days take a year-old colony about 4 seconds). The days are run on top of any time away. It skips once for each change: to skip again, set another number. It can be changed on the bar's own Setup screen or on its web page, also while the app is open |
| Tour the nest | 30 sec (the default), 20 sec, 1 min, 5 min or Off: how long the view stays on a screen before it moves on by itself to the next screen the nest has spread to, along the ants' route (the top level left to right, then the deep level back), with the locator showing where. A control starts the wait again; it waits while you follow an ant, during the time-lapse or a catch-up, and while a tip or the card shows. Tour moves are not saved, so they write nothing to the bar's memory |
| New colony | Off, or On to start a new colony: the app asks first on the bar ("New colony?" / "Start: yes  Back: no"); **Start** (pressed or held) starts over from day 1 and the colony you have is not kept, **Back** or any other control keeps it, and unanswered the card closes by itself after 15 seconds. It asks once: to start another colony later, turn it off and on again (the app cannot turn a setting off itself). It moved here from a held OK, which could be pressed by accident |

A colony saved by an earlier version opens unchanged: one from the version with a "Colony number" setting, one
from the one-screen version (it opens on its second screen with room to grow), and one from before chambers had seven
kinds (it turns a spare nursery into a cocoon room, a spare pantry into a granary and a spare bedroom into a rubbish
room).

## The ground

The ground is 288x32 cells: four screens of 72x16 along it, on two levels, and above it the hill. The top level has
the sky and the grass; the deep level below it is darker soil with no sky. Every screen has a soil of its own, so no
two look alike: on the top level tree roots, fine grass roots, a bed of pebbles or dark rotted leaves; deep down a band
of red clay, a seam of chalk, an old spiral shell turned to stone, or a damp seam with water seeping through. Each has
its own grain too, lighter or darker, and which screen has which is shuffled for every colony.

A colony is founded on the second screen of the top level. With more workers it digs along to the screens beside it
and down to the deep level, with a new entrance and hill for every 45 or so workers (eight at most); a big colony also
heads on purpose for screens it has not reached. Its life runs twice as fast as its days are counted (it grows faster
than it used to; how big it gets is unchanged). Grown on its own (30 test colonies), a colony reaches another screen in
about two and a half weeks and the deep level in about three, six of the eight screens in a little over two months,
and all eight in about five months, with some 500 ants at eight months. At the Quick pace, a colony day an hour, five
months is about six days; at Rapid, about a day.

**Chambers for different jobs**, as in a real nest: the queen's chamber, with her eggs; nurseries of grubs; cocoon
rooms, near the warm top, where the cocoons lie in rows; pantries of fresh food (leaves, berries, crumbs); granaries
of seeds, heaped; bedrooms of sleeping ants; and a rubbish room, near the top, where husks and scraps pile up. A young
colony keeps to the first four; it digs a cocoon room at about 14 workers, a rubbish room at 24 and a granary at 32.
Ants carry eggs to the nurseries, cocoons to the cocoon rooms, seeds to the granaries and scraps to the rubbish room,
and the back display says so when you follow one.

**The hill.** Above ground, the soil the ants carry up out of each entrance piles into a hill round it: two or three
rows high for a new colony, up to eight rows after months. Its base shows on the top level below, cell for cell as
above ground (the two screens share the sky's strip), so the hill goes on up from there; the ants on the grass walk
over it and food dropped there keeps off it. Its entrance is a dark hole at the top, a few ants go up
and down its slopes carrying soil out, food dropped on the top screen's grass lies on the hill screen above it too,
and the time-lapse there shows the hill growing.

The ants on the move are a sample of the colony, 3 to 11 on a screen, more where its nest is busier. An ant whose job
lies on another screen goes off over the screen's edge, along a tunnel or down a shaft, and others come in. A screen
not dug yet shows untouched soil, with ants only if food is dropped there. The back display has a map of the whole
ground, one pixel for 2 x 4 cells, with the screen in view lit (above ground, its stretch of the surface).

## How it works

`main.ts` only wires the parts together. Each concern is a small module; the rules of the colony are pure
functions with tests.

```
 main.ts        state, timers and wiring: what each control does and when to draw
   |
   |  the colony (pure, tested)
   +-- colony.ts    its life: eggs, young, workers, food; when to dig; catching up; saving and reading back
   +-- nest.ts      the nest's shape: tunnels and chambers, dug one cell at a time
   +-- plan.ts      what to dig next: a branch, a chamber, a new entrance, or an old one filled in
   +-- ants.ts      the ants on the move on the screen in view and their jobs, keeping inside when the grass is
                    unsafe, going off over the screen's edges and coming in; the ant layer
   +-- walk.ts      where ants can walk on the screen, routes, the places they go and the edges they leave by
   +-- view.ts      which screen of the ground the front display shows (or the hill above it)
   +-- mound.ts     the hill round each entrance as a shape (height, slopes, shading), for both screens that show it
   +-- hill.ts      above ground: the hills the soil carried up makes round the entrances, and the ants on them
   +-- playback.ts  the time-lapse, planned and played a picture at a time, and the catch-up, run behind one card
   +-- visitors.ts  the rare visitors: when the next comes, which, and where it is at any moment
   |
   |  the controls
   +-- input.ts     a control becomes an intent: food, time-lapse (a held Start), turn, switch the wheel's job,
                    leave
   +-- ask.ts       the "New colony?" card, opened by the "New colony" setting: only Start answers it with a new
                    colony
   +-- follow.ts    the wheel's two ways and following: the next ant (each once), screen or level
   +-- hints.ts     the first launch's tips: one card a press, Back puts them away
   +-- buttons.ts   pictures of the bar's buttons for the tip cards (the project's shared patterns), and the
                    control names in blue on the front display
   +-- messages.ts  a line on the back display; in the front's corner, the locator or a few words
   |
   |  the displays
   +-- picture.ts   the screen in view as one picture: its own soil, tunnels, the queen, and what each kind of
                    chamber holds (eggs, grubs, cocoons, food, seeds, sleepers, scraps), heaps
   +-- front.ts     the front display's layers: sky, clouds and rain, nest, ants and visitors, the spotlight,
                    dimmer, day label, the locator, hint cards, the card that asks
   +-- back.ts      the back display: the colony's numbers, the map, the followed ant's story, the time-lapse's
                    chart of its whole life, and which control does what
   +-- map.ts       the back display's map of the whole ground, with the screen in view lit, and the front's
                    locator (four screens by three rows)
   +-- display.ts   keeps the layers and sends them; the back display only when it changes
   +-- screen.ts    one draw request in flight, only changed elements sent, a frame swapped in one request (what
                    goes is moved off the display with the new, then cleared), a refused frame sent again later
   |
   +-- sound.ts     the patter when food lands and the note at the ground's ends, with "Sounds" on
   +-- config.ts, store.ts, timer.ts, random.ts   settings (Skip ahead among them), saving, timers (createTimer),
                    seeded randomness
   |
   |  the bar
   +-- shared/device.ts    the app's five calls to the BUSY Bar: draw, clear, read the settings, play and stop a sound
```

**The nest grows by a few simple rules** (`nest.ts`, `plan.ts`). A tunnel is two cells high. It branches off where
there is soil ahead (sideways, down, or up from a tunnel's ceiling), leaves its parent in a straight line, heads at
an angle that wanders a little, sinks or climbs to the depth it wants and levels out, and keeps two cells of soil
from every other tunnel. It ends in the chamber the colony is short of (a nursery, a cocoon room, a pantry, a
granary, a bedroom or a rubbish room), each whole on one screen and at the depth its kind likes. Growing colonies
break through to the grass again far from their other entrances, dig down to the deep level, and once big, head for
the screens they have not reached. Grown-up colonies now and then fill in a dead end or a spare chamber (the
soil shows freshly packed for a while) and dig elsewhere.

**The colony** (`colony.ts`) goes from five workers to about a hundred in five weeks or so, and on to about five
hundred over the months after, as its nest spreads. Eggs become workers in under a week, and workers live about a
month (its life runs twice as fast as its days are counted). The queen lays more when there are workers to feed her, food and
room. The workers dig in bursts when the colony is short of room, and slowly the rest of the time. Every cell keeps
the day it was dug, so the time-lapse can draw any day again.

**Catching up:** the colony is saved in `localStorage` (about 2 KiB of text for a young colony, 6 KiB at five
months, 14 KiB once it is a year old and spread over the ground), with the screen in view. It is written when the
app is left (when the bar passes the held Back on), when its day turns, and at most every half hour; the food dropped
and the screen in view are kept at once. The open cells are saved as runs along each row of the ground. When
the app opens, the colony runs on for the time it was away, at most a week of its days (the rest of a longer absence
is not run: the colony waits; a play-test chose a week to keep the wait short), then shows today on the screen it was
left on. A long absence runs in slices of about a quarter of a second of the bar's time, behind one card that counts
the days, and the colony is saved by its first run after it, not behind the card.

**Drawing.** Measured on the emulator, an app-drawn picture of the whole display costs about 100 ms to make on the
BUSY Bar, and small changes reach the display 8 to 17 times a second. So:

- The **sky** is an animation the bar plays by itself (`src/animations/sky_*.anim`, 72x3), and so is a shower's
  **rain** (`rain.anim`, `rain_night.anim`), played over the sky under grey clouds (a see-through rectangle). The
  ants marching across the catch-up card are one more (`card_ants.anim`, 72x3, in the rows between its words).
- The **nest** is one XPM picture of the screen in view, made again only when something in it changes or the
  screen changes. The soil's grain and the screen's own features are worked out once a screen. Each screen has its
  own palette (the bar draws an XPM of at most 32 colors): the top level has the grass, the topsoil and the heaps, the
  deep level its darker soil, and a deep screen's theme its one or two colours (clay, chalk, a fossil, water). The
  chambers along the ground share out the young, the food and the sleepers by their size, so far chambers fill
  like near ones.
- The **deep level** has no sky, clouds or rain: its picture fills the display.
- **Above ground**, the sky's animated strip is moved down to the hill's ground line, and the hill's picture paints the
  sky above it (deeper higher up, with stars at night) and the soil below. The ants on the hill are a small picture
  worked out from the time alone.
- The **spotlight** on the ant followed is five to eight see-through black rectangles round a window on it (the bar
  draws no see-through colours inside a picture, so a shaded picture was not an option).
- **A screen changes in one draw request**: what goes away is moved off the display (x -1000) in the same request
  as the new, then cleared, so the old and the new never show together for a moment.
- The **ants** are one more XPM picture over it, made again when one of them takes a step (at most ten times a
  second). They can't be pre-made animations, because their routes change as the nest grows. A **visitor** is a
  few more pixels in the same picture, so it costs no extra drawing. Where a visitor is follows from the time alone,
  and nothing about visitors is saved.
- **When the bar refuses a picture** (firmware 1.5.1 refuses an app's drawing while a BUSY timer runs, and shows
  the timer instead), the app keeps its newest picture and sends it again every 5 seconds until the bar takes it.
- **A short Back** keeps the app open (it follows an ant), but firmware 1.3.1 takes an app's pictures away on any
  short Back, so the next frame is sent whole, in one swap, with no clear first (a clear would flash the bar's empty
  "Loading..." screen and restart the sky).

**Memory.** The app asks for 256 KiB of heap (224 ran out with a colony spread over all eight screens). It talks to
the bar through `shared/device.ts`, a small client for the five calls it makes (draw, clear, read the settings, play
and stop a sound), instead of the device library's client for all of the bar's API, which saves about 45 KiB; the
library is still used for its types. The ground's yes-or-no grids (floor, stone) are kept as bits and the dig days as
one 18 KiB array; at most 90 day records are kept; only the screen in view's palette is kept; the workers are a
count, not one object each, so a bigger colony takes no more memory (it levels off at about 540 workers, as the queen
lays at most nine eggs a day and a worker lives about a month; only 3 to 14 ants are on the move on a screen and 3 on
each hill, and the nest can never outgrow its 288x32 cells); the saved text is built
around its long parts and joined once, without extra copies, and the colony is written without reading the old one back. Measured on
the emulator (firmware 1.5.1 and 1.4.1, Dec 1 and 2), the heap peaks at about 195 KiB on a first launch, at 217 KiB
with a year-old colony catching up a week and skipping five days, and at 221 KiB
with a year-old colony spread over all eight screens (time-lapse, following, scrolling and a held Back to leave),
inside the 256 KiB the app asks for with room to spare.

**Speed.** Running the days (on opening, or Skip ahead) is nearly all the ants planning: a new tunnel, a new entrance
or an old chamber to fill in, a few times a colony day, each a few tenths of a second on a big colony. The planning
looks at the ground a byte of the floor bits at a time and passes over empty bytes whole, finds the chambers that span
a row once rather than asking every chamber about every cell, and works out only the choice it draws; its cell checks
are written out in full, since a function call costs far more than its arithmetic on the bar. Colonies grow exactly as
before (five colonies grown 250 days match the old code's saved form at every 50 days). Measured on firmware 1.5.1 and
1.4.1 (Dec 2, the same on both): a week away takes a year-old colony 7.4 seconds to catch up and show and a 200-day
colony 10.5 seconds (with the old planning and no pictures about 13, and about 15 to 20 as a show of pictures);
skipping five days takes a year-old colony about 4 seconds. A screen
change takes about two thirds of a second on a big colony (the soil's colours are looked up once a screen, not for
each cell, and the ants come just after the picture); saving a big colony when leaving about 1.5 seconds, skipped when
it was saved in the last 10 minutes and no food was dropped since (and never while the time-lapse plays). The
time-lapse makes a picture of a big colony in about 0.3 seconds and sends it in about 0.35, making the next while the
last is sent: it shows one every 0.42 seconds, waits for the bar rather than skip one if the bar is slower, and keeps
the sky under the deep level's picture so moving between levels sends only the nest. A move to another screen takes
about a quarter of a second longer, so the view stays at least five pictures on a screen.

## Tests

```sh
npm test
```

runs `tests/*.test.ts` with Node's own test runner and then `tools/check_rules.ts`, with no installs (Node 24 runs
the TypeScript as it is). The tests cover what each control means, the wheel (OK switching across and up and down; Back
following ants, each once, on to the next screen with ants; staying put at each end), the time-lapse (every picture the same number of days on, none skipped)
and the screens it moves to, the wider
ground (a colony starting on its home
screen's top level and spreading along and down; every screen's picture the display's size, under 32 colors, with
the sky only on the top level; the ants staying on the screen in view, leaving only by its edges and others coming
in; no ants on a screen not dug yet), the map (its size, the screen in view lit, which screens the nest has
reached), a colony saved by the one-screen version opening on its home screen as it was, the screen in view kept
between launches, starting a new colony
(no control asks for one, OK held however long only switches the wheel; on the card Back, the wheel, OK and nobody
answering keep the colony; only Start starts over),
the visitors (about six in a day of watching and never soon after one another, every kind coming but never the
same twice running, each staying in the sky and on the grass and gone at its end, the rain's course, a leaf landing
only where food has room; the ants hurrying inside out of the rain, foragers waiting out of sight until it stops, a
beetle sending home only the ants near it), food landing with the patter and a leaf landing without it, the tips (one
card a press, a turn counted once, Back putting them away, shown again after being cut short, Always; each card's
words fitting beside its button's picture, the picture naming the right button, in the shared colours, above the
plate; the first card on the colony growing, the time-lapse's right after it, and the last on its pace; every control's name in blue,
side by side with the rest of its line; the corner's "TURN:" in blue), the locator (the screen in view white wherever
it is, the screens reached lighter, none shown as reached while days play, in the corner under the dimmer, and words
taking the corner instead), the help
lines
(every control named, each line fitting), food dropped kept at once,
the update from the version with a colony number (the saved colony opens unchanged), the settings file (Skip ahead a number from 0 to 5; Tour the nest on at 30 sec, New colony off), the tour (the next screen the nest has spread to along the ants' route, round and round; none when no other is busy), how the nest grows
(the founding, a new colony's head start of five days with its counter at Day 1, the same seed giving the same nest, the chambers a colony needs, walls kept, a fed colony growing
faster), the chambers for different jobs (every kind dug in a grown colony and the later ones only once it has the
workers, the top-level kinds kept there, each drawn with what it holds, an old save given the new kinds once), the
hill (its base on the top level the same, cell for cell, as above ground, walked over by the ants; growing slowly with the soil carried up, its picture under 32 colours with the sky's strip clear where no hill
stands, its ants on its surface, named on the back display, lit on the map), and the catch-up after the app was closed (the clock set backwards, a long absence capped, a week caught
up in one go matching seven daily visits, a catch-up run in slices coming out the same as in one go, a catch-up cut
short going on next time, saved data read back and corrupt data refused), the catch-up's card (counting the days to
today, fitting the display, alone with the dimmer over it, its marching ants between the two lines), the back display (a chart of the whole life from day 1 to
today with the time-lapse's day always marked, every control named, the card's two answers, the catch-up counting its
days and saying whether it is the time away or Skip ahead, the note after it saying what went by and fitting), and the
screen helper against a stand-in bar (only
changes sent, a frame swapped in one request with what goes moved off the display and cleared only after, big frames
in parts with what goes leading, an element moved off and wanted again drawn back in place, a refused draw or clear
neither reported nor lost, other failures reported once, a frame sent whole after a reset, and a request a reset
overtook sent again without a report).

## Tools

Everything runs outside the bar with Node 24 (the BUSY Bar Emulator ships one) and needs no installs. The
TypeScript tools import the app's own modules.

| Command | Does |
| --- | --- |
| `node tools/check_rules.ts [colonies] [days]` | **The rules test.** It grows colonies (12 for 70 days unless given) and checks after every day that tunnels keep their walls, every floor can be reached from an entrance, saving and reading back changes nothing, the numbers stay in range, and a clock set backwards changes nothing. |
| `node tools/grow.ts <out.json> [days] [seed...]` | Grows colonies day by day and writes their pictures. A seed written `+7` is fed once a day. |
| `python3 tools/render_growth.py <growth.json> <out.png>` | Turns that file into a sheet of pictures, the whole ground (four screens by two levels) for each day shown. `tools/whole.ts` puts the app's pictures of the eight screens together for it. |
| `node tools/try_ants.ts <out.json> [days] [seed]` and `python3 tools/render_ants.py <ants.json> <out.gif>` | Runs the ants of a grown colony for a few minutes and makes a GIF. |
| `node tools/make_saved_colony.ts <out.json> <days> <hours ago> [seed] [minutes short] [old]` | Makes saved data with a grown colony, to write to an emulated bar for tests (`old`: as earlier versions saved it, with a colony number). |
| `python3 tools/make_art.py` | Draws the sky and rain animations pixel by pixel. It needs Pillow and the firmware's encoder (`scripts/seq2anim.py` of busybar-firmware, set `BUSY_FIRMWARE_SCRIPTS`). |
| `python3 tools/make_sounds.py` | Makes the two sounds: `src/sounds/patter.snd`, four small taps of muffled noise over a low knock (about -20 dBFS at its loudest 100 ms), and `src/sounds/edge.snd`, a low note for the wheel at an end (about -21 dBFS), both at the house's soft level. No installs. |
| `python3 tools/make_icon.py [folder]` | Draws the two app icons into `src/appmeta`: an ant seen from above, in its own colours on a clear background (front, 8x8), and in one grey (back, 11x11). |

## Building

```sh
npm install
npm run typecheck
npm run build        # dist/io.github.deepshift-dev.ants.tgz
npm run app:install  # on a BUSY Bar over USB
npm run app:run
```

All art (sky, rain, soil, ants, visitors, icons) is drawn by the code in `src/` and `tools/`, and the two sounds are
computed by `tools/make_sounds.py`; nothing is traced, recorded or imported.

Letter widths are measured from the BUSY Bar's built-in fonts (SIL Open Font License 1.1, based on Ark Pixel Font,
© 2021 TakWolf, © 2024-2026 Flipper FZCO).

## Support

Questions, bugs and ideas are welcome: open an issue in this repository on GitHub
(https://github.com/DeepShift-Dev/busybar-ant-colony/issues).

## Licence

MIT.
