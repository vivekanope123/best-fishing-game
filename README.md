# 🕸 Starfall Angler — Chase the Legend Before It Leaves

[![make.fun competition](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![make.fun rank](https://make.fun/badge/best-fishing-game-20261213-1200/vivekanope123/best-fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![make.fun reward](https://make.fun/badge/best-fishing-game-20261213-1200/vivekanope123/best-fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

**Every cast turns the moon and the legend swims to the next water — set a
moon net where it's going and catch it before it leaves.**

**160 species · 72 achievements · 62 pieces of gear · 20 waters · 20 legend
bosses · 20 rival anglers fishing live · 20 moon phases · 20 festivals ·
20 contract kinds · 18 camp-kitchen recipes.** The map is a **constellation
chart**: 20 water-stars joined in phase order, a violet crown arrow showing
where the legend is swimming, and a 🕸 where your moon net waits.

A deep, original fishing game built for the [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200)
"Make the best fishing game" bounty. Static files, no build step, no network,
no assets: every scene is painted on canvas, every sound synthesised.

## The hook: chase the legend, net where it's going

- **Every cast turns a 20-phase moon — and the legend boss of the phase's
  water migrates to the next water.** The HUD moon wheel, the constellation
  chart's violet crown arrow and a banner all show where it is going.
  Migrating legends pay 1.8× and frame a special album photo.
- **🕸 MOON NETS (new):** sail to the water the legend is swimming *to*,
  press **N** to set a moon net, then cast deep — the net springs, the
  legend hooks almost for certain and starts the fight half-tired. Nets
  are woven in the camp kitchen (6 basket fish), granted for every legend
  landed, and woven automatically on level-up with the Moon-Net Loom.
  The net shows on the HUD, in the water, and on the constellation chart.
- **The constellation chart is the map** — sail your boat between 20
  water-stars (Bramblepond to Lanternfen, the Drowned Observatory, the
  Aurora Stair, Emberfall Caldera, the Clockwork Delta and the Ninth
  Bell), watch migration arrows, the weather-front swirl, your moon net,
  and **20 rival boats** fishing their home waters in real time.
- **Live guild league** — 20 named rivals (Pell the Patient to Bellkeeper
  Berta) land fish beside you while you play: their scores tick up in
  real time, a live feed ticker announces every catch, and the league
  table (L) shows rank, home water and last catch. Pass one for coins
  and honour.

## The game

- **Cast, strike, fight** — hold to charge (shallows / midwater / the deep:
  deeper means rarer, legends only bite deep), ignore lying nibbles, strike
  the plunge, then work the tension needle: hold to reel, release in the
  red, lean ←/→ against telegraphed surges, watch line strain or it parts.
- **20 legend bosses, 8 fight phases each** (First Run → Deep Surge → The
  Naming → Moonrise → The Net Tightens → The Moon Answers → Bell Toll →
  Last Light) with enraging surges — up to The Ninth Bell Itself, 66 kg.
- **160 species** with bite-hours, weather tastes (including **eclipse**),
  favourite baits and personal-best journal records across **20 waters**,
  each with its own painted scene: lantern fen, drowned observatory with
  telescope, calving fjord, paperboat estuary, kelp cathedral, comet reef,
  aurora stair, ember caldera, clockwork delta, the ninth bell…
- **Living world** — drifting **schools** to cast into, 4 seasons, **20
  festivals**, aurora and eclipse skies, night bioluminescence, a weather
  front crawling the chart, and the constellation of all 20 waters
  hanging over every night scene.
- **62 pieces of gear** — 12 rods, 12 lines, 16 baits, 22 extras (Moon-Net
  Loom, Intercept Chart, Moon Sextant, Observatory Key, Starnet…) — plus
  **18 camp-kitchen recipes** turning basket fish into baits, buff meals
  and moon nets.
- **20 guild contract kinds**, three standing, tracked on the HUD;
  **72 achievements**; photo album; combo streaks; level-up blessing
  draft (12 stacking perks); three difficulties; keyboard, mouse and
  touch; progress in `localStorage`; `?shot=fight|map|league|journal`
  poses dense gameplay frames.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Build the dossier the way the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game (`index.html`, `src/main.js` engine, `src/data.js` atlas)
- `main.ts` — copies `game/` + `screenshots/` to the output and writes `dossier.json`
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from the kit unchanged
- `screenshots/` — real renders (moon-net legend fight, constellation chart, live league, journal)
- `shots.json` — the screenshot poses

MIT licensed. An original game: its own names, art, lore and sounds.
