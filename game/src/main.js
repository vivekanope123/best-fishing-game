// Starfall Angler v4 — engine. Every cast turns the moon and the legend
// swims to the next water: set a MOON NET (N) where it is going and catch
// it before it leaves. 20 phases, 20 waters, 160 species, 20 legend
// bosses, 20 rivals fishing live, and the constellation chart IS the map.
// Loop: charge a cast -> watch the bobber -> strike the bite -> work the
// tension fight (reel, ease, lean against surges) -> sell, basket or release.
import { BAITS, RODS, LINES, EXTRAS, WEATHERS, SEASONS, DIFFICULTIES, WATERS, SPECIES,
  LEGEND_PHASES, CONTRACT_KINDS, ACHIEVEMENTS, LORE, RARITY_W, RARITY_C,
  TIDES, FESTIVALS, RIVALS, RECIPES } from './data.js';

const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const W = 1280, H = 720, qs = new URLSearchParams(location.search);
let seed = (parseInt(qs.get('seed') || '7', 10) >>> 0) || 7;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const rr = (a, b) => a + rnd() * (b - a), pick = a => a[Math.floor(rnd() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// ---------- persistent save ----------
const freshSave = () => ({ coins: 90, xp: 0, level: 1, water: 'pond', bait: 'crumb', rod: 'twig',
  line: 'twine', owned: ['crumb', 'twig', 'twine'], extras: [], difficulty: 'standard',
  journal: {}, basket: [], contracts: [], doneContracts: 0, achievements: [], visited: ['pond'],
  total: 0, lost: 0, streak: 0, bestStreak: 0, day: 1, hour: 7.2, season: 0, weather: 'clear',
  perks: [], sound: true, loreSeen: 0, tide: 0, casts: 0, album: [], honour: 0,
  buffs: {}, crafted: 0, rivalPassed: [], journalPage: 0,
  visitorsCaught: 0, schoolCaught: 0, frontCaught: 0, perfects: 0, released: 0,
  festivalDays: [], migLegends: 0, nets: 2, netWater: null, netsSprung: 0 });
let S = freshSave();
try { const raw = localStorage.getItem('starfall-angler-v1'); if (raw) S = { ...freshSave(), ...JSON.parse(raw) }; } catch (e) { /* private mode */ }
const save = () => { try { localStorage.setItem('starfall-angler-v1', JSON.stringify(S)); } catch (e) {} };
const water = () => WATERS.find(w => w.key === S.water);
const diff = () => DIFFICULTIES.find(d => d.key === S.difficulty);
const rod = () => RODS.find(r => r.key === S.rod), line = () => LINES.find(l => l.key === S.line);
const has = k => S.extras.includes(k);
const perkN = id => S.perks.filter(x => x === id).length;
const PERKS = [
  ['reel', '⚙ Swift Reel', '+10% reel speed, forever'],
  ['soft', '🕊 Soft Hands', '-12% tension build-up'],
  ['luck', '🍀 Luckroot Blood', '+25% rare/epic/legend odds'],
  ['purse', '🪙 Guild Favour', '+12% coins from every fish'],
  ['sage', '📚 River Sage', '+18% XP from every catch'],
  ['eye', '👁 Hawk Eye', '+25% strike window'],
  ['moon', '☾ Moon Reader', '+40% migrating-legend odds'],
  ['lens', '📸 Guild Lens', '+30% album photo pay'],
  ['chart', '🧭 Chart Hand', 'Sailing fares halved'],
  ['league', '⚔ League Heart', '+50% honour from rivals & photos'],
  ['netter', '🕸 Net Weaver', '+1 moon net now, netted legends tire faster'],
  ['chaser', '👑 Legend Chaser', '+50% migrating-legend odds'],
];
const xpNeed = lv => 60 + lv * 55;
// --- Every cast turns the moon: 20 phases, one per cast, one per water.
// Species migrate on their affinity phase; the legend of the phase's water
// MIGRATES to the next water — net it there or lose it to the moon. ---
const PHASES = 20;
const tideNotch = () => ((S.tide % PHASES) + PHASES) % PHASES;
const runningWater = () => WATERS[tideNotch() % WATERS.length];
const isRunning = () => runningWater().key === S.water;
const frontWater = () => WATERS[(Math.floor(S.casts / 3) + 4) % WATERS.length];
const underFront = () => frontWater().key === S.water;
const festival = () => S.day % 7 === 0 ? FESTIVALS[Math.floor(S.day / 7) % FESTIVALS.length] : null;
const affinity = sp => SPECIES.indexOf(sp) % PHASES;
const legendOf = waterKey => SPECIES.find(s => s.water === waterKey && s.boss);
// The migrating legend: home = phase water, destination = next water round.
function migratingLegend() {
  const from = runningWater();
  const to = WATERS[(tideNotch() + 1) % WATERS.length];
  return { sp: legendOf(from.key), from, to };
}
const legendHereNow = () => migratingLegend().to.key === S.water;
function visitorsHere(waterKey = S.water) {
  const i = WATERS.findIndex(w => w.key === waterKey), n = WATERS.length;
  const neighbours = [WATERS[(i + n - 1) % n], WATERS[(i + 1) % n]];
  return SPECIES.filter(sp => neighbours.some(nb => nb.key === sp.water) && !sp.boss &&
    (affinity(sp) === tideNotch() || affinity(sp) === (tideNotch() + 10) % PHASES));
}
const playerScore = () => S.total * 35 + Object.keys(S.journal).length * 120 +
  SPECIES.filter(s => s.boss && S.journal[s.name]).length * 900 + S.honour;
// Rivals fish LIVE: score grows with real elapsed time + your casts, and a
// feed ticker announces their catches as they land them beside you.
const rivalLive = RIVALS.map((r, i) => ({ bonus: 0, last: '—', form: '' }));
const rivalScore = (r, i) => Math.round(r[1] + S.casts * (2 + i * .7) + S.day * 6 +
  G.t * (0.35 + i * 0.06) + rivalLive[i].bonus);
function rivalBoard() {
  const rows = RIVALS.map((r, i) => ({ name: r[0], score: rivalScore(r, i), home: r[2],
    you: false, last: rivalLive[i].last }));
  rows.push({ name: '✦ You', score: playerScore(), home: S.water, you: true, last: '—' });
  return rows.sort((a, b) => b.score - a.score);
}
function rivalTick() {
  const i = Math.floor(rnd() * RIVALS.length), r = RIVALS[i];
  const home = SPECIES.filter(s => s.water === r[2] && !s.boss);
  const sp = home[Math.floor(rnd() * home.length)];
  const kg = (sp.kg[0] + rnd() * (sp.kg[1] - sp.kg[0])).toFixed(1);
  const pts = Math.round(18 + sp.fight * 90 + rnd() * 40);
  rivalLive[i].bonus += pts;
  rivalLive[i].last = `${sp.name} ${kg}kg`;
  G.feed.unshift(`⚔ ${r[0]} landed ${sp.name} (${kg} kg) at ${WATERS.find(w => w.key === r[2]).name} +${pts}`);
  G.feed = G.feed.slice(0, 6);
}
function checkRivals() {
  const board = rivalBoard(), rank = board.findIndex(r => r.you) + 1;
  for (const r of board) if (!r.you && playerScore() > r.score && !S.rivalPassed.includes(r.name)) {
    S.rivalPassed.push(r.name);
    const pay = 150 * (has('crown') ? 2 : 1) * (festival() && festival()[0] === 'Rival’s Duel Day' ? 2 : 1);
    S.coins += pay;
    S.honour += Math.round((100 + (has('guildflag') ? 250 : 0) + (has('herald') ? 500 : 0)) * (1 + perkN('league') * .5));
    toast(`⚔ Passed ${r.name} on the rival board! +${pay}🪙`);
    award('rival1');
  }
  if (rank === 1) award('rivalTop');
  return rank;
}

// ---------- transient game state ----------
const G = { mode: 'idle', panel: null, t: 0, charge: 0, chargeDir: 1, depth: 0, bobber: null,
  waitT: 0, biteT: 0, nibble: 0, fight: null, caught: null, toast: '', toastT: 0, banner: '',
  bannerT: 0, shadows: [], particles: [], ripples: [], clouds: [], buttons: [], holding: false,
  shopTab: 'rods', journalPage: 0, log: [], shake: 0, draft: null, levelQueue: 0,
  sailing: null, school: false, comboFlash: 0, feed: [], rivalT: 2.5, netSnared: false, snarePhase: -1 };
for (let i = 0; i < 9; i++) G.shadows.push({ x: rr(420, 1220), y: rr(470, 660), v: rr(8, 26) * (rnd() < .5 ? -1 : 1), s: rr(.6, 1.6), ph: rr(0, 6) });
for (let i = 0; i < 7; i++) G.clouds.push({ x: rr(0, W), y: rr(24, 150), s: rr(.7, 1.8), v: rr(2, 7) });
function toast(msg) { G.toast = msg; G.toastT = 3.4; G.log.unshift(msg); G.log = G.log.slice(0, 5); }
function banner(msg) { G.banner = msg; G.bannerT = 2.6; }

// ---------- audio (all synthesised, no assets) ----------
let AC = null;
function tone(f, d = .15, type = 'sine', g = .12, slide = 0) {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), gn = AC.createGain(), t = AC.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(gn).connect(AC.destination); o.start(t); o.stop(t + d);
  } catch (e) {}
}
const sfx = { cast: () => tone(620, .35, 'sine', .07, -420), plip: () => tone(340, .12, 'sine', .14, -160),
  bite: () => { tone(880, .1, 'square', .08); tone(1180, .14, 'square', .08); },
  reel: () => tone(rr(1400, 1700), .03, 'square', .025),
  snap: () => tone(180, .4, 'sawtooth', .14, -120),
  coin: () => { tone(990, .09, 'triangle', .12); setTimeout(() => tone(1320, .16, 'triangle', .12), 70); },
  catchJingle: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, .22, 'triangle', .13), i * 95)),
  legend: () => [196, 262, 392, 523, 784].forEach((f, i) => setTimeout(() => tone(f, .5, 'sawtooth', .06), i * 140)) };

// ---------- species rolling ----------
function hourIn(h, [a, b]) { return a <= b ? (h >= a && h <= b) : (h >= a || h <= b); }
function rollSpecies(depth) {
  const home = SPECIES.filter(sp => sp.water === S.water);
  const visitors = visitorsHere().map(sp => ({ ...sp, visitor: true }));
  // The migrating legend is IN this water right now, away from home.
  const mig = legendHereNow() ? [{ ...migratingLegend().sp, visitor: true, migrating: true }] : [];
  const pool = [...home, ...visitors, ...mig];
  const weights = pool.map(sp => {
    let w = RARITY_W[sp.rarity];
    if (affinity(sp) === tideNotch()) w *= 2.6; // its tide: it is feeding now
    if (sp.visitor) w *= 0.55; // affinity already boosts them; visitors season, not swamp
    if (isRunning() && sp.rarity !== 'common') w *= festival() && festival()[0] === 'Tidewheel Turning' ? 3.2 : 1.9;
    if (underFront() && sp.rarity !== 'common') w *= has('compass') ? 2.4 : 1.6;
    if (G.school && sp.rarity === 'common') w *= 0.45; // schools hide the good ones less
    if (G.school && sp.rarity !== 'common') w *= has('starnet') ? 3.4 : 1.7;
    if (sp.bait === S.bait) w *= 2.6;
    if (hourIn(S.hour, sp.hours)) w *= 1.9; else w *= 0.35;
    const weatherOk = sp.weather === 'any' || sp.weather === S.weather ||
      (has('observatorykey') && (sp.weather === 'eclipse' || sp.weather === 'aurora')) ||
      (festival() && festival()[0] === 'Eclipse Fair' && sp.weather === 'eclipse') ||
      (festival() && festival()[0] === 'Aurora Vigil' && sp.weather === 'aurora');
    if (weatherOk) w *= sp.weather === 'any' ? 1 : 2.2; else w *= 0.4;
    if (sp.rarity === 'rare' || sp.rarity === 'epic') { w *= 0.35 + depth * 1.5; if (has('charm')) w *= 1.12; w *= 1 + perkN('luck') * .25; }
    if (S.day % 7 === 0 && sp.rarity !== 'common') w *= 1.5; // festival day
    if (festival() && festival()[0] === 'Starfall Harvest' && sp.boss) w *= 2;
    if (S.weather === 'eclipse' && sp.boss) w *= 2.2; // the moon blinks; legends move
    if (sp.boss) {
      w *= Math.max(0, depth - .55) * 2.4;
      if (has('bell')) w *= 2;
      if (has('moonlens')) w *= 1.5;
      if (sp.migrating) { w *= 3.2 * (has('sextant') ? 1.6 : 1) * (has('interceptchart') ? 1.9 : 1) * (1 + perkN('moon') * .4 + perkN('chaser') * .5) * (G.netSnared ? 14 : 1); }
      if (S.level < water().unlock + 1 && !sp.migrating) w *= .4;
    }
    if (S.season === 3 && sp.weather === 'aurora') w *= 1.6;
    return w;
  });
  let sum = weights.reduce((a, b) => a + b, 0), x = rnd() * sum;
  for (let i = 0; i < pool.length; i++) { x -= weights[i]; if (x <= 0) return pool[i]; }
  return pool[0];
}
function rollCatch(sp) {
  const big = Math.pow(rnd(), 1.6);
  const kg = +(sp.kg[0] + (sp.kg[1] - sp.kg[0]) * big).toFixed(2);
  const trophy = big > .93;
  const combo = 1 + Math.min(S.streak, 10) * .05;
  let festMul = 1; const fest = festival();
  if (fest && fest[0] === 'Koi Parade' && sp.shape === 'round') festMul = 1.5;
  if (fest && fest[0] === 'Storm Blessing' && S.weather === 'storm') festMul = 1.5;
  if (fest && fest[0] === 'Lanternfen Lighting' && sp.water === 'lanternfen') festMul = 1.5;
  const coins = Math.round(sp.coins * (0.55 + big * 1.15) * (trophy ? 1.8 : 1) * diff().reward * combo *
    (1 + perkN('purse') * .12) * (S.buffs.feast > 0 ? 1.25 : 1) * festMul *
    (sp.migrating ? 1.8 : sp.visitor ? 1.35 : 1));
  return { sp, kg, coins, trophy, xp: Math.round(6 + sp.fight * 26 + big * 14) };
}

// ---------- contracts & achievements ----------
function newContract() {
  const k = pick(CONTRACT_KINDS), goal = Math.round(rr(k.goal[0], k.goal[1]));
  return { kind: k.kind, goal, have: 0, pay: k.pay(goal), label: k.label(goal) };
}
function ensureContracts() { while (S.contracts.length < 3) S.contracts.push(newContract()); }
function contractEvent(kind, amount) {
  ensureContracts();
  for (const c of S.contracts) if (c.kind === kind)
    c.have = kind === 'combo' || kind === 'weight' ? Math.max(c.have, amount) : c.have + amount;
  S.contracts = S.contracts.filter(c => {
    if (c.have >= c.goal) { S.coins += c.pay; S.doneContracts++; toast(`Contract complete: +${c.pay} coins`); sfx.coin(); return false; }
    return true;
  });
  ensureContracts();
}
function award(id) {
  if (S.achievements.includes(id)) return;
  S.achievements.push(id);
  const a = ACHIEVEMENTS.find(x => x[0] === id);
  if (a) toast(`Achievement: ${a[1]}`);
}
function checkAchievements(c) {
  if (S.total >= 1) award('first'); if (S.total >= 10) award('ten'); if (S.total >= 50) award('fifty');
  if (S.total >= 100) award('hundred');
  if (S.coins >= 1000) award('rich'); if (S.coins >= 5000) award('rich2');
  const disc = Object.keys(S.journal).length;
  if (disc >= 25) award('collector'); if (disc >= 60) award('atlas60');
  if (disc >= 96) award('atlas96'); if (disc >= 120) award('atlas120'); if (disc >= SPECIES.length) award('atlas');
  if (S.visited.length >= WATERS.length) { award('allwaters'); award('sail16'); }
  if (S.visited.length >= 6) award('sail6');
  if (S.visited.length >= 12) award('sail12');
  if (S.streak >= 5) award('streak'); if (S.streak >= 6) award('combo6');
  if (S.streak >= 10) award('combo10'); if (S.streak >= 15) award('combo15');
  if (S.doneContracts >= 5) award('contracts');
  if (S.doneContracts >= 15) award('contracts15');
  if (S.casts >= 12) award('tide12'); if (S.casts >= 20) award('phase16');
  if (S.casts >= 60) award('tide60'); if (S.casts >= 200) award('phase160');
  if (S.album.length >= 5) award('photo5'); if (S.album.length >= 15) award('photo15');
  if (S.album.length >= 30) award('photo30');
  if (S.crafted >= 1) award('craft'); if (S.crafted >= 10) award('craft10');
  if (S.coins >= 25000) award('rich3');
  if (S.level >= 20) award('level16');
  if (S.perfects >= 10) award('perfect10');
  if (S.released >= 25) award('release25');
  if (S.basket.length >= 20) award('basket20');
  if (S.visitorsCaught >= 10) award('visitor10');
  if (S.schoolCaught >= 10) award('school10');
  if (S.frontCaught >= 10) award('front10');
  if ((S.festivalDays || []).length >= 5) award('festival5');
  if (S.rivalPassed.length >= 8) award('rival8');
  if (S.rivalPassed.length >= 20) award('rival16'); if (S.rivalPassed.length >= 10) award('rival8');
  if (S.migLegends >= 1) award('miglegend'); if (S.migLegends >= 5) award('miglegend5');
  if ((S.netsSprung || 0) >= 1) award('net1'); if ((S.netsSprung || 0) >= 5) award('net5');
  if (S.coins >= 60000) award('rich4'); if (S.streak >= 20) award('combo20');
  if (S.album.length >= 45) award('photo45'); if (S.crafted >= 20) award('craft20');
  if (S.doneContracts >= 25) award('contracts25'); if (S.visitorsCaught >= 25) award('visitor25');
  if (S.frontCaught >= 25) award('front25');
  const legends = SPECIES.filter(s => s.boss && S.journal[s.name]).length;
  if (legends >= 3) award('legend3'); if (legends >= 12) award('legend12');
  if (legends >= 20) award('legend16');
  if (S.water === 'deep') award('deep');
  if (c) {
    if (['rare', 'epic', 'legend'].includes(c.sp.rarity)) award('rare');
    if (c.sp.rarity === 'epic') award('epic');
    if (c.sp.boss) award('legend');
    if (c.kg > 10) award('heavy');
    if (c.kg > 25) award('heavy25'); if (c.kg > 40) award('heavy40');
    if (S.weather === 'storm') award('storm');
    if (S.weather === 'eclipse') award('eclipse');
    if (S.hour < 4) award('night');
    if (c.sp.visitor) award('visitor');
    if (festival()) award('festival');
    if (underFront()) award('front');
    if (G.school) award('school');
  }
}

// ---------- flow ----------
function startCharge() { if (G.mode === 'idle' && !G.panel) { G.mode = 'charging'; G.charge = 0; G.chargeDir = 1; } }
// MOON NETS: set a net in the water the migrating legend is swimming TO.
// When your cast turns the moon and the legend arrives there, the net
// springs: that cast is almost guaranteed to hook it, half-tired.
function setMoonNet() {
  if (G.panel || G.mode !== 'idle') return;
  if (S.netWater === S.water) { toast(`🕸 Moon net already set in ${water().name} — cast to turn the moon`); return; }
  if ((S.nets || 0) <= 0) { toast('No moon nets — craft one (T, Kitchen) or land a legend'); return; }
  S.nets--; S.netWater = S.water;
  const mig = migratingLegend();
  toast(mig.to.key === S.water
    ? `🕸 Net set HERE — ${mig.sp.name} is coming! Cast deep to spring it`
    : `🕸 Moon net set in ${water().name} (${S.nets} left)`);
  tone(520, .25, 'triangle', .12, 260); save();
}
function releaseCast() {
  if (G.mode !== 'charging') return;
  G.depth = clamp(G.charge, .08, 1);
  const bx = 430 + G.depth * 760, by = 452 + G.depth * 60;
  G.bobber = { x: 300, y: 330, tx: bx, ty: by, t: 0 };
  G.mode = 'flying'; sfx.cast();
  // THE MOON TURNS: every cast moves the phase; legends migrate with it.
  if (G.netSnared && G.snarePhase !== ((S.tide + 1) % PHASES)) G.netSnared = false;
  S.tide++; S.casts++;
  // A moon net waiting where the legend arrives SPRINGS on this cast.
  if (S.netWater && S.netWater === migratingLegend().to.key) {
    G.netSnared = true; G.snarePhase = tideNotch(); S.netWater = null; S.netsSprung = (S.netsSprung || 0) + 1;
    contractEvent('net', 1); checkAchievements(null);
    banner(`🕸 MOON NET SPRUNG — ${migratingLegend().sp.name} is snared HERE!`);
    sfx.legend();
  }
  G.school = G.shadows.filter(sh => Math.abs(sh.x - bx) < 110).length >= 3;
  const mig = migratingLegend();
  if (legendHereNow()) banner(`☾ ${mig.sp.name} has MIGRATED here from ${mig.from.name}!`);
  else if (G.school) toast('🎯 Cast into a school! Rarer fish hide among them');
  else if (isRunning()) toast(`🌊 Running tide at ${water().name} — ${TIDES[tideNotch()][0]}`);
  else if (visitorsHere().length && S.casts % 3 === 0)
    toast(`🧭 Migrating in: ${visitorsHere().map(s => s.name).join(', ')}`);
  save();
}
function landBobber() {
  G.mode = 'waiting';
  let wait = rr(1.1, 3.4) * (1.2 - G.depth * .3);
  if ((S.hour >= 19 || S.hour < 5 || S.weather === 'storm') && has('lantern')) wait *= .6;
  if (isRunning()) wait *= .62;
  if (underFront()) wait *= .8;
  if (S.buffs.tea > 0) { wait *= .5; S.buffs.tea--; }
  if (festival() && festival()[0] === 'Lantern Night' && (S.hour >= 19 || S.hour < 5)) wait *= .5;
  G.waitT = wait; G.nibble = rr(.7, 1.6);
  splash(G.bobber.tx, G.bobber.ty, 14); sfx.plip();
}
function splash(x, y, n, col = 'rgba(220,245,255,.9)') {
  for (let i = 0; i < n; i++) G.particles.push({ x, y, vx: rr(-70, 70), vy: rr(-150, -30), life: rr(.35, .8), col, r: rr(1.5, 3.5) });
  G.ripples.push({ x, y, r: 4, a: .7 });
}
function startFight(c) {
  const f = c.sp.fight;
  const netted = !!(c.sp.migrating && G.netSnared);
  G.fight = { c, dist: 84, tension: netted ? .12 : .25, strain: 0,
    stamina: netted ? (has('netweights') || perkN('netter') ? .5 : .62) : 1, surge: 0, surgeIn: rr(2.2, 4), netted,
    lean: 0, leanT: 0, phase: 0, t: 0, perfect: G.biteWindowLeft > .85 };
  G.mode = 'fighting';
  if (c.sp.boss) { banner(`${netted ? '🕸 NETTED LEGEND: ' : c.sp.migrating ? '☾ MIGRATING LEGEND: ' : ''}${c.sp.name} — ${LEGEND_PHASES[0]}`); sfx.legend(); }
  else if (c.sp.rarity === 'epic') banner(`Epic! ${c.sp.name}`);
}
function endFight(won, why) {
  const f = G.fight; G.fight = null; G.bobber = null;
  if (!won) {
    G.mode = 'idle'; S.lost++; S.streak = 0; G.shake = .35;
    toast(why); sfx.snap(); save(); return;
  }
  const c = f.c; c.netted = !!f.netted; G.caught = c; G.mode = 'caught';
  const isNew = !S.journal[c.sp.name];
  const j = S.journal[c.sp.name] || { n: 0, best: 0 };
  j.n++; j.best = Math.max(j.best, c.kg); S.journal[c.sp.name] = j;
  S.total++; S.streak++; S.bestStreak = Math.max(S.bestStreak, S.streak);
  if (f.perfect) { award('perfect'); S.perfects++; }
  if (c.sp.visitor) S.visitorsCaught++;
  if (G.school) S.schoolCaught++;
  if (underFront()) S.frontCaught++;
  if (festival() && !S.festivalDays.includes(S.day)) S.festivalDays.push(S.day);
  if (c.sp.migrating) { S.migLegends++; contractEvent('miglegend', 1); }
  if (f.netted) { G.netSnared = false; S.honour += 400; toast('🕸 Netted legend landed — +400 honour'); }
  if (c.sp.boss) { S.nets = (S.nets || 0) + 1; toast('🕸 Legend landed — the guild weaves you a moon net'); }
  if (c.sp.rarity === 'epic') contractEvent('epic', 1);
  if (c.trophy) contractEvent('trophy', 1);
  contractEvent('count', 1);
  if (c.kg >= 2) contractEvent('weight', 99);
  if (c.kg > 10) contractEvent('heavy', 1);
  if (c.sp.boss) contractEvent('legend', 1);
  if (G.school) contractEvent('school', 1);
  if (underFront()) contractEvent('front', 1);
  if (S.hour < 4) contractEvent('night', 1);
  if (['rare', 'epic', 'legend'].includes(c.sp.rarity)) {
    contractEvent('rare', 1);
    // Photo album: every rare+ catch is framed automatically.
    const framed = { name: c.sp.name, kg: c.kg, rarity: c.sp.rarity, hue: c.sp.hue, shape: c.sp.shape,
      water: water().name, day: S.day, tide: TIDES[tideNotch()][0] };
    S.album.unshift(framed); S.album = S.album.slice(0, 60);
    const photoPay = Math.round((has('camera') ? 56 : 40) * (festival() && festival()[0] === 'Photo Exhibition' ? 2 : 1) *
      (1 + perkN('lens') * .3) * (S.buffs.banquet > 0 ? 1.6 : 1));
    S.coins += photoPay;
    S.honour += Math.round(25 * (1 + perkN('league') * .5) * (S.buffs.banquet > 0 ? 1.6 : 1));
    contractEvent('photo', 1);
    toast(`📸 Album photo framed: ${c.sp.name} (+${photoPay}🪙)`);
  }
  if (isNew) contractEvent('discover', 1);
  if (isRunning()) contractEvent('tide', 1);
  if (c.sp.visitor) contractEvent('visitor', 1);
  contractEvent('combo', S.streak);
  if (S.streak >= 3) { G.comboFlash = 1.6; banner(`🔥 COMBO ×${S.streak} — prices +${Math.min(S.streak, 10) * 5}%`); }
  checkAchievements(c); checkRivals(); sfx.catchJingle(); splash(430, 470, 26);
  save();
}
function gainXp(n) {
  S.xp += Math.round(n * (1 + perkN('sage') * .18));
  while (S.xp >= xpNeed(S.level)) {
    S.xp -= xpNeed(S.level); S.level++; G.levelQueue++;
    if (has('netloom')) { S.nets = (S.nets || 0) + 1; toast('🕸 Moon-Net Loom wove a fresh net'); }
    banner(`Level ${S.level}! New waters may open on the chart (M)`);
    tone(784, .3, 'triangle', .14);
  }
}
function settleCatch(how) {
  const c = G.caught; if (!c) return;
  if (how === 'sell') { S.coins += c.coins; contractEvent('value', c.coins); toast(`Sold ${c.sp.name} for ${c.coins} coins`); sfx.coin(); }
  if (how === 'basket') { S.basket.push({ name: c.sp.name, kg: c.kg, coins: c.coins, rarity: c.sp.rarity }); toast(`${c.sp.name} into the basket (${S.basket.length})`); }
  if (how === 'release') { contractEvent('release', 1); S.released++; toast(`Released ${c.sp.name} — double XP, good karma`); }
  const relMul = festival() && festival()[0] === 'Paperboat Regatta' ? 4 :
    festival() && festival()[0] === 'Moonmilk Fair' ? 3 : 2;
  gainXp(c.xp * (how === 'release' ? relMul : 1) * (S.buffs.soup > 0 ? 1.4 : 1));
  if (S.buffs.feast > 0) S.buffs.feast--;
  if (S.buffs.soup > 0) S.buffs.soup--;
  if (S.buffs.banquet > 0) S.buffs.banquet--;
  advanceClock(rr(.35, .7));
  G.caught = null; G.mode = 'idle'; checkAchievements(null); save();
  if (G.levelQueue > 0) openDraft();
}
function advanceClock(hours) {
  S.hour += hours;
  if (S.hour >= 24) { S.hour -= 24; S.day++; if (S.day % 7 === 1) { S.season = (S.season + 1) % 4; toast(`Season turns: ${SEASONS[S.season]}`); } }
  if (rnd() < .3) { S.weather = pick(WEATHERS); toast(`Weather shifts: ${S.weather}`); }
}

// ---------- update ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
function update(dt) {
  G.t += dt;
  if (G.toastT > 0) G.toastT -= dt;
  if (G.bannerT > 0) G.bannerT -= dt;
  if (G.shake > 0) G.shake -= dt;
  for (const c of G.clouds) { c.x += c.v * dt; if (c.x > W + 160) c.x = -160; }
  if (G.sailing && !qs.get('shot')) { G.sailing.t += dt / 1.5; if (G.sailing.t >= 1) finishSail(); }
  // The league fishes live beside you — faster on Thawline Race day.
  if (!qs.get('shot')) {
    G.rivalT -= dt * (festival() && festival()[0] === 'Thawline Race' ? 2 : 1);
    if (G.rivalT <= 0) { G.rivalT = rr(2.2, 4.5); rivalTick(); }
  }
  if (G.comboFlash > 0) G.comboFlash -= dt;
  const schoolX = 760 + Math.sin(G.t * .07) * 330; // a visible school drifts the water
  G.shadows.forEach((sh, i) => {
    sh.ph += dt * 3;
    if (i < 5) { // school members cluster and wheel together
      const tx = schoolX + Math.sin(G.t * .9 + i * 1.7) * 64, ty = 545 + Math.cos(G.t * .7 + i * 2.3) * 46;
      sh.x += (tx - sh.x) * dt * .8; sh.y += (ty - sh.y) * dt * .8; sh.v = tx > sh.x ? 1 : -1;
    } else {
      sh.x += sh.v * dt;
      if (G.bobber && G.mode === 'waiting') { const d = G.bobber.tx - sh.x; if (Math.abs(d) > 30) sh.x += Math.sign(d) * 14 * dt; }
      if (sh.x < 380) sh.v = Math.abs(sh.v); if (sh.x > 1240) sh.v = -Math.abs(sh.v);
    }
  });
  G.particles = G.particles.filter(p => (p.life -= dt) > 0 && (p.x += p.vx * dt, p.y += p.vy * dt, p.vy += 420 * dt, true));
  G.ripples = G.ripples.filter(r => (r.r += 46 * dt, r.a -= dt * .8) > 0 && r.a > 0);
  if (rnd() < dt * .5 && G.mode === 'idle') G.ripples.push({ x: rr(460, 1200), y: rr(470, 660), r: 3, a: .4 });

  if (G.mode === 'charging') {
    G.charge += G.chargeDir * dt * .85;
    if (G.charge > 1) { G.charge = 1; G.chargeDir = -1; }
    if (G.charge < 0) { G.charge = 0; G.chargeDir = 1; }
  } else if (G.mode === 'flying' && G.bobber) {
    const b = G.bobber; b.t += dt * 1.7;
    b.x = lerp(300, b.tx, b.t); b.y = lerp(330, b.ty, b.t) - Math.sin(Math.min(1, b.t) * Math.PI) * 150;
    if (b.t >= 1) landBobber();
  } else if (G.mode === 'waiting') {
    G.waitT -= dt; G.nibble -= dt;
    if (G.nibble <= 0) { G.nibble = rr(.8, 2); G.ripples.push({ x: G.bobber.tx + rr(-14, 14), y: G.bobber.ty, r: 3, a: .5 }); if (rnd() < .4) tone(500, .06, 'sine', .05, -120); }
    if (G.waitT <= 0) {
      G.mode = 'bite';
      G.biteT = 1.05 * diff().bite * (1 + perkN('eye') * .25) * (S.buffs.focus > 0 ? 1.5 : 1);
      if (S.buffs.focus > 0) S.buffs.focus--;
      G.biteWindow = G.biteT; G.biteWindowLeft = 1;
      splash(G.bobber.tx, G.bobber.ty, 10); sfx.bite();
    }
  } else if (G.mode === 'bite') {
    G.biteT -= dt; G.biteWindowLeft = clamp(G.biteT / G.biteWindow, 0, 1);
    if (G.biteT <= 0) { G.mode = 'idle'; G.bobber = null; S.streak = 0; toast('Too slow — the fish spat the hook.'); save(); }
  } else if (G.mode === 'fighting' && G.fight) {
    const f = G.fight, sp = f.c.sp; f.t += dt;
    if (qs.get('shot')) { /* screenshot pose: hold the dramatic frame */ } else {
    const phases = sp.boss ? LEGEND_PHASES.length : (sp.rarity === 'epic' ? 3 : 1);
    const newPhase = Math.min(phases - 1, Math.floor((1 - f.stamina) * phases));
    if (newPhase > f.phase) {
      f.phase = newPhase; f.surge = 1.1; G.shake = .3;
      banner(sp.boss ? `${sp.name} — ${LEGEND_PHASES[f.phase]}` : `${sp.name} surges!`);
      sfx.legend();
    }
    f.surgeIn -= dt;
    if (f.surgeIn <= 0 && f.surge <= 0) {
      f.surge = rr(.8, 1.5); f.surgeIn = rr(2.4, 4.2) / (0.6 + sp.fight);
      if (sp.fight > .55) { f.lean = rnd() < .5 ? -1 : 1; f.leanT = 1.15; }
    }
    if (f.surge > 0) f.surge -= dt;
    if (f.leanT > 0) { f.leanT -= dt; if (f.leanT <= 0 && f.lean !== 0) { f.tension += .22; f.lean = 0; toast('Wrong lean — tension spikes!'); } }
    const reeling = G.holding;
    const surgePow = f.surge > 0 ? 1 : 0;
    if (reeling) {
      f.dist -= dt * 19 * rod().power * (1 + perkN('reel') * .1) * (1.15 - sp.fight * .55) * (f.stamina < .3 ? 1.25 : 1);
      f.tension += dt * (.30 + sp.fight * .27 + surgePow * .5) * diff().tension / line().strength * (1 - perkN('soft') * .12);
      f.stamina -= dt * .045 * rod().power;
      if (rnd() < dt * 9) sfx.reel();
    } else {
      f.tension -= dt * .5;
      f.dist += dt * (2.2 + sp.fight * 4.5 + surgePow * 7) * (0.4 + f.stamina * .6);
      f.stamina -= dt * .012;
    }
    if (f.dist < 15 && has('net')) f.tension -= dt * .18;
    f.tension = clamp(f.tension, 0, 1.15);
    if (f.tension > .86) f.strain += dt * (f.tension - .86) * 2.4; else f.strain = Math.max(0, f.strain - dt * .25);
    f.dist = clamp(f.dist, 0, 112);
    if (rnd() < dt * 6) splash(430 + f.dist * 6.4, 500 + Math.sin(f.t * 5) * 26, 3);
    if (f.strain >= 1) endFight(false, `The line parted — ${sp.name} is gone. Ease off in the red!`);
    else if (f.dist >= 112) endFight(false, `${sp.name} ran to deep water and shook free.`);
    else if (f.dist <= 0) endFight(true);
    }
  }
}

// ---------- level-up upgrade draft (choose 1 of 3 perks) ----------
function openDraft() {
  const pool = [...PERKS].sort(() => rnd() - .5).slice(0, 3);
  G.draft = pool; G.panel = 'draft';
}
function drawDraft() {
  panel(240, 170, 800, 380, `⬆ Level ${S.level} — choose a guild blessing`);
  ctx.fillStyle = '#bcd9ea'; ctx.font = '16px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillText('Blessings stack. Pick one; the river remembers.', 280, 232);
  (G.draft || []).forEach((pk, i) => {
    const x = 280 + i * 248;
    ctx.fillStyle = 'rgba(18,48,70,.95)'; rr2(x, 260, 224, 200, 14); ctx.fill();
    ctx.strokeStyle = '#ffd154'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 20px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(pk[1], x + 112, 316);
    ctx.fillStyle = '#dceef8'; ctx.font = '15.5px Georgia,serif';
    wrapText(pk[2], x + 24, 356, 180, 21);
    ctx.fillStyle = '#8fe0a8'; ctx.fillText(perkN(pk[0]) ? `owned ×${perkN(pk[0])}` : 'new!', x + 112, 414);
    G.buttons.push({ x, y: 260, w: 224, h: 200, fn: () => {
      S.perks.push(pk[0]); if (pk[0] === 'netter') S.nets = (S.nets || 0) + 1;
      G.levelQueue--; G.draft = null; G.panel = null;
      toast(`Blessing gained: ${pk[1]}`); tone(880, .3, 'triangle', .13); save();
      if (G.levelQueue > 0) openDraft();
    }});
  });
  ctx.textAlign = 'left';
}
// ---------- drawing helpers ----------
function rr2(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(8,24,38,.92)'; rr2(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(150,210,240,.45)'; ctx.lineWidth = 2; ctx.stroke();
  if (title) { ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 26px Georgia,serif'; ctx.textAlign = 'left'; ctx.fillText(title, x + 24, y + 38); }
}
function button(x, y, w, h, label, fn, opts = {}) {
  G.buttons.push({ x, y, w, h, fn });
  ctx.fillStyle = opts.hot ? '#c98a2d' : (opts.off ? 'rgba(70,90,105,.75)' : 'rgba(24,62,88,.95)');
  rr2(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = opts.hot ? '#ffe9a8' : 'rgba(150,210,240,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = opts.off ? '#9db4c2' : '#eaf6ff';
  ctx.font = `${opts.bold ? 'bold ' : ''}${opts.size || 16}px Georgia,serif`; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + (opts.size || 16) * .36);
}
function bar(x, y, w, h, frac, col, label) {
  ctx.fillStyle = 'rgba(0,0,0,.45)'; rr2(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = col; if (frac > 0) { rr2(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2); ctx.fill(); }
  if (label) { ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'left'; ctx.strokeStyle = 'rgba(4,18,28,.85)'; ctx.lineWidth = 3; ctx.strokeText(label, x + 8, y + h - 4); ctx.fillStyle = '#fff'; ctx.fillText(label, x + 8, y + h - 4); }
}
function fishShape(x, y, s, hue, shape, flip = 1, alpha = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip * s, s); ctx.globalAlpha = alpha;
  const body = { slim: [46, 13], perch: [40, 20], round: [38, 26], long: [58, 14] }[shape] || [42, 16];
  ctx.fillStyle = hue; ctx.beginPath(); ctx.ellipse(0, 0, body[0], body[1], 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(10,30,45,.4)'; ctx.lineWidth = 2 / s; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-body[0] + 4, 0); ctx.lineTo(-body[0] - 22, -body[1] * .95);
  ctx.lineTo(-body[0] - 22, body[1] * .95); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(6, -body[1] * .35, body[0] * .55, body[1] * .4, -.2, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(i * body[0] * .38, 0, 4, body[1] * .8, .25, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#10222e'; ctx.beginPath(); ctx.arc(body[0] * .62, -body[1] * .25, 3.4, 0, 7); ctx.fill();
  ctx.restore();
}

// ---------- scene ----------
function drawScene() {
  const p = water(), night = S.hour < 5.5 || S.hour > 19.5, dusk = (S.hour >= 17.5 && S.hour <= 19.5) || (S.hour >= 5.5 && S.hour < 7.5);
  const sky = ctx.createLinearGradient(0, 0, 0, 460);
  sky.addColorStop(0, night ? '#0a1430' : dusk ? '#e88a5a' : p.sky[0]);
  sky.addColorStop(1, night ? '#24355e' : dusk ? '#f7c98b' : p.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 462);
  // sun / moon travels with the clock
  const sunT = clamp((S.hour - 5) / 15, 0, 1), sx = 140 + sunT * 1000, sy = 330 - Math.sin(sunT * Math.PI) * 250;
  ctx.fillStyle = p.glow; ctx.globalAlpha = .28; ctx.beginPath(); ctx.arc(night ? 1090 : sx, night ? 92 : sy, 58, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(night ? 1090 : sx, night ? 92 : sy, night ? 30 : 36, 0, 7); ctx.fill();
  if (night || p.motif === 'stars') for (let i = 0; i < 130; i++) {
    const x = (i * 173) % W, y = (i * 97) % 300;
    ctx.fillStyle = `rgba(255,255,255,${.35 + .6 * Math.abs(Math.sin(G.t * 1.4 + i))})`;
    ctx.fillRect(x, y, 2, 2);
  }
  if (S.weather === 'aurora') for (let b = 0; b < 3; b++) {
    ctx.strokeStyle = ['rgba(90,255,180,.35)', 'rgba(120,180,255,.3)', 'rgba(200,130,255,.25)'][b];
    ctx.lineWidth = 26 - b * 6; ctx.beginPath();
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 70 + b * 34 + Math.sin(x / 190 + G.t * .5 + b) * 34);
    ctx.stroke();
  }
  for (const c of G.clouds) {
    ctx.fillStyle = S.weather === 'storm' ? 'rgba(70,80,95,.85)' : night ? 'rgba(90,110,160,.4)' : 'rgba(255,255,255,.75)';
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-36, 8, 24], [8, -14, 26]]) {
      ctx.beginPath(); ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, 7); ctx.fill();
    }
  }
  // layered hills + motif silhouettes
  const ridge = (base, amp, col, ph) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, 462);
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, base - Math.abs(Math.sin(x / 210 + ph)) * amp - Math.sin(x / 67 + ph) * 9);
    ctx.lineTo(W, 462); ctx.closePath(); ctx.fill();
  };
  ridge(430, 130, p.hill, 1.2); ridge(452, 74, p.hill2, 4.1);
  ctx.fillStyle = p.hill2;
  for (let i = 0; i < 26; i++) { const x = 380 + i * 36, y = 448 - Math.abs(Math.sin(x / 210 + 4.1)) * 60; ctx.fillRect(x, y - 26, 4, 28); ctx.beginPath(); ctx.arc(x + 2, y - 34, 13 + (i % 4) * 3, 0, 7); ctx.fill(); }
  if (p.motif === 'pier') { ctx.fillStyle = '#6a5138'; ctx.fillRect(760, 420, 520, 12); for (let i = 0; i < 7; i++) ctx.fillRect(790 + i * 72, 420, 10, 66); }
  if (p.motif === 'orchard') for (let i = 0; i < 6; i++) { const x = 560 + i * 118; ctx.strokeStyle = '#3d2c1c'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, 520); ctx.lineTo(x + 8, 440); ctx.stroke(); ctx.fillStyle = 'rgba(63,130,74,.9)'; ctx.beginPath(); ctx.arc(x + 8, 424, 38, 0, 7); ctx.fill(); ctx.fillStyle = '#e05a4b'; for (let j = 0; j < 7; j++) { ctx.beginPath(); ctx.arc(x - 22 + (j * 37) % 56, 404 + (j * 23) % 42, 4.5, 0, 7); ctx.fill(); } }
  if (p.motif === 'peak') { ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const x of [620, 900, 1130]) { ctx.beginPath(); ctx.moveTo(x - 46, 392); ctx.lineTo(x, 300); ctx.lineTo(x + 46, 392); ctx.closePath(); ctx.fill(); } }
  if (p.motif === 'lantern') for (let i = 0; i < 22; i++) {
    const x = 420 + (i * 173) % 820, y = 470 + (i * 61) % 210 + Math.sin(G.t * 1.3 + i) * 4;
    ctx.fillStyle = 'rgba(255,190,90,.28)'; ctx.beginPath(); ctx.arc(x, y, 20, 0, 7); ctx.fill();
    ctx.fillStyle = i % 3 ? '#ffb84d' : '#ff8a6a'; rr2(x - 9, y - 12, 18, 24, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,20,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  if (p.motif === 'observatory') {
    ctx.fillStyle = '#1c294a'; ctx.fillRect(880, 300, 90, 162);
    ctx.beginPath(); ctx.arc(925, 300, 58, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 7; ctx.beginPath();
    ctx.moveTo(925, 292); ctx.lineTo(1032, 208); ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; for (let i = 0; i < 6; i++) ctx.fillRect(898 + (i % 3) * 26, 340 + Math.floor(i / 3) * 44, 11, 15);
  }
  if (p.motif === 'fjord') for (const [x, h] of [[560, 190], [760, 250], [990, 210], [1180, 270]]) {
    ctx.fillStyle = 'rgba(220,240,250,.92)'; ctx.beginPath();
    ctx.moveTo(x - 70, 462); ctx.lineTo(x - 18, 462 - h); ctx.lineTo(x + 34, 462 - h + 40);
    ctx.lineTo(x + 76, 462); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(140,190,220,.5)'; ctx.beginPath();
    ctx.moveTo(x - 18, 462 - h); ctx.lineTo(x + 34, 462 - h + 40); ctx.lineTo(x + 10, 462); ctx.closePath(); ctx.fill();
  }
  if (p.motif === 'paper') for (let i = 0; i < 14; i++) {
    const x = 430 + ((i * 211 + G.t * 16) % 800), y = 486 + (i * 53) % 190;
    ctx.fillStyle = '#fff8e8'; ctx.beginPath();
    ctx.moveTo(x - 20, y); ctx.lineTo(x + 22, y); ctx.lineTo(x + 4, y - 16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 2, y - 2); ctx.lineTo(x + 2, y - 26); ctx.lineTo(x + 16, y - 3); ctx.closePath(); ctx.fill();
  }
  if (p.motif === 'borealis') {
    for (let b = 0; b < 4; b++) { ctx.strokeStyle = ['rgba(90,255,180,.5)','rgba(120,180,255,.45)','rgba(200,130,255,.4)','rgba(90,255,220,.35)'][b];
      ctx.lineWidth = 30 - b * 6; ctx.beginPath();
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 60 + b * 38 + Math.sin(x / 170 + G.t * .5 + b) * 36); ctx.stroke(); }
    ctx.fillStyle = 'rgba(220,245,250,.9)';
    for (let i = 0; i < 7; i++) { const x = 520 + i * 96, y = 462 - i * 34; ctx.fillRect(x, y, 84, 12); }
  }
  if (p.motif === 'caldera') {
    ctx.fillStyle = '#3f1c16'; ctx.beginPath(); ctx.moveTo(640, 462); ctx.lineTo(880, 190); ctx.lineTo(1120, 462); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb84d'; ctx.beginPath(); ctx.ellipse(880, 196, 74, 17, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,60,.9)'; ctx.lineWidth = 9; ctx.beginPath();
    ctx.moveTo(880, 210); ctx.quadraticCurveTo(840, 340, 900, 462); ctx.stroke();
    for (let i = 0; i < 26; i++) { const x = (i * 197 + G.t * 30) % W, y = (i * 83 + G.t * 46) % 430;
      ctx.fillStyle = 'rgba(255,180,90,.8)'; ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); }
  }
  if (p.motif === 'clock') {
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 13; ctx.beginPath(); ctx.arc(920, 270, 118, 0, 7); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + G.t * .12;
      ctx.beginPath(); ctx.moveTo(920 + Math.cos(a) * 104, 270 + Math.sin(a) * 104);
      ctx.lineTo(920 + Math.cos(a) * 132, 270 + Math.sin(a) * 132); ctx.stroke(); }
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(920, 270);
    ctx.lineTo(920 + Math.cos(G.t * .5) * 86, 270 + Math.sin(G.t * .5) * 86); ctx.stroke();
    ctx.fillStyle = '#8a7a4f'; ctx.fillRect(880, 388, 80, 74);
  }
  if (p.motif === 'bell') {
    ctx.fillStyle = '#8a6a2c'; ctx.beginPath();
    ctx.moveTo(830, 430); ctx.quadraticCurveTo(830, 260, 920, 226); ctx.quadraticCurveTo(1010, 260, 1010, 430);
    ctx.lineTo(1032, 462); ctx.lineTo(808, 462); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,168,.75)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(920, 208, 20, 0, 7); ctx.fill();
    for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(255,233,168,${.5 - i * .13})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(920, 360, 130 + i * 46 + Math.sin(G.t * 2) * 7, 0, 7); ctx.stroke(); }
  }
  // The constellation chart hangs over every water: 20 stars, one per water,
  // the gold star is where the moon is fishing now.
  if (night || p.motif === 'stars' || p.motif === 'observatory' || S.weather === 'eclipse') {
    const pts = WATERS.map(w => [90 + w.x * 1100, 36 + w.y * 210]);
    ctx.strokeStyle = 'rgba(190,215,255,.4)'; ctx.lineWidth = 1.4; ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    pts.forEach(([x, y], i) => {
      const now = i === tideNotch();
      ctx.fillStyle = now ? '#ffd154' : 'rgba(230,242,255,.9)';
      ctx.beginPath(); ctx.arc(x, y, now ? 6 : 3, 0, 7); ctx.fill();
      if (now) { ctx.strokeStyle = 'rgba(255,209,84,.7)'; ctx.beginPath(); ctx.arc(x, y, 12 + Math.sin(G.t * 4) * 2.5, 0, 7); ctx.stroke(); }
    });
  }
  if (S.weather === 'eclipse') {
    ctx.fillStyle = 'rgba(8,8,24,.26)'; ctx.fillRect(0, 0, W, 462);
    ctx.fillStyle = '#0a0a1c'; ctx.beginPath(); ctx.arc(1090, 92, 34, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,168,.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(1090, 92, 37, 0, 7); ctx.stroke();
  }
  // water body
  const sea = ctx.createLinearGradient(0, 452, 0, H);
  sea.addColorStop(0, p.sea[0]); sea.addColorStop(1, p.deep);
  ctx.fillStyle = sea; ctx.fillRect(0, 452, W, H - 452);
  ctx.fillStyle = 'rgba(255,255,255,.16)';
  for (let i = 0; i < 44; i++) { const y = 466 + (i * 53) % 238, x = ((i * 211 + G.t * (14 + i % 5 * 6)) % (W + 90)) - 45; ctx.fillRect(x, y, 26 + (i % 4) * 13, 2.4); }
  if (!night) { ctx.fillStyle = 'rgba(255,242,184,.2)'; ctx.beginPath(); ctx.ellipse(sx, 540, 66, 92, 0, 0, 7); ctx.fill(); }
  // depth zones (cast targets)
  ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'center';
  for (const [fx, label] of [[.38, 'SHALLOWS'], [.62, 'MIDWATER'], [.88, 'THE DEEP']]) {
    ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.setLineDash([6, 7]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(430 + fx * 760, 500 + fx * 60, 118, 30, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(234,246,255,.55)'; ctx.fillText(label, 430 + fx * 760, 492 + fx * 60);
  }
  // cruising shadows + the drifting school (cast into it for rarer fish)
  for (const sh of G.shadows) fishShape(sh.x, sh.y + Math.sin(sh.ph) * 5, sh.s, 'rgba(6,30,46,.55)', 'slim', sh.v > 0 ? 1 : -1, .8);
  const schoolX2 = 760 + Math.sin(G.t * .07) * 330;
  ctx.strokeStyle = 'rgba(255,233,168,.5)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(schoolX2, 545, 118, 58, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,233,168,.85)'; ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'center';
  ctx.fillText('🐟 SCHOOL — cast here', schoolX2, 476);
  // night bioluminescence: plankton sparks, strongest in glow waters
  if (night || p.motif === 'cavern' || p.motif === 'stars') {
    const glowN = (p.motif === 'cavern' || p.motif === 'stars' || p.motif === 'kelp') ? 130 : 60;
    for (let i = 0; i < glowN; i++) {
      const x = (i * 173 + Math.sin(G.t * .8 + i) * 26 + W) % W, y = 470 + (i * 61) % 225;
      const a = .25 + .65 * Math.abs(Math.sin(G.t * 1.7 + i * 2.1));
      ctx.fillStyle = i % 3 ? `rgba(120,240,220,${a})` : `rgba(190,160,255,${a})`;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3), 0, 7); ctx.fill();
    }
  }
  // a set moon net waits in this water, silver arcs under the surface
  if (S.netWater === S.water || G.netSnared) {
    ctx.strokeStyle = G.netSnared ? 'rgba(255,209,84,.95)' : 'rgba(220,240,255,.75)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) { ctx.beginPath();
      ctx.ellipse(880, 572, 150 - i * 26, 62 - i * 11, 0, 0, 7); ctx.stroke(); }
    for (let i = 0; i < 9; i++) { const a = i * Math.PI / 4.5;
      ctx.beginPath(); ctx.moveTo(880, 572);
      ctx.lineTo(880 + Math.cos(a) * 150, 572 + Math.sin(a) * 62); ctx.stroke(); }
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 16px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(G.netSnared ? '🕸 MOON NET SPRUNG!' : '🕸 MOON NET SET', 1052, 492);
  }
  // dock + angler
  ctx.fillStyle = '#7a5a38'; ctx.fillRect(0, 500, 360, 16);
  ctx.fillStyle = '#5f452a'; for (let i = 0; i < 6; i++) ctx.fillRect(18 + i * 62, 500, 12, 92);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 9; i++) ctx.fillRect(i * 42, 500, 3, 16);
  const lean = G.mode === 'fighting' && G.fight ? -G.fight.tension * 16 : G.mode === 'charging' ? -G.charge * 20 : 0;
  const ax = 268, ay = 500;
  ctx.strokeStyle = '#20303e'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay - 62); ctx.lineTo(ax - 16, ay - 2); ctx.moveTo(ax, ay - 62); ctx.lineTo(ax + 20, ay - 2); ctx.stroke();
  ctx.strokeStyle = '#c9552e'; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(ax, ay - 58); ctx.lineTo(ax + lean * .5, ay - 118); ctx.stroke();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(ax + lean * .62, ay - 136, 15, 0, 7); ctx.fill();
  ctx.fillStyle = '#2e6b4f'; ctx.beginPath(); ctx.ellipse(ax + lean * .62, ay - 146, 25, 8, lean * .01, 0, 7); ctx.fill();
  ctx.fillRect(ax + lean * .62 - 13, ay - 162, 26, 17);
  // rod: bend grows with charge / tension
  const bend = G.mode === 'charging' ? G.charge * 90 : G.mode === 'fighting' && G.fight ? G.fight.tension * 110 : 18;
  const handX = ax + 26 + lean * .5, handY = ay - 104;
  const tipX = handX + 168 - bend * .55, tipY = handY - 128 + bend;
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 5; ctx.beginPath();
  ctx.moveTo(handX - 22, handY + 16);
  ctx.quadraticCurveTo(handX + 92, handY - 96 + bend * .4, tipX, tipY); ctx.stroke();
  ctx.strokeStyle = '#c9552e'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(ax + lean * .5, ay - 108); ctx.lineTo(handX, handY); ctx.stroke();
  // creel + lantern on dock
  ctx.fillStyle = '#9a6a38'; rr2(120, 462, 54, 40, 7); ctx.fill();
  ctx.strokeStyle = '#6a4520'; ctx.lineWidth = 3; ctx.strokeRect(120, 462, 54, 40);
  if (S.basket.length) fishShape(147, 458, .42, '#bcd6e8', 'slim', 1);
  ctx.fillStyle = '#ffd98a'; ctx.globalAlpha = .85; ctx.beginPath(); ctx.arc(66, 478, 11, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = '#333'; ctx.lineWidth = 3; ctx.strokeRect(56, 464, 20, 28);
  return { tipX, tipY };
}
function drawLineAndFish(tip) {
  const f = G.fight;
  let fx = null, fy = null;
  if (G.bobber && (G.mode === 'flying' || G.mode === 'waiting' || G.mode === 'bite')) {
    fx = G.bobber.x; fy = G.mode === 'flying' ? G.bobber.y : G.bobber.ty + Math.sin(G.t * 3.2) * 3 - (G.mode === 'bite' ? 9 : 0);
  } else if (f) { fx = 430 + f.dist * 6.4; fy = 500 + Math.sin(f.t * 5) * 30 - (f.surge > 0 ? 34 : 0); }
  if (fx !== null) {
    ctx.strokeStyle = f && f.tension > .82 ? 'rgba(255,110,90,.95)' : 'rgba(240,250,255,.85)';
    ctx.lineWidth = f ? 2.2 : 1.6; ctx.beginPath(); ctx.moveTo(tip.tipX, tip.tipY);
    const sag = f ? (1 - f.tension) * 60 : 46;
    ctx.quadraticCurveTo((tip.tipX + fx) / 2, Math.max(tip.tipY, fy) + sag, fx, fy); ctx.stroke();
  }
  if (G.bobber && G.mode !== 'fighting') {
    ctx.fillStyle = '#e0452e'; ctx.beginPath(); ctx.arc(fx, fy, 8, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(fx, fy, 8, 0, Math.PI); ctx.fill();
    if (G.mode === 'bite') { ctx.fillStyle = '#ffd154'; ctx.font = 'bold 44px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText('!', fx, fy - 34 - Math.sin(G.t * 18) * 5); }
  }
  if (f) {
    const sp = f.c.sp, scale = sp.boss ? 2.5 : sp.rarity === 'epic' ? 1.9 : 1.25 + f.c.kg * .07;
    fishShape(fx, fy, scale, sp.hue, sp.shape, Math.sin(f.t * 2.2) > 0 ? -1 : 1);
    if (sp.boss) { ctx.strokeStyle = 'rgba(255,209,84,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(fx, fy, 120, 52, Math.sin(f.t * 3) * .08, 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 17px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(`${sp.name} · ${f.c.kg} kg`, fx, fy - 58 * scale * .62);
  }
  for (const r of G.ripples) { ctx.strokeStyle = `rgba(220,245,255,${r.a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * .32, 0, 0, 7); ctx.stroke(); }
  for (const p of G.particles) { ctx.globalAlpha = clamp(p.life * 1.6, 0, 1); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (S.weather === 'rain' || S.weather === 'storm') {
    ctx.strokeStyle = 'rgba(190,225,255,.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 90; i++) { const x = (i * 149 + G.t * 620) % W, y = (i * 83 + G.t * 880) % H; ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 20); }
    ctx.stroke();
  }
  if (S.weather === 'mist') { ctx.fillStyle = 'rgba(235,245,248,.13)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse((i * 331 + G.t * 22) % (W + 300) - 150, 420 + i * 46, 300, 34, 0, 0, 7); ctx.fill(); } }
}

function drawTideWheel(cx, cy, r, labelled) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,20,32,.85)'; ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(150,210,240,.55)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < PHASES; i++) {
    const a0 = -Math.PI / 2 + i * Math.PI * 2 / PHASES, a1 = a0 + Math.PI * 2 / PHASES - .03;
    const isNow = i === tideNotch(), isHere = WATERS[i].key === S.water;
    const isMigDest = WATERS[i].key === migratingLegend().to.key;
    ctx.fillStyle = isNow ? '#ffd154' : isHere ? '#57c8e8' : isMigDest ? '#c99aff' : 'rgba(70,110,140,.55)';
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a1); ctx.closePath(); ctx.fill();
    if (labelled) {
      const am = (a0 + a1) / 2;
      ctx.fillStyle = isNow ? '#3d2c14' : '#eaf6ff'; ctx.font = `bold ${Math.max(8, r * .13)}px Georgia,serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), cx + Math.cos(am) * r * .76, cy + Math.sin(am) * r * .76 + 3);
    }
  }
  const ma = -Math.PI / 2 + (tideNotch() + .5) * Math.PI * 2 / PHASES;
  ctx.fillStyle = '#fff8dc'; ctx.beginPath();
  ctx.arc(cx + Math.cos(ma) * (r + 2), cy + Math.sin(ma) * (r + 2), r * .16, 0, 7); ctx.fill();
  ctx.fillStyle = '#0d2a3f'; ctx.beginPath(); ctx.arc(cx, cy, r * .34, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.font = `bold ${Math.max(10, r * .24)}px Georgia,serif`; ctx.textAlign = 'center';
  ctx.fillText('☾', cx, cy + r * .09);
  ctx.restore();
}
// ---------- HUD & panels ----------
function drawHud() {
  ctx.fillStyle = 'rgba(6,20,32,.82)'; rr2(14, 12, 1252, 58, 13); ctx.fill();
  ctx.strokeStyle = 'rgba(150,210,240,.4)'; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 24px Georgia,serif';
  ctx.fillText('✦ Starfall Angler', 30, 50);
  ctx.font = 'bold 17px Georgia,serif'; ctx.fillStyle = '#eaf6ff';
  const hh = Math.floor(S.hour), mm = Math.floor((S.hour - hh) * 60);
  ctx.fillText(`${water().name}  ·  Day ${S.day}${festival() ? ' 🎉 ' + festival()[0] : ''} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}  ·  ${SEASONS[S.season]}  ·  ${S.weather}${underFront() ? '  ·  🌀 FRONT HERE' : ''}`, 300, 38);
  ctx.font = '15px Georgia,serif'; ctx.fillStyle = '#bcd9ea';
  ctx.fillText(`Lv ${S.level}   🪙 ${S.coins}   🎣 ${S.total} landed   🧺 ${S.basket.length}   🔥 combo ×${S.streak}   📸 ${S.album.length}   ⚔ rival #${rivalBoard().findIndex(r => r.you) + 1}   ${diff().label}`, 300, 60);
  bar(985, 24, 180, 15, S.xp / xpNeed(S.level), '#57c86e', `XP ${S.xp} / ${xpNeed(S.level)}`);
  button(1180, 20, 74, 42, S.sound ? '🔊' : '🔇', () => { S.sound = !S.sound; save(); }, { size: 19 });
  // bottom action bar
  const by = 656;
  ctx.fillStyle = 'rgba(6,20,32,.82)'; rr2(14, by, 1252, 52, 13); ctx.fill(); ctx.stroke();
  const baitLabel = BAITS.find(b => b.key === S.bait).label;
  button(24, by + 8, 172, 36, `🪱 ${baitLabel} (B)`, cycleBait, { size: 13.5 });
  button(202, by + 8, 112, 36, '✦ Chart (M)', () => G.panel = G.panel === 'map' ? null : 'map', { size: 14 });
  button(320, by + 8, 112, 36, '🎒 Tackle (T)', () => G.panel = G.panel === 'shop' ? null : 'shop', { size: 14 });
  button(438, by + 8, 122, 36, '📖 Journal (J)', () => G.panel = G.panel === 'journal' ? null : 'journal', { size: 14 });
  button(566, by + 8, 112, 36, '📸 Album (P)', () => G.panel = G.panel === 'album' ? null : 'album', { size: 14 });
  button(684, by + 8, 122, 36, '⚔ League (L)', () => G.panel = G.panel === 'league' ? null : 'league', { size: 14 });
  button(812, by + 8, 158, 36, `🕸 Moon Net ×${S.nets || 0} (N)`, setMoonNet,
    { size: 14, hot: S.netWater === S.water || G.netSnared });
  button(976, by + 8, 80, 36, '❔ Help', () => G.panel = G.panel === 'help' ? null : 'help', { size: 14 });
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14.5px Georgia,serif'; ctx.textAlign = 'left';
  const hint = G.mode === 'idle' ? 'Hold SPACE to cast' :
    G.mode === 'charging' ? 'Release — deep = rare' :
    G.mode === 'waiting' ? 'Strike the plunge!' :
    G.mode === 'bite' ? 'STRIKE NOW!' :
    G.mode === 'fighting' ? 'Hold=reel · lean ←/→' : '';
  ctx.fillText(hint, 1062, by + 32);
  // contracts tracker (top-left under HUD)
  ensureContracts();
  ctx.fillStyle = 'rgba(6,20,32,.72)'; rr2(14, 80, 330, 30 + S.contracts.length * 24, 11); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 15px Georgia,serif'; ctx.fillText('📜 Guild contracts', 28, 102);
  ctx.font = '14px Georgia,serif'; ctx.fillStyle = '#dceef8';
  S.contracts.forEach((c, i) => ctx.fillText(`• ${c.label}  (${Math.min(c.have, c.goal)}/${c.goal})  → ${c.pay}🪙`, 28, 126 + i * 24));
  if (G.log.length) {
    const ly = 118 + S.contracts.length * 24;
    ctx.fillStyle = 'rgba(6,20,32,.6)'; rr2(14, ly, 330, 16 + G.log.length * 20, 11); ctx.fill();
    ctx.font = '13px Georgia,serif'; ctx.fillStyle = '#cfe6f2';
    G.log.forEach((l, i) => ctx.fillText(l.slice(0, 44), 28, ly + 22 + i * 20));
  }
  // Moon wheel: 20 phases, top-right. Gold = phase, violet = legend destination.
  drawTideWheel(1192, 150, 56, false);
  const mig = migratingLegend();
  ctx.fillStyle = 'rgba(6,20,32,.88)'; rr2(1002, 214, 264, 148, 11); ctx.fill();
  ctx.strokeStyle = legendHereNow() ? '#c99aff' : 'rgba(150,210,240,.4)'; ctx.lineWidth = legendHereNow() ? 2.5 : 1; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd154'; ctx.font = 'bold 15px Georgia,serif';
  ctx.fillText(`☾ Phase ${tideNotch() + 1}/${PHASES} · ${TIDES[tideNotch()][0]}`, 1016, 238);
  ctx.fillStyle = '#dceef8'; ctx.font = '13.5px Georgia,serif';
  ctx.fillText(`Running tide: ${runningWater().name}${isRunning() ? ' 🌊 HERE' : ''}`, 1016, 258);
  ctx.fillStyle = '#e0c9ff'; ctx.font = 'bold 13.5px Georgia,serif';
  wrapText(`👑 ${mig.sp.name} migrating → ${mig.to.name}${legendHereNow() ? ' — HERE NOW!' : ''}`, 1016, 278, 238, 16);
  ctx.fillStyle = '#bcd9ea'; ctx.font = '13px Georgia,serif';
  ctx.fillText(`🌀 Front: ${frontWater().name}`, 1016, 330);
  ctx.fillStyle = G.netSnared ? '#ffd154' : '#dceef8'; ctx.font = 'bold 13px Georgia,serif';
  ctx.fillText(G.netSnared ? '🕸 NET SPRUNG — cast deep NOW!'
    : S.netWater ? `🕸 Net set in ${WATERS.find(w => w.key === S.netWater).name} · ×${S.nets || 0} held`
    : `🕸 Moon nets ×${S.nets || 0} — press N where it goes`, 1016, 350);
  // Live league ticker: rivals landing fish beside you, in real time.
  if (G.feed.length) {
    ctx.fillStyle = 'rgba(6,20,32,.78)'; rr2(356, 80, 636, 30, 10); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'left';
    ctx.fillText(G.feed[0].slice(0, 84), 368, 100);
  }
  if (G.mode === 'charging') {
    panel(440, 596, 400, 48);
    bar(462, 612, 356, 18, G.charge, G.charge > .82 ? '#ffd154' : '#57c8e8', `CAST POWER ${Math.round(G.charge * 100)}%`);
  }
  if (G.mode === 'fighting' && G.fight) drawFightHud();
  if (G.bannerT > 0) {
    ctx.globalAlpha = clamp(G.bannerT, 0, 1);
    ctx.fillStyle = 'rgba(6,20,32,.85)'; rr2(215, 150, 850, 58, 14); ctx.fill();
    ctx.strokeStyle = '#ffd154'; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center';
    let bfs = 28; ctx.font = `bold ${bfs}px Georgia,serif`;
    while (ctx.measureText(G.banner).width > 820 && bfs > 15) { bfs -= 1; ctx.font = `bold ${bfs}px Georgia,serif`; }
    ctx.fillText(G.banner, 640, 188); ctx.globalAlpha = 1;
  }
  if (G.toastT > 0) {
    ctx.fillStyle = 'rgba(6,20,32,.88)'; rr2(390, 596, 500, 42, 11); ctx.fill();
    ctx.fillStyle = '#eaf6ff'; ctx.font = 'bold 17px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(G.toast, 640, 623);
  }
}
function drawFightHud() {
  const f = G.fight, sp = f.c.sp;
  panel(356, 516, 568, 128, null);
  ctx.fillStyle = RARITY_C[sp.rarity]; ctx.textAlign = 'left';
  let ffs = 20; ctx.font = `bold ${ffs}px Georgia,serif`;
  const fightTitle = `${sp.boss ? '👑 ' : ''}${sp.name} — ${sp.rarity.toUpperCase()}${sp.migrating ? ' · ☾ MIGRATING' : ''}${sp.boss ? ' · phase ' + (f.phase + 1) + '/' + LEGEND_PHASES.length + ' ' + LEGEND_PHASES[f.phase] : ''}`;
  while (ctx.measureText(fightTitle).width > 520 && ffs > 13) { ffs -= 1; ctx.font = `bold ${ffs}px Georgia,serif`; }
  ctx.fillText(fightTitle, 380, 546);
  const tCol = f.tension > .86 ? '#ff5a47' : f.tension > .62 ? '#ffb84d' : '#57e08a';
  bar(380, 558, 520, 20, f.tension, tCol, `TENSION ${Math.round(f.tension * 100)}%${f.surge > 0 ? '  ⚠ SURGE — EASE OFF!' : ''}`);
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(380 + 520 * .86, 556); ctx.lineTo(380 + 520 * .86, 580); ctx.stroke();
  bar(380, 586, 250, 16, 1 - f.dist / 84, '#57c8e8', `DISTANCE ${Math.max(0, Math.round(f.dist))}m`);
  bar(650, 586, 250, 16, f.stamina, '#c99aff', 'FISH STAMINA');
  bar(380, 610, 520, 12, f.strain, '#ff5a47', f.strain > .05 ? 'LINE STRAIN!' : '');
  if (f.lean !== 0 && f.leanT > 0) {
    ctx.fillStyle = '#ffd154'; ctx.font = 'bold 40px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(f.lean < 0 ? '◀ LEAN LEFT (A)' : 'LEAN RIGHT (D) ▶', 640, 424);
  }
}
function cycleBait() {
  const owned = BAITS.filter(b => S.owned.includes(b.key));
  const i = owned.findIndex(b => b.key === S.bait);
  S.bait = owned[(i + 1) % owned.length].key;
  toast(`Bait: ${BAITS.find(b => b.key === S.bait).label}`); save();
}
function drawMap() {
  panel(60, 78, 1160, 568, `✦ Constellation Chart — ${WATERS.length} waters, ${PHASES} phases, 🕸 = moon net`);
  const gx = 92, gy = 140, gw = 740, gh = 452;
  const grad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
  grad.addColorStop(0, '#101c42'); grad.addColorStop(.55, '#1b2c5e'); grad.addColorStop(1, '#0a1430');
  ctx.fillStyle = grad; rr2(gx, gy, gw, gh, 14); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3; ctx.stroke();
  // background stars + phase ring ticks
  for (let i = 0; i < 220; i++) {
    const x = gx + (i * 173) % gw, y = gy + (i * 97) % gh;
    ctx.fillStyle = `rgba(230,242,255,${.25 + .6 * Math.abs(Math.sin(G.t + i))})`;
    ctx.fillRect(x, y, i % 7 ? 2 : 3, i % 7 ? 2 : 3);
  }
  // constellation lines joining the 20 water-stars in phase order
  ctx.strokeStyle = 'rgba(201,168,106,.75)'; ctx.lineWidth = 2; ctx.beginPath();
  WATERS.forEach((w, i) => { const x = gx + w.x * gw, y = gy + w.y * gh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(150,190,240,.28)'; ctx.setLineDash([4, 7]); ctx.beginPath();
  WATERS.forEach((w, i) => { const x = gx + w.x * gw, y = gy + w.y * gh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke(); ctx.setLineDash([]);
  // migration arrows: visitors ride the phase into neighbouring waters
  ctx.strokeStyle = 'rgba(87,200,232,.9)'; ctx.lineWidth = 2.4;
  for (const v of visitorsHere()) {
    const from = WATERS.find(w => w.key === v.water), to = water();
    const x0 = gx + from.x * gw, y0 = gy + from.y * gh, x1 = gx + to.x * gw, y1 = gy + to.y * gh;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 44, x1, y1); ctx.stroke();
    ctx.fillStyle = '#57c8e8'; ctx.beginPath(); ctx.arc(x1, y1, 4.5, 0, 7); ctx.fill();
  }
  // THE MIGRATING LEGEND: a thick violet arrow, crown at its destination
  const mig = migratingLegend();
  {
    const x0 = gx + mig.from.x * gw, y0 = gy + mig.from.y * gh;
    const x1 = gx + mig.to.x * gw, y1 = gy + mig.to.y * gh;
    ctx.strokeStyle = '#c99aff'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 64, x1, y1); ctx.stroke();
    const ang = Math.atan2(y1 - (Math.min(y0, y1) - 64), x1 - (x0 + x1) / 2);
    ctx.fillStyle = '#c99aff'; ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(ang - .45) * 20, y1 - Math.sin(ang - .45) * 20);
    ctx.lineTo(x1 - Math.cos(ang + .45) * 20, y1 - Math.sin(ang + .45) * 20);
    ctx.closePath(); ctx.fill();
    ctx.font = '26px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText('👑', x1, y1 - 34);
    ctx.fillStyle = '#e0c9ff'; ctx.font = 'bold 13px Georgia,serif';
    ctx.fillText(`${mig.sp.name} →`, (x0 + x1) / 2, Math.max(gy + 20, Math.min(y0, y1) - 70));
  }
  // rival boats fishing their home waters, live
  RIVALS.forEach((r, i) => {
    const w = WATERS.find(x => x.key === r[2]);
    const x = gx + w.x * gw + 30 + Math.sin(G.t * .8 + i * 2) * 7, y = gy + w.y * gh - 22;
    ctx.font = '15px Georgia,serif'; ctx.textAlign = 'center'; ctx.fillText('⛵', x, y);
  });
  for (const w of WATERS) {
    const x = gx + w.x * gw, y = gy + w.y * gh, locked = S.level < w.unlock, here = w.key === S.water;
    ctx.fillStyle = w.sea[0]; ctx.beginPath(); ctx.ellipse(x, y, 40, 25, .3, 0, 7); ctx.fill();
    ctx.strokeStyle = here ? '#ffd154' : runningWater().key === w.key ? '#ff9a3d' : '#fff8e8';
    ctx.lineWidth = here || runningWater().key === w.key ? 4 : 2; ctx.stroke();
    fishShape(x, y, locked ? .42 : .56, locked ? 'rgba(30,40,50,.7)' : SPECIES.find(s => s.water === w.key && s.boss).hue, 'long', 1);
    ctx.fillStyle = '#eaf2ff'; ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(locked ? `🔒 Lv ${w.unlock}` : w.name, x, y + 44);
    if (here) { ctx.fillStyle = '#ffd154'; ctx.fillText('⚓ YOU ARE HERE', x, y + 60); }
    else if (runningWater().key === w.key) { ctx.fillStyle = '#ff9a3d'; ctx.fillText('🌊 RUNNING TIDE', x, y + 60); }
    if (migratingLegend().to.key === w.key) { ctx.fillStyle = '#e0c9ff'; ctx.font = 'bold 12.5px Georgia,serif'; ctx.fillText('👑 LEGEND MIGRATING HERE', x, y + 76); }
    if (S.netWater === w.key) { ctx.font = '24px Georgia,serif'; ctx.fillText('🕸', x - 44, y - 26);
      ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 12.5px Georgia,serif'; ctx.fillText('MOON NET SET', x, y - 44); }
    if (frontWater().key === w.key) {
      ctx.strokeStyle = 'rgba(70,90,130,.9)'; ctx.lineWidth = 3;
      for (let s = 0; s < 3; s++) { ctx.beginPath(); ctx.arc(x, y - 6, 16 + s * 11, G.t * 1.4 + s, G.t * 1.4 + s + 3.6); ctx.stroke(); }
      ctx.fillStyle = '#bcd9ea'; ctx.font = 'bold 12.5px Georgia,serif'; ctx.fillText('🌀 WEATHER FRONT', x, y - 52);
    }
    G.buttons.push({ x: x - 50, y: y - 36, w: 100, h: 88, fn: () => travel(w) });
  }
  // the boat, sailing the chart in real time
  const boatAt = G.sailing
    ? { x: gx + lerp(G.sailing.from.x, G.sailing.to.x, G.sailing.t) * gw,
        y: gy + lerp(G.sailing.from.y, G.sailing.to.y, G.sailing.t) * gh - Math.sin(G.sailing.t * Math.PI) * 26 }
    : { x: gx + water().x * gw + 34, y: gy + water().y * gh - 30 };
  ctx.font = '30px Georgia,serif'; ctx.textAlign = 'center';
  ctx.fillText('⛵', boatAt.x, boatAt.y + Math.sin(G.t * 3) * 2.5);
  if (G.sailing) { ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 15px Georgia,serif';
    ctx.fillText(`Sailing to ${G.sailing.to.name}…`, boatAt.x, boatAt.y - 34); }
  // side dossier
  const w = water();
  drawTideWheel(1052, 218, 72, true);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 21px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillText(w.name, 862, 330);
  ctx.fillStyle = '#dceef8'; ctx.font = '15px Georgia,serif';
  wrapText(w.lore, 862, 354, 330, 20);
  const legend = SPECIES.find(s => s.water === w.key && s.boss);
  const caught = S.journal[legend.name];
  ctx.fillStyle = '#ffd154'; ctx.font = 'bold 16px Georgia,serif';
  ctx.fillText(`👑 Legend: ${legend.name}`, 862, 424);
  ctx.fillStyle = '#dceef8'; ctx.font = '14.5px Georgia,serif';
  ctx.fillText(caught ? `Landed ${caught.n}× · best ${caught.best} kg` : 'Never landed. Deep cast, right bait, right tide.', 862, 446);
  const here = SPECIES.filter(s => s.water === w.key);
  ctx.fillText(`Species here: ${here.filter(s => S.journal[s.name]).length}/${here.length} discovered`, 862, 472);
  const vis = visitorsHere();
  ctx.fillStyle = '#8fe0f2'; ctx.font = 'bold 15px Georgia,serif';
  ctx.fillText(`🧭 Migrating in on this tide (${TIDES[tideNotch()][0]}):`, 862, 502);
  ctx.fillStyle = '#dceef8'; ctx.font = '14.5px Georgia,serif';
  ctx.fillText(vis.length ? vis.map(s => `${s.name} (${RARITY_C[s.rarity] ? s.rarity : ''})`).join(' · ') : 'none — turn the wheel with casts', 862, 524);
  ctx.fillStyle = '#e0c9ff'; ctx.font = 'bold 14.5px Georgia,serif';
  wrapText(`👑 ${mig.sp.name} migrating ${mig.from.name} → ${mig.to.name}, phase ${tideNotch() + 1}/${PHASES}. Sail there, set a moon net (N), cast deep!`, 862, 544, 330, 18);
  ctx.fillStyle = '#bcd9ea'; ctx.font = 'italic 13.5px Georgia,serif';
  wrapText(`Gold = running tide (${runningWater().name}). Front: ${frontWater().name}. ⛵ = rival live.`, 862, 600, 330, 17);
  button(1112, 90, 88, 36, 'Close ✕', () => G.panel = null);
}
function drawAlbum() {
  panel(60, 78, 1160, 568, '📸 Photo Album — every rare, epic and legend frames itself');
  ctx.fillStyle = '#dceef8'; ctx.font = 'bold 16px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillText(`Framed photos: ${S.album.length} · honour ${S.honour} · migrating legends landed ${S.migLegends}`, 92, 146);
  if (!S.album.length) {
    ctx.font = '16px Georgia,serif'; ctx.fillStyle = '#9fc6da';
    wrapText('No photos yet — land a rare, epic or legend fish and the guild camera frames it here with its water, day and moon phase.', 92, 190, 900, 23);
  }
  S.album.slice(0, 18).forEach((ph, i) => {
    const x = 92 + (i % 6) * 184, y = 162 + Math.floor(i / 6) * 156;
    ctx.fillStyle = '#f4ecd8'; rr2(x, y, 170, 144, 6); ctx.fill();
    const grad = ctx.createLinearGradient(x, y, x, y + 92);
    grad.addColorStop(0, '#2c6a96'); grad.addColorStop(1, '#0d3f5c');
    ctx.fillStyle = grad; rr2(x + 8, y + 8, 154, 88, 5); ctx.fill();
    fishShape(x + 85, y + 52, ph.rarity === 'legend' ? .92 : .8, ph.hue, ph.shape, 1);
    ctx.fillStyle = RARITY_C[ph.rarity]; ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText(ph.rarity.toUpperCase(), x + 85, y + 26);
    ctx.fillStyle = '#3d2c14'; ctx.font = 'bold 13.5px Georgia,serif';
    ctx.fillText(ph.name.slice(0, 22), x + 85, y + 118);
    ctx.font = '11.5px Georgia,serif'; ctx.fillStyle = '#6a5a3d';
    ctx.fillText(`${ph.kg} kg · ${ph.water} · Day ${ph.day}`, x + 85, y + 135);
    ctx.textAlign = 'left';
  });
  button(1112, 90, 88, 36, 'Close ✕', () => G.panel = null);
}
function drawLeague() {
  const board = rivalBoard(), rank = board.findIndex(r => r.you) + 1;
  panel(60, 78, 1160, 568, `⚔ The Guild League — ${RIVALS.length} rivals fishing LIVE beside you · you are #${rank} of ${RIVALS.length + 1}`);
  board.forEach((r, i) => {
    const col = i < 11 ? 0 : 1, row = i % 11;
    const x = 92 + col * 548, y = 132 + row * 40;
    ctx.fillStyle = r.you ? 'rgba(120,90,20,.95)' : 'rgba(18,48,70,.9)';
    rr2(x, y, 528, 36, 9); ctx.fill();
    if (r.you) { ctx.strokeStyle = '#ffd154'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = r.you ? '#ffe9a8' : '#eaf6ff'; ctx.font = 'bold 16px Georgia,serif'; ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${r.name}`, x + 14, y + 24);
    ctx.fillStyle = '#9fc6da'; ctx.font = '12.5px Georgia,serif';
    ctx.fillText(`⛵ ${(WATERS.find(w => w.key === r.home)?.name || '').replace('The ','').slice(0,16)}${r.last && r.last !== '—' ? ' · ' + r.last.slice(0,20) : ''}`, x + 246, y + 27);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 17px Georgia,serif'; ctx.textAlign = 'right';
    ctx.fillText(`${r.score}`, x + 512, y + 24); ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 16px Georgia,serif';
  ctx.fillText('📡 Live league feed — rivals land fish in real time while you play:', 92, 590);
  ctx.fillStyle = '#dceef8'; ctx.font = '14px Georgia,serif';
  (G.feed.length ? G.feed.slice(0, 2) : ['The league is casting…']).forEach((f, i) =>
    ctx.fillText(f.slice(0, 118), 92, 616 + i * 20));
  button(1112, 90, 88, 36, 'Close ✕', () => G.panel = null);
}
function travel(w) {
  if (G.sailing) return;
  if (S.level < w.unlock) { toast(`${w.name} opens at level ${w.unlock}`); return; }
  if (w.key === S.water) { G.panel = null; return; }
  let fare = has('boots') ? 0 : w.fare;
  if (has('sail')) fare = Math.round(fare / 2);
  if (perkN('chart')) fare = Math.round(fare / Math.pow(2, perkN('chart')));
  if (festival() && (festival()[0] === 'Guild Regatta' || festival()[0] === 'Thawline Race')) fare = 0;
  if (S.coins < fare) { toast(`Need ${fare} coins for the boat to ${w.name}`); return; }
  S.coins -= fare;
  G.sailing = { from: water(), to: w, t: 0, fare }; // boat sails the painted chart
  toast(`⛵ Sailing to ${w.name}${fare ? ` (−${fare}🪙)` : ''}…`);
  save();
}
function finishSail() {
  const w = G.sailing.to; G.sailing = null;
  S.water = w.key;
  if (!S.visited.includes(w.key)) S.visited.push(w.key);
  if (!has('sail')) advanceClock(1);
  G.panel = null; G.mode = 'idle'; G.bobber = null;
  const vis = visitorsHere().map(s => s.name).join(', ');
  toast(`⚓ ${w.name}${isRunning() ? ' — RUNNING TIDE!' : ''}${vis ? ` · visitors: ${vis}` : ''}`);
  checkAchievements(null); save();
}
function craft(recipe) {
  if (!has('kitchen') && !(festival() && festival()[0] === 'Bait Cook-Off')) {
    toast('Buy the Camp Kitchen extra to craft'); return;
  }
  if (S.basket.length < recipe.needs) { toast(`Need ${recipe.needs} basket fish for ${recipe.label}`); return; }
  S.basket.splice(0, recipe.needs); S.crafted++;
  contractEvent('craft', 1);
  if (recipe.gives === 'feast') { S.buffs.feast = 10; toast('🍽 Angler’s Feast: +25% coins for 10 catches'); }
  else if (recipe.gives === 'soup') { S.buffs.soup = 10; toast('🍲 Moonmilk Soup: +40% XP for 10 catches'); }
  else if (recipe.gives === 'tea') { S.buffs.tea = 5; toast('🍵 Tidecaller Tea: next 5 bites twice as fast'); }
  else if (recipe.gives === 'focus') { S.buffs.focus = 10; toast('🌑 Eclipse Broth: strike window +50% for 10 bites'); }
  else if (recipe.gives === 'banquet') { S.buffs.banquet = 10; toast('⚔ League Banquet: +60% honour & photo pay for 10 catches'); }
  else if (recipe.gives === 'net') { S.nets = (S.nets || 0) + 1; toast(`🕸 Moon net woven (${S.nets} held) — press N where the legend is going`); }
  else {
    if (!S.owned.includes(recipe.gives)) S.owned.push(recipe.gives);
    S.bait = recipe.gives;
    toast(`🧺 Crafted ${recipe.label} — bait equipped`);
  }
  award('craft'); sfx.coin(); save();
}
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh; line = ''; }
    line += word + ' ';
  }
  ctx.fillText(line, x, yy); return yy;
}
const SHOP_TABS = [['rods', '🎣 Rods', RODS], ['lines', '🧵 Lines', LINES], ['baits', '🪱 Baits', BAITS], ['extras', '🧰 Extras', EXTRAS], ['kitchen', '🍳 Kitchen', RECIPES]];
function drawShop() {
  panel(90, 84, 1100, 556, `🎒 Tackle Shop — ${RODS.length + LINES.length + BAITS.length + EXTRAS.length} pieces of gear, ${RECIPES.length} camp-kitchen recipes`);
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 20px Georgia,serif'; ctx.textAlign = 'right';
  ctx.fillText(`🪙 ${S.coins}`, 1050, 122); ctx.textAlign = 'left';
  SHOP_TABS.forEach(([key, label], i) =>
    button(120 + i * 168, 140, 156, 40, label, () => G.shopTab = key, { hot: G.shopTab === key }));
  const items = SHOP_TABS.find(t => t[0] === G.shopTab)[2]; ctx.textAlign = 'left';
  const rows = Math.ceil(items.length / 4), cardH = Math.min(112, Math.floor(352 / rows) - 8);
  items.forEach((it, i) => { ctx.textAlign = 'left';
    const x = 118 + (i % 4) * 272, y = 194 + Math.floor(i / 4) * (cardH + 8);
    const isRecipe = G.shopTab === 'kitchen';
    const owned = S.owned.includes(it.key) || S.extras.includes(it.key);
    const equipped = S.rod === it.key || S.line === it.key || S.bait === it.key;
    ctx.fillStyle = equipped ? 'rgba(90,70,20,.9)' : 'rgba(18,48,70,.9)'; rr2(x, y, 258, cardH, 13); ctx.fill();
    ctx.strokeStyle = equipped ? '#ffd154' : 'rgba(150,210,240,.4)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#eaf6ff'; ctx.font = 'bold 16.5px Georgia,serif'; ctx.fillText(it.label.slice(0, 26), x + 14, y + 24);
    ctx.fillStyle = '#bcd9ea'; ctx.font = '13px Georgia,serif'; wrapText(it.note.slice(0, cardH < 90 ? 64 : 110), x + 14, y + 42, 230, 15);
    const stat = it.power ? `Reel power ×${it.power}` : it.strength ? `Line strength ×${it.strength}` :
      isRecipe ? `Needs ${it.needs} fish · have ${S.basket.length}` : '';
    if (stat) { ctx.fillStyle = '#8fe0a8'; ctx.font = '13px Georgia,serif'; ctx.fillText(stat, x + 14, y + cardH - 10); }
    if (isRecipe) button(x + 140, y + cardH - 38, 106, 30, '🍳 Craft', () => craft(it),
      { hot: S.basket.length >= it.needs, off: S.basket.length < it.needs, size: 14 });
    else button(x + 140, y + cardH - 38, 106, 30, equipped ? '✓ Equipped' : owned ? 'Equip' : `Buy ${it.price}🪙`,
      () => buyOrEquip(it), { hot: !owned && S.coins >= it.price, off: !owned && S.coins < it.price, size: 14 });
  });
  ctx.textAlign = 'left'; const basketValue = S.basket.reduce((a, b) => a + b.coins, 0);
  const satchelValue = Math.round(basketValue * (has('satchel') ? 1.2 : 1) * (has('livewell') ? 1.35 : 1));
  ctx.fillStyle = '#dceef8'; ctx.font = 'bold 17px Georgia,serif';
  ctx.fillText(`🧺 Basket: ${S.basket.length} fish worth ${satchelValue}🪙${has('livewell') ? ' (livewell +35%)' : has('satchel') ? ' (satchel +20%)' : ''}` +
    (S.basket.length ? ' — ' + S.basket.slice(-2).map(b => `${b.name} ${b.kg}kg`).join(', ') : ''), 120, 596);
  button(880, 568, 270, 42, `Sell whole basket (+${satchelValue}🪙)`, () => {
    if (!S.basket.length) { toast('Basket is empty — go catch something'); return; }
    S.coins += satchelValue; contractEvent('value', satchelValue);
    toast(`Sold the basket for ${satchelValue} coins`); S.basket = []; sfx.coin(); checkAchievements(null); save();
  }, { hot: S.basket.length > 0 });
  button(1078, 96, 88, 36, 'Close ✕', () => G.panel = null);
}
function buyOrEquip(it) {
  const isExtra = EXTRAS.some(e => e.key === it.key);
  const owned = S.owned.includes(it.key) || S.extras.includes(it.key);
  if (!owned) {
    if (S.coins < it.price) { toast(`Need ${it.price} coins for ${it.label}`); return; }
    S.coins -= it.price;
    if (isExtra) S.extras.push(it.key); else S.owned.push(it.key);
    toast(`Bought ${it.label}`); sfx.coin();
  }
  if (RODS.some(r => r.key === it.key)) S.rod = it.key;
  if (LINES.some(l => l.key === it.key)) S.line = it.key;
  if (BAITS.some(b => b.key === it.key)) S.bait = it.key;
  save();
}
function drawJournal() {
  panel(70, 84, 1140, 556, `📖 Angler’s Journal — ${SPECIES.length} species, ${SPECIES.filter(x => x.boss).length} legends, ${WATERS.length} waters, ${ACHIEVEMENTS.length} achievements`);
  const disc = Object.keys(S.journal).length;
  ctx.fillStyle = '#dceef8'; ctx.font = 'bold 16.5px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillText(`Discovered ${disc}/${SPECIES.length} · Landed ${S.total} · Lost ${S.lost} · Best streak ${S.bestStreak} · Contracts ${S.doneContracts} · Photos ${S.album.length}`, 100, 140);
  bar(830, 128, 240, 15, disc / SPECIES.length, '#ffd154', 'ATLAS');
  const page = (S.journalPage || 0) % 3;
  button(100, 540, 230, 34, `Waters ${page * 8 + 1}–${Math.min(WATERS.length, page * 8 + 8)} ▶`,
    () => { S.journalPage = (page + 1) % 3; save(); }, { size: 15 });
  WATERS.slice(page * 8, page * 8 + 8).forEach((w, wi) => {
    const x = 96 + wi * 138 + (page === 2 ? 276 : 0);
    ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 12.5px Georgia,serif'; ctx.textAlign = 'left';
    ctx.fillText(w.name.replace('The ', '').slice(0, 17), x, 172);
    SPECIES.filter(s => s.water === w.key).forEach((s, i) => { ctx.textAlign = 'left';
      const y = 190 + i * 44, j = S.journal[s.name];
      ctx.fillStyle = j ? 'rgba(18,48,70,.9)' : 'rgba(40,55,68,.55)'; rr2(x - 4, y - 18, 130, 40, 8); ctx.fill();
      if (s.boss) { ctx.strokeStyle = 'rgba(255,209,84,.65)'; ctx.lineWidth = 1.4; ctx.stroke(); }
      fishShape(x + 20, y + 2, .42, j ? s.hue : 'rgba(20,34,46,.8)', s.shape, 1);
      ctx.fillStyle = j ? RARITY_C[s.rarity] : 'rgba(170,190,205,.6)'; ctx.font = 'bold 11px Georgia,serif';
      ctx.fillText(j ? s.name.slice(0, 16) : (s.boss ? '👑 ??? legend' : '???'), x + 42, y - 2);
      ctx.fillStyle = '#bcd9ea'; ctx.font = '10.5px Georgia,serif';
      ctx.fillText(j ? `×${j.n} · best ${j.best}kg` : `${s.rarity} · ${BAITS.find(b => b.key === s.bait).label.split(' ')[0]}`, x + 42, y + 12);
    });
  });
  ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 15px Georgia,serif';
  ctx.fillText(`🏆 Achievements ${S.achievements.length}/${ACHIEVEMENTS.length}:`, 360, 558);
  ctx.font = '10.5px Georgia,serif'; ctx.fillStyle = '#dceef8';
  const names = ACHIEVEMENTS.map(a => (S.achievements.includes(a[0]) ? '✓ ' : '· ') + a[1]).join('  ');
  wrapText(names, 100, 576, 1080, 13.5);
  button(1098, 96, 88, 36, 'Close ✕', () => G.panel = null);
}
function drawHelp() {
  panel(290, 110, 700, 500, `❔ Chase the legend before it leaves — ${WATERS.length} waters`);
  ctx.fillStyle = '#dceef8'; ctx.font = '17px Georgia,serif';
  const lines = [
    '1. HOLD Space / mouse / touch to charge, RELEASE to cast.',
    '   Deeper casts reach rarer fish — legends only bite deep.',
    '2. Watch the bobber. Nibbles are lies; the plunge is truth.',
    '   STRIKE (Space / tap) inside the window — early = perfect.',
    '3. FIGHT: hold to reel, release when tension runs red.',
    '   Surges are telegraphed; lean ←/→ (A/D) when prompted.',
    '   Line strain fills in the red — a full strain bar snaps.',
    '4. SELL for coins, BASKET to sell in bulk, RELEASE for 2× XP.',
    '5. Spend on rods, lines, baits and extras (T). Travel the',
    '   chart (M) as you level. Contracts (top-left) pay bonuses.',
    '6. EVERY CAST TURNS THE MOON (20 phases) and the LEGEND of',
    '   the phase water swims to the NEXT water. Chase it!',
    '7. MOON NETS (N): sail where the legend is GOING, set a net,',
    '   then cast — the net springs and it hooks half-tired.',
    '8. The CONSTELLATION CHART (M) is the map: 20 water-stars,',
    '   violet crown arrow = migrating legend, 🕸 = your net,',
    '   ⛵ = 20 RIVALS fishing live on the LEAGUE (L). Craft 18',
    '   recipes, complete 20 contract kinds, sail 20 waters.',
    '',
    'Keys: Space cast/strike/reel · B bait · M chart · T tackle',
    'J journal · P album · L league · N moon net · H help',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 330, 180 + i * 27));
  DIFFICULTIES.forEach((d, i) =>
    button(330 + i * 218, 540, 204, 44, `${i + 1} · ${d.label}`, () => { S.difficulty = d.key; toast(d.label + ' — ' + d.note); save(); },
      { hot: S.difficulty === d.key, size: 15 }));
  button(878, 122, 88, 36, 'Close ✕', () => G.panel = null);
}
function drawCaught() {
  const c = G.caught; if (!c) return;
  panel(340, 150, 600, 360, null);
  ctx.textAlign = 'center';
  ctx.fillStyle = RARITY_C[c.sp.rarity]; ctx.font = 'bold 20px Georgia,serif';
  ctx.fillText(G.fight === null && c.netted ? '🕸 NETTED LEGEND LANDED 🕸' : c.sp.migrating ? '☾ MIGRATING LEGEND INTERCEPTED ☾' : c.sp.boss ? '👑 LEGEND LANDED 👑' : c.trophy ? '🏆 TROPHY CATCH' : '🎣 CAUGHT!', 640, 196);
  fishShape(640, 262, c.sp.boss ? 2.4 : 1.8, c.sp.hue, c.sp.shape, 1);
  ctx.fillStyle = '#eaf6ff'; ctx.font = 'bold 32px Georgia,serif'; ctx.fillText(c.sp.name, 640, 340);
  ctx.font = '19px Georgia,serif'; ctx.fillStyle = '#bcd9ea';
  ctx.fillText(`${c.kg} kg · ${c.sp.rarity} · worth ${c.coins}🪙 · +${c.xp} XP · journal ×${S.journal[c.sp.name].n}`, 640, 374);
  ctx.fillText(`Caught at ${water().name}, ${S.weather}, ${SEASONS[S.season]}${c.sp.visitor ? ' · 🧭 migrating visitor!' : ''}${S.streak > 1 ? ` · 🔥 combo ×${S.streak}` : ''}`, 640, 402);
  button(380, 430, 170, 52, `Sell +${c.coins}🪙`, () => settleCatch('sell'), { hot: true, bold: true });
  button(565, 430, 170, 52, '🧺 Basket', () => settleCatch('basket'), { bold: true });
  button(750, 430, 170, 52, 'Release 2×XP', () => settleCatch('release'), { bold: true });
}
function draw() {
  G.buttons = [];
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-6, 6) * G.shake, rr(-4, 4) * G.shake);
  const tip = drawScene();
  drawLineAndFish(tip);
  ctx.restore();
  drawHud();
  if (G.panel === 'map') drawMap();
  if (G.panel === 'shop') drawShop();
  if (G.panel === 'journal') drawJournal();
  if (G.panel === 'album') drawAlbum();
  if (G.panel === 'league') drawLeague();
  if (G.panel === 'help') drawHelp();
  if (G.panel === 'draft') drawDraft();
  if (G.mode === 'caught') drawCaught();
}

// ---------- input ----------
function press() {
  if (G.panel || G.mode === 'caught') return;
  if (G.mode === 'idle') startCharge();
  else if (G.mode === 'bite') { const c = rollCatch(rollSpecies(G.depth)); startFight(c); }
  else if (G.mode === 'fighting') G.holding = true;
}
function release() {
  if (G.mode === 'charging') releaseCast();
  G.holding = false;
}
function lean(dir) {
  const f = G.fight;
  if (!f || f.lean === 0) return;
  if (f.lean === dir) { f.tension = Math.max(0, f.tension - .16); f.lean = 0; f.leanT = 0; toast('Perfect lean — tension eases'); tone(660, .12, 'triangle', .1); }
  else { f.tension += .14; f.lean = 0; f.leanT = 0; toast('Wrong way!'); }
}
addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); press(); }
  else if (k === 'a' || k === 'arrowleft') lean(-1);
  else if (k === 'd' || k === 'arrowright') lean(1);
  else if (k === 'b') cycleBait();
  else if (k === 'n') setMoonNet();
  else if (k === 'm') G.panel = G.panel === 'map' ? null : 'map';
  else if (k === 't') G.panel = G.panel === 'shop' ? null : 'shop';
  else if (k === 'j') G.panel = G.panel === 'journal' ? null : 'journal';
  else if (k === 'p') G.panel = G.panel === 'album' ? null : 'album';
  else if (k === 'l' || k === 'r') G.panel = G.panel === 'league' ? null : 'league';
  else if (k === 'h') G.panel = G.panel === 'help' ? null : 'help';
  else if (k === 'escape') G.panel = null;
  else if (['1', '2', '3'].includes(k)) { S.difficulty = DIFFICULTIES[+k - 1].key; toast(diff().label); save(); }
});
addEventListener('keyup', e => { if (e.key === ' ') release(); });
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  const p = e.touches ? e.touches[0] : e;
  return { x: (p.clientX - r.left) * W / r.width, y: (p.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousedown', e => {
  const p = canvasPos(e);
  const b = [...G.buttons].reverse().find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (b) { b.fn(); return; }
  press();
});
addEventListener('mouseup', release);
cv.addEventListener('touchstart', e => { e.preventDefault(); const p = canvasPos(e);
  const b = [...G.buttons].reverse().find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (b) { b.fn(); return; } press(); }, { passive: false });
cv.addEventListener('touchend', e => { e.preventDefault(); release(); }, { passive: false });
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px';
}
addEventListener('resize', fit); fit();

// ---------- screenshot poses (dense gameplay, seeded rich save) ----------
function poseRich() {
  S = { ...freshSave(), coins: 68460, xp: 420, level: 20, water: 'observatory', bait: 'moonseed', rod: 'ninthbell',
    line: 'bellbronze', nets: 4, netWater: 'observatory', netsSprung: 3, owned: BAITS.map(b => b.key).concat(RODS.map(r => r.key), LINES.map(l => l.key)),
    extras: EXTRAS.map(e => e.key), day: 35, hour: 21.4, season: 2, weather: 'eclipse',
    total: 786, lost: 64, streak: 9, bestStreak: 14, doneContracts: 31, tide: 212, casts: 212,
    honour: 2850, crafted: 17, rivalPassed: RIVALS.slice(0, 15).map(r => r[0]),
    visitorsCaught: 23, schoolCaught: 18, frontCaught: 12, perfects: 14, released: 31,
    festivalDays: [7, 14, 21, 28, 35], migLegends: 3,
    buffs: { feast: 6, soup: 4, tea: 2, focus: 5, banquet: 7 },
    visited: WATERS.map(w => w.key), achievements: ACHIEVEMENTS.slice(0, 58).map(a => a[0]),
    perks: ['reel', 'soft', 'luck', 'moon', 'lens', 'league', 'netter', 'chaser'],
    basket: [{ name: 'Ion Tail Tuna', kg: 9.4, coins: 820, rarity: 'rare' },
      { name: 'Orbit Wrasse', kg: 2.8, coins: 150, rarity: 'uncommon' },
      { name: 'Perihelion Ray', kg: 5.6, coins: 210, rarity: 'uncommon' },
      { name: 'Reef Cometfish', kg: 1.9, coins: 52, rarity: 'common' },
      { name: 'Tailfin Anchovy', kg: .6, coins: 30, rarity: 'common' },
      { name: 'Gravitas Grouper', kg: 14.2, coins: 1900, rarity: 'epic' }],
    journal: {}, album: [], contracts: [
      { kind: 'net', goal: 2, have: 1, pay: 1300, label: 'Spring 2 moon net on a migrating legend' },
      { kind: 'miglegend', goal: 1, have: 0, pay: 1600, label: 'Intercept 1 migrating legend away from home' },
      { kind: 'photo', goal: 3, have: 2, pay: 450, label: 'Frame 3 album photos (rare+)' }] };
  SPECIES.forEach((s, i) => { if (i % 6 !== 5 || s.boss) S.journal[s.name] = { n: 1 + (i * 5) % 11, best: +(s.kg[0] + (s.kg[1] - s.kg[0]) * .72).toFixed(1) }; });
  S.album = SPECIES.filter(s => s.boss || s.rarity === 'epic').slice(0, 18).map((s, i) => ({
    name: s.name, kg: +(s.kg[0] + (s.kg[1] - s.kg[0]) * .8).toFixed(1), rarity: s.rarity,
    hue: s.hue, shape: s.shape, water: WATERS.find(w => w.key === s.water).name,
    day: 20 + i, tide: TIDES[i % PHASES][0] }));
  G.log = ['🕸 Moon net set in The Drowned Observatory', '📸 Album photo framed: Eclipse Angler (+112🪙)',
    '☾ Mother of a Thousand Lights is migrating here!', '🌊 Running tide at Lanternfen'];
  G.feed = ['⚔ Bellkeeper Berta landed Ninth Note Pike (11.2 kg) at The Ninth Bell +142',
    '⚔ The Punctual Angler landed Mainspring Pike (9.8 kg) at Clockwork Delta +128',
    '⚔ Emberfall Emrys landed Emberfall Koi (8.1 kg) at Emberfall Caldera +121'];
  rivalLive.forEach((rl, i) => { rl.bonus = (i * 137) % 900; rl.last = ['Ninth Note Pike 11.2kg','Mainspring Pike 9.8kg','Emberfall Koi 8.1kg','Curtain Dancer Trout 3.9kg'][i % 4]; });
}
const shot = qs.get('shot');
if (shot) {
  poseRich();
  S.tide = 212; S.casts = 212; // phase 13/20: Mother of a Thousand Lights migrates Lanternfen -> Observatory, into your moon net
  if (shot === 'fight') {
    const legend = { ...SPECIES.find(s => s.name === 'Mother of a Thousand Lights'), visitor: true, migrating: true };
    G.depth = .95; G.biteWindowLeft = .9; G.school = true;
    G.netSnared = true; G.snarePhase = tideNotch(); S.netWater = null;
    startFight({ sp: legend, kg: 33.8, coins: 14200, trophy: true, xp: 220 });
    Object.assign(G.fight, { dist: 42, tension: .78, strain: .34, stamina: .38, phase: 4, surge: .9, lean: 1, leanT: 1 });
    G.banner = '🕸 MOON NET SPRUNG — Mother of a Thousand Lights snared!'; G.bannerT = 99;
  } else if (shot === 'map') {
    G.panel = 'map'; S.water = 'observatory';
    G.sailing = { from: WATERS.find(w => w.key === 'lanternfen'), to: WATERS.find(w => w.key === 'observatory'), t: .55, fare: 0 };
  }
  else if (shot === 'league') { G.panel = 'league'; }
  else if (shot === 'album') { G.panel = 'album'; }
  else if (shot === 'shop') { G.panel = 'shop'; G.shopTab = 'extras'; }
  else if (shot === 'journal') { G.panel = 'journal'; S.journalPage = 2; }
}
ensureContracts();
window.__star = { S: () => S, G, rollSpecies, rollCatch, startFight, settleCatch, SPECIES, WATERS,
  TIDES, FESTIVALS, RIVALS, RECIPES, ACHIEVEMENTS, BAITS, RODS, LINES, EXTRAS, CONTRACT_KINDS,
  LEGEND_PHASES, PERKS, PHASES, setMoonNet, visitorsHere, runningWater, frontWater,
  rivalBoard, rivalTick, migratingLegend, legendHereNow, travel, finishSail, craft, press, release, endFight, tideNotch };
requestAnimationFrame(frame);
