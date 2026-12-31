// Pulls SHL data from shl.se's public API, runs the projection model and builds the site into ./site.
// Run: npm --prefix web run build (the app, once per change to web/), then node fetch-data.mjs
//
// Caching (the cache/ folder is kept between GitHub Actions runs):
//   cache/seasons/<year>.json   finished seasons, fetched once
//   cache/games/<id>.json       finished games, fetched once
//   cache/headshots.json        resolved headshot links for players not on a current roster
// history/odds.json is committed to the repository so odds history survives cache loss.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { assembleSite } from './assemble-site.mjs';
import { buildRatings, simulate, winProb } from './model.mjs';
import { goalieKey, goalieSeconds } from './web/src/lib/goalies.ts';
import { articleText, juniorSquad, KEYWORDS, reasonFor, shown, suspensions } from './absence.mjs';
import { processShots, trainXG, zoneOf } from './edge.mjs';

// Fail fast rather than after the whole data refresh: the app has to be built first
if (!existsSync('web/dist/index.html')) throw new Error('The app is not built yet: run npm --prefix web run build first');

const API = 'https://www.shl.se/api';
const N_SEASONS = 5;      // current + 4 previous: past standings, head-to-head and team history
const MAX_CAREER = 25;    // player careers go back as far as shl.se has stats (at most this many seasons)
const CODE_FIX = { 'ÖRE': 'OHK', 'SKE': 'SAIK' }; // standings use different codes than the schedule
const fix = (c) => CODE_FIX[c] || c;

const get = async (path, tries = 2) => {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(API + path, { headers: { 'user-agent': 'SHLstats (fan site data refresh)' } });
      if (!res.ok) throw new Error(`${res.status} ${path}`);
      return await res.json();
    } catch (e) {
      if (i + 1 >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
};
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
const writeJson = (p, v) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(v)); };
const inBatches = async (items, size, fn) => { for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn)); };
const toSec = (t) => {
  if (!t || typeof t !== 'string' || !t.includes(':')) return 0;
  const [m, s] = t.split(':').map(Number);
  return m * 60 + s;
};
const norm = (s) => String(s || '').replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const stockholmDate = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
const isFinal = (g) => g.state === 'post-game' && typeof g.hs === 'number';
// The feed calls the shootout period "shootout"; everywhere else it is period 5
const periodNo = (p) => typeof p === 'number' ? p : /shoot/i.test(String(p)) ? 5 : Number(p) || 0;

// ---------- seasons ----------
const filter = await get('/sports-v2/season-series-game-types-filter');
const SERIES = filter.series.find((s) => s.code === 'SHL').uuid;
const REGULAR = filter.gameType.find((g) => g.code === 'regular').uuid;
const latest = await get(`/sports-v2/latest-ssgt/${SERIES}`);

const skaterRow = (r) => ({
  id: r.info.uuid, name: r.info.fullName, num: r.info.number, pos: r.info.position,
  born: r.info.birthDate, nat: r.info.nationality, team: r.info.teamCode,
  h: r.info.height?.value, w: r.info.weight?.value, ms: r.info.playerMedia?.mediaString,
  gp: r.GP, g: r.G, a: r.A, pts: r.TP, pim: r.PIM, ppg: r.PPG, gwg: r.GWG,
  sog: r.SOG, hits: r.Hits, blk: r.BkS, pm: r.PlusMinus, toi: toSec(r.TOI_GP),
});
const goalieRow = (r) => ({
  id: r.info.uuid, name: r.info.fullName, num: r.info.number, born: r.info.birthDate,
  nat: r.info.nationality, team: r.info.teamCode, pos: 'GK',
  h: r.info.height?.value, w: r.info.weight?.value, ms: r.info.playerMedia?.mediaString,
  gpi: r.GPI, sv: r.SVS, ga: r.GA, svp: parseFloat(r.SVSPerc) || 0, gaa: parseFloat(r.GAA) || 0,
  w_: r.W, l: r.L, so: r.SO, mins: toSec(r.MIP) / 60,
});

async function loadSeason(s) {
  const y = Number(s.code);
  const label = `${String(y % 100).padStart(2, '0')}-${String((y + 1) % 100).padStart(2, '0')}`;
  const cacheFile = `cache/seasons/${s.code}.json`;
  const cached = readJson(cacheFile, null);
  if (cached) return cached;

  const sched = await get(`/sports-v2/game-schedule?seasonUuid=${s.uuid}&seriesUuid=${SERIES}&gameTypeUuid=${REGULAR}&gamePlace=all&played=all`);
  if (!sched.gameInfo?.length) return null;
  const ssgt = sched.gameInfo[0].ssgtUuid;
  const state = ssgt === latest.uuid && latest.state === 'active' ? 'active' : 'closed';
  const teams = {};
  const games = sched.gameInfo.map((g) => {
    for (const t of [g.homeTeamInfo, g.awayTeamInfo]) teams[t.code] ??= { code: t.code, name: t.names.long || t.names.full, short: t.names.short || '', logo: t.icon, uuid: t.uuid };
    return {
      id: g.uuid, start: g.startDateTime, state: g.state, ot: g.overtime, so: g.shootout,
      home: g.homeTeamInfo.code, away: g.awayTeamInfo.code, hs: g.homeTeamInfo.score, as: g.awayTeamInfo.score,
    };
  });
  let standings = [];
  try {
    const st = await get(`/statistics-v2/league-standings?ssgtUuid=${ssgt}`);
    standings = (st.leagueStandings || []).map((r, i) => ({
      rank: i + 1, code: fix(r.info.teamInfo.teamNames.code), gp: r.GP, w: r.W, otw: r.OTW, l: r.L, otl: r.OTL, gf: r.G, ga: r.GA, pts: r.Points,
    }));
  } catch (e) { console.warn('standings failed', label, e.message); }
  const statsModule = async (mod) => {
    try {
      const [r] = await get(`/statistics-v2/stats-info/${mod}?count=1000&ssgtUuid=${ssgt}&provider=statnet&state=${state}&moduleType=summary`);
      return r?.stats ?? [];
    } catch (e) { console.warn(mod, 'failed', label, e.message); return []; }
  };
  const season = {
    label, code: s.code, uuid: s.uuid, ssgt, state, teams, games, standings,
    skaters: (await statsModule('players_summary')).map(skaterRow).filter((p) => p.pos !== 'GK'),
    goalies: (await statsModule('goalkeepers_summary')).map(goalieRow),
  };
  // Finished seasons are kept: with player stats, or (the oldest seasons, which have none) with a schedule and a table
  if (state === 'closed' && (season.skaters.length || (Number(s.code) < 2002 && season.standings.length && games.length))) writeJson(cacheFile, season);
  return season;
}

// Every season shl.se has (finished seasons are cached, so this is a one-time download), back to Elitserien's first
// in 1975/76. The site's tables use the latest N_SEASONS, player careers the latest MAX_CAREER (with stats), and the
// club history every season with a schedule.
const HIST_SEASONS = [];
for (const s of [...filter.season].sort((a, b) => b.code - a.code)) {
  let season = null;
  try { season = await loadSeason(s); } catch (e) { console.warn('season failed', s.code, e.message); }
  if (season) HIST_SEASONS.push(season);
}
const ALL_SEASONS = HIST_SEASONS.filter((s, i) => i < 2 || s.skaters.length).slice(0, MAX_CAREER);
const SEASONS = ALL_SEASONS.slice(0, N_SEASONS);
if (SEASONS.length < 2) throw new Error('Could not find two SHL seasons with schedules');
const [cur, prev] = SEASONS;
const codes = Object.keys(cur.teams);

// ---------- rosters and headshots ----------
const pickSize = (srcset, want) => {
  const set = (srcset || '').split(/,\s*(?=https)/).map((s) => {
    const t = s.trim(), i = t.lastIndexOf(' ');
    return { w: parseInt(t.slice(i + 1)), url: t.slice(0, i) };
  }).filter((x) => x.w);
  return set.find((x) => x.w >= want)?.url;
};
// The player cards show about half the photo's width, on sharp screens at twice the size, so 640 px was blurry there
const bigPhoto = (srcset) => pickSize(srcset, 960) || pickSize(srcset, 640) || pickSize(srcset, 280);
const headshots = {};
const rosters = {};
const coaches = {}; // the head coach and the assistants; goalie, fitness and other coaches are left out
await inBatches(codes, 4, async (code) => {
  const uuid = cur.teams[code].uuid;
  try {
    const groups = await get(`/sports-v2/athletes/by-team-uuid/${uuid}`);
    rosters[code] = groups.flatMap((grp) => grp.players.map((p) => {
      const srcset = p.renderedLatestPortrait?.srcset;
      const sm = pickSize(srcset, 100), lg = bigPhoto(srcset);
      if (sm && lg) headshots[p.uuid] = [sm, lg];
      return { id: p.uuid, name: p.fullName, num: p.jerseyNumber, pos: grp.positionCode, nat: p.nationality };
    }));
  } catch (e) { console.warn('roster failed', code, e.message); rosters[code] = []; }
  try {
    const { staffs } = await get(`/sports-v2/staffs?teamUuid=${uuid}`);
    coaches[code] = staffs.flatMap((p) => {
      const job = p.teamStaffInfo?.[uuid] || p, role = String(job.role || '').trim();
      const head = /^(huvud)?tränare$|^head ?coach$/i.test(role);
      if (job.active === false || (!head && !/^ass(\.|istent|isterande)?[ -]*(tränare|coach)$/i.test(role))) return [];
      const srcset = p.portraitList?.[0]?.renderedMedia?.srcset, sm = pickSize(srcset, 100), lg = bigPhoto(srcset);
      if (sm && lg) headshots[p.uuid] = [sm, lg];
      return [{ id: p.uuid, name: p.fullName, nat: p.nationality, ...(head && { head: 1 }), n: job.sortOrder ?? 99 }];
    }).sort((a, b) => (b.head || 0) - (a.head || 0) || a.n - b.n).map(({ n, ...c }) => c);
  } catch (e) { console.warn('coaches failed', code, e.message); coaches[code] = []; }
});
// ---------- player identity (game data uses numeric ids, the site uses uuids) ----------
// Feeds spell names differently ("Mathias Emilio Pettersen" / "Emilio Pettersen", "Hedin Raftheim" / "Raftheim Hedin"),
// so a name falls back from the exact spelling, to the same words in any order, to the last name on the team, and
// last to the jersey number on the team. Players without stats yet (a debut) come from the rosters.
const idByNameTeam = new Map(), idByName = new Map(), idByWordsTeam = new Map(), idByLastTeam = new Map(), idByNumTeam = new Map(), wordsById = new Map();
const words = (s) => String(s || '').split(/[\s-]+/).map(norm).filter(Boolean);
const setUnique = (m, k, id) => m.set(k, m.has(k) && m.get(k) !== id ? null : id); // null marks an ambiguous key
for (const p of [...cur.skaters, ...cur.goalies, ...Object.entries(rosters).flatMap(([team, r]) => r.map((x) => ({ ...x, team })))]) {
  const w = words(p.name);
  if (!wordsById.has(p.id)) wordsById.set(p.id, w);
  if (!idByNameTeam.has(norm(p.name) + '|' + p.team)) idByNameTeam.set(norm(p.name) + '|' + p.team, p.id);
  setUnique(idByName, norm(p.name), p.id);
  setUnique(idByWordsTeam, [...w].sort().join(' ') + '|' + p.team, p.id);
  for (const x of w.slice(1)) setUnique(idByLastTeam, x + '|' + p.team, p.id);
  if (p.num != null && p.num !== '') setUnique(idByNumTeam, Number(p.num) + '|' + p.team, p.id);
}
const idFor = (name, team, num) => {
  const w = words(name);
  const exact = idByNameTeam.get(norm(name) + '|' + team) ?? idByName.get(norm(name)) ?? idByWordsTeam.get([...w].sort().join(' ') + '|' + team);
  if (exact) return exact;
  // Every word in one name appears in the other: the shorter spelling of the same player
  const cands = [...new Set(w.slice(1).map((x) => idByLastTeam.get(x + '|' + team)).filter(Boolean))]
    .filter((id) => { const o = wordsById.get(id) || []; return o.every((x) => w.includes(x)) || w.every((x) => o.includes(x)); });
  if (cands.length === 1) return cands[0];
  return num != null && num !== '' ? idByNumTeam.get(Number(num) + '|' + team) ?? null : null;
};
const refFor = (name, team, num) => ({ id: name ? idFor(name, team, num) : null, name, num: num != null && num !== '' ? Number(num) : null });

// ---------- games ----------
// What the match page's event list needs beyond goals and penalties: every shot with its shooter, goalie changes, timeouts
// and the shootout, in the live relay's shape (web/src/data/live.ts)
const otherEvents = (pbp) => pbp.flatMap((e) => {
  const side = e.eventTeam?.place, player = e.player ? `${e.player.firstName || ''} ${e.player.familyName || ''}`.trim() : undefined;
  if (!side) return [];
  const at = { p: periodNo(e.period), t: e.time, side, player, num: Number(e.player?.jerseyToday) || undefined };
  if (e.type === 'shot') return [{ type: e.goalSection > 0 ? 'shot' : e.goalSection < 0 ? 'block' : 'miss', ...at }];
  if (e.type === 'goalkeeper') return [{ type: 'gk', in: !!e.isEntering, ...at }];
  if (e.type === 'timeout') return [{ type: 'timeout', ...at }];
  if (e.type === 'shootout-penalty-shot') return [{ type: 'so', goal: !!e.isGoal, n: e.shootoutIndex, score: e.shootoutScore ? [e.shootoutScore.homeGoals, e.shootoutScore.awayGoals] : undefined, ...at, p: 5 }];
  return [];
}).sort((a, b) => a.p - b.p || (a.n || 0) - (b.n || 0) || String(a.t).localeCompare(String(b.t)));
// Who was on the ice when a goal was scored: the scoring team's players, then the other team's
const onIce = (e, teamOf) => {
  const side = e.eventTeam?.place, ids = (list, s) => (list || []).map((p) => idFor(`${p.firstName} ${p.familyName}`, teamOf[s], p.jerseyToday)).filter(Boolean);
  return [ids(e.pop, side), ids(e.nep, side === 'home' ? 'away' : 'home')];
};
async function fetchGame(g) {
  const [ps, pbp, ts] = await Promise.all([
    get(`/gameday/player-stats/${g.id}`), get(`/gameday/play-by-play/${g.id}`), get(`/gameday/team-stats/${g.id}`),
  ]);
  const teamOf = { home: g.home, away: g.away };
  const box = {}, gk = {};
  for (const side of ['home', 'away']) {
    const key = side + 'TeamValue';
    const names = ps.players?.[key] || {}, gnames = ps.goalkeepers?.[key] || {};
    box[side] = (ps.stats?.[key] || []).filter((r) => !r.info?.period).map((r) => {
      const n = names[r.info.playerId]?.fullName;
      return {
        ...refFor(n, teamOf[side], r.NR), pos: r.POS, line: r.LINE,
        g: r.G, a: r.A, pm: r['+/-'], toi: toSec(r.TOI), sog: r.SOG, pim: r.PIM, ppg: r.PPG,
        hits: r.Hits, blk: r.BkS, fow: r.FOW, fol: r.FOL,
      };
    });
    gk[side] = (ps.gkStats?.[key] || []).filter((r) => !r.info?.period).map((r) => ({
      ...refFor(gnames[r.info.playerId]?.fullName, teamOf[side], r.NR), line: r.LINE,
      ga: r.GA, soga: r.SOGA, svs: r.SVS,
    }));
  }
  const pRef = (p, side) => p ? refFor(`${p.firstName} ${p.familyName}`, teamOf[side], p.jerseyToday) : null;
  const byTime = (a, b) => a.p - b.p || a.t.localeCompare(b.t);
  const goals = [], pens = [], shots = [];
  for (const e of Array.isArray(pbp) ? pbp : []) {
    const side = e.eventTeam?.place;
    if (e.type === 'goal') {
      goals.push({
        p: periodNo(e.period), t: e.time, team: side, scorer: pRef(e.player, side),
        a1: pRef(e.assists?.first, side), a2: pRef(e.assists?.second, side),
        str: e.goalStatus || 'EQ', en: !!e.isEmptyNetGoal, ps: !!e.isPenaltyShot,
        score: [e.homeGoals, e.awayGoals], x: e.locationX, y: e.locationY, on: onIce(e, teamOf),
      });
    } else if (e.type === 'penalty') {
      pens.push({ p: periodNo(e.period), t: e.time, team: side, player: pRef(e.player, side), desc: e.variant?.description || '', off: e.offence || '' });
    } else if (e.type === 'shot' && e.goalSection > 0) { // on goal only; the feed's shot events also include blocked and missed shots
      shots.push({ p: periodNo(e.period), t: e.time, team: side, x: e.locationX, y: e.locationY });
    }
  }
  const stat = (side, period) => Object.fromEntries((ts[side]?.statistics?.find((s) => s.period === period)?.parsedTotalStatistics || []).map((k) => [k.key, k.value]));
  const periods = (ts.home?.statistics || []).map((s) => s.period).filter((p) => p > 0).sort()
    .map((p) => ({ p, h: stat('home', p).G ?? 0, a: stat('away', p).G ?? 0, hs: stat('home', p).SOG ?? 0, as: stat('away', p).SOG ?? 0 }));
  const first = Array.isArray(pbp) ? pbp[0] : null;
  // The final score from the play-by-play, used when the schedule gets a finished game's result wrong. Taken from
  // the goals (event numbers are not in time order, so "the last event" can carry an old score), plus one goal for
  // the shootout winner.
  const list = Array.isArray(pbp) ? pbp : [];
  const pbpGoals = list.filter((e) => e.type === 'goal' && typeof e.homeGoals === 'number');
  const soShots = list.filter((e) => e.type === 'shootout-penalty-shot');
  const soH = soShots.filter((e) => e.isGoal && e.eventTeam?.place === 'home').length, soA = soShots.filter((e) => e.isGoal && e.eventTeam?.place === 'away').length;
  const pbpFinal = pbpGoals.length || soShots.length ? {
    hs: Math.max(0, ...pbpGoals.map((e) => e.homeGoals)) + (soH > soA ? 1 : 0),
    as: Math.max(0, ...pbpGoals.map((e) => e.awayGoals)) + (soA > soH ? 1 : 0),
    ot: pbpGoals.some((e) => periodNo(e.period) === 4), so: soShots.length > 0,
  } : null;
  return {
    v: 3, // cache version: 2 = shots on goal only, 3 = also who was on the ice (goals' `on`) and the other events (`ev`)
    at: new Date().toISOString(), id: g.id, start: g.start, home: g.home, away: g.away, hs: g.hs, as: g.as, ot: g.ot, so: g.so, state: g.state, pbpFinal,
    arena: first?.arena || '', att: first?.attendance || null,
    periods, team: { home: stat('home', 0), away: stat('away', 0) },
    goals: goals.sort(byTime), pens: pens.sort(byTime), shots, box, gk, ev: otherEvents(list),
  };
}

// The feed's shots on goal are right when each team's shots minus goals equals the other goalie's saves
const sogOk = (d) => ['home', 'away'].every((side) => {
  const me = d.team?.[side] || {}, them = d.team?.[side === 'home' ? 'away' : 'home'] || {};
  return me.SOG > me.G && them.Saves === me.SOG - me.G;
});
// Cached games keep the player ids from when they were fetched: players who didn't match then get another try
const rematch = (d) => {
  const fix = (r, side) => { if (r && !r.id && r.name) r.id = idFor(r.name, d[side], r.num); };
  for (const side of ['home', 'away']) { for (const r of d.box?.[side] || []) fix(r, side); for (const r of d.gk?.[side] || []) fix(r, side); }
  for (const x of d.goals || []) for (const k of ['scorer', 'a1', 'a2']) fix(x[k], x.team);
  for (const x of d.pens || []) fix(x.player, x.team);
};
const gameDetails = {};
const toFetch = [], toUpgrade = [];
for (const g of cur.games) {
  const file = `cache/games/${g.id}.json`;
  // A finished game can't end level (overtime and shootouts decide it): the schedule's result is wrong, so fetch again
  const badResult = isFinal(g) && g.hs === g.as;
  if (isFinal(g) && !badResult && existsSync(file) && readJson(file).v >= 2) {
    const d = readJson(file); // older cached games may still say "shootout"
    for (const k of ['goals', 'pens', 'shots']) d[k] = d[k].map((x) => ({ ...x, p: periodNo(x.p) })).sort((a, b) => a.p - b.p || String(a.t).localeCompare(String(b.t)));
    rematch(d);
    gameDetails[g.id] = d;
    if (d.v < 3) toUpgrade.push(g);
  }
  else if (g.state !== 'pre-game') toFetch.push(g); // finished but not cached yet, or live
}
let gameFails = 0;
// Games cached before version 3 only need the play-by-play again
await inBatches(toUpgrade, 6, async (g) => {
  try {
    const pbp = await get(`/gameday/play-by-play/${g.id}`), d = gameDetails[g.id], teamOf = { home: g.home, away: g.away };
    if (!Array.isArray(pbp) || !pbp.length) return;
    for (const e of pbp) {
      const goal = e.type === 'goal' && d.goals.find((x) => x.score[0] === e.homeGoals && x.score[1] === e.awayGoals);
      if (goal) goal.on = onIce(e, teamOf);
    }
    d.ev = otherEvents(pbp); d.v = 3;
    writeJson(`cache/games/${g.id}.json`, d);
  } catch (e) { console.warn('game upgrade failed', g.id, e.message); }
});
// shl.se corrects goals, assists and plus/minus for days after a game. When a player's games don't add up to the season's total, the
// games are fetched again, unless the copy was taken two weeks after the game (no more corrections then) or less than a day ago.
const DAY = 864e5, startOf = (g) => Date.parse(g.start.replace(' ', 'T'));
const sums = new Map(), corrected = new Set();
for (const d of Object.values(gameDetails)) for (const r of [...(d.box?.home || []), ...(d.box?.away || [])]) if (r.id) {
  const s = sums.get(r.id) || { g: 0, a: 0, pm: 0, games: [] };
  s.g += r.g || 0; s.a += r.a || 0; s.pm += r.pm || 0; s.games.push(d); sums.set(r.id, s);
}
for (const p of cur.skaters) {
  const s = sums.get(p.id);
  if (!s || (s.g === p.g && s.a === p.a && s.pm === p.pm)) continue;
  for (const d of s.games) if (!d.at || (Date.parse(d.at) < startOf(d) + 14 * DAY && Date.now() - Date.parse(d.at) > DAY)) corrected.add(d.id);
}
toFetch.push(...cur.games.filter((g) => corrected.has(g.id) && isFinal(g)));
await inBatches(toFetch, 6, async (g) => {
  try {
    const d = await fetchGame(g);
    gameDetails[g.id] = d;
    // Cache once the official shot numbers are consistent (the feed sometimes fixes them a while after the game)
    if (isFinal(g) && (sogOk(d) || Date.now() - Date.parse(g.start.replace(' ', 'T') + '+02:00') > 2 * 864e5)) writeJson(`cache/games/${g.id}.json`, d);
  } catch (e) { gameFails++; console.warn('game failed', g.id, e.message); }
});

// SHL's schedule sometimes lists a finished game as 0–0 (or another level score, which can't happen): take the
// result from the game's own play-by-play instead, for the standings model, the game pages and the cached copy
const fixedResults = [];
for (const g of cur.games) {
  if (!isFinal(g) || g.hs !== g.as) continue; // the schedule's own (non-level) result stands
  const d = gameDetails[g.id], f = d?.pbpFinal;
  if (!f || typeof f.hs !== 'number' || f.hs === f.as) continue;
  Object.assign(g, { hs: f.hs, as: f.as, ot: !!(f.ot || f.so), so: !!f.so });
  Object.assign(d, { hs: f.hs, as: f.as, ot: g.ot, so: g.so });
  writeJson(`cache/games/${g.id}.json`, d);
  fixedResults.push(`${g.home}-${g.away} ${f.hs}-${f.as}`);
}
if (fixedResults.length) console.log(`Results corrected from play-by-play (schedule said level): ${fixedResults.join(', ')}`);

// Each goalie's time in the game, for the goals-against average
for (const d of Object.values(gameDetails)) {
  const toi = goalieSeconds([...(d.ev || []), ...(d.goals || [])], isFinal(d));
  for (const side of ['home', 'away']) for (const r of d.gk?.[side] || []) if (r.soga > 0) r.toi = toi[goalieKey(side, r.name)];
}

// The feed's "SOG" (shots on goal) field actually counts goals, so shots on goal are counted from the
// play-by-play instead: shots on goal (goalSection > 0) plus goals, per period and in total. Saves follow from them.
for (const d of Object.values(gameDetails)) {
  if (sogOk(d)) continue; // the feed's own numbers are the official ones
  const sog = (side, p) => d.shots.filter((x) => x.team === side && x.p < 5 && (p == null || x.p === p)).length
    + d.goals.filter((x) => x.team === side && x.p < 5 && (p == null || x.p === p)).length; // SHL counts empty-net goals as shots on goal too
  for (const side of ['home', 'away']) d.team[side] = { ...d.team[side], SOG: sog(side) };
  for (const side of ['home', 'away']) {
    const other = side === 'home' ? 'away' : 'home';
    d.team[side].Saves = d.team[other].SOG - d.goals.filter((x) => x.team === other && x.p < 5).length;
  }
  d.periods = d.periods.map((p) => (p.p < 5 ? { ...p, hs: sog('home', p.p), as: sog('away', p.p) } : p));
}

// ---------- highlight videos ----------
// The SHL publishes a highlights package and one clip per goal on its Staylive channel.
// We store ids and thumbnails and embed the official player; no video is copied.
// Clips appear a while after the final horn, so games under three days old without a
// highlights package are checked again on later runs.
const videos = {};
let vidFails = 0;
const gameTime = (g) => Date.parse(g.start.replace(' ', 'T') + '+02:00');
await inBatches(cur.games.filter(isFinal), 4, async (g) => {
  const file = `cache/videos/${g.id}.json`;
  const cached = readJson(file, null);
  if (cached && (cached.hl || Date.now() - gameTime(g) > 3 * 864e5)) { videos[g.id] = cached; return; }
  try {
    const r = await get(`/media/videos-for-game?gameUuid=${g.id}`);
    const items = (r.items || []).filter((v) => !v.locked).map((v) => ({
      id: v.id, name: v.name || '', desc: v.description || '', tags: v.tags || [],
      thumb: v.thumbnail || v.renderedMedia?.url || '', embed: v.renderedMedia?.videourl || '',
      dur: (v.duration?.h || 0) * 3600 + (v.duration?.m || 0) * 60 + (v.duration?.s || 0),
    }));
    const hl = items.find((v) => v.tags.includes('custom.highlights')) || null;
    const clips = items.filter((v) => v.tags.some((t) => t.startsWith('goal.')));
    videos[g.id] = { hl, clips };
    writeJson(file, videos[g.id]);
  } catch (e) { vidFails++; if (cached) videos[g.id] = cached; }
});
const clipOf = (d, goal) => videos[d.id]?.clips.find((c) => c.tags.includes(`goal.${goal.score[0]}-${goal.score[1]}`));
const slimClip = (c) => c && { id: c.id, thumb: c.thumb, embed: c.embed, dur: c.dur };

// ---------- shot data and xG (Avancerat page) ----------
// Every shot on goal from this season and last season, with shooter, goalie and context.
// Finished games never change, so each is fetched once and cached in cache/shots/.
const shotGames = {}; // game id → { season, home, away, start, shots }
let shotFails = 0, strAgree = 0, strChecked = 0;
const shotTodo = [];
for (const s of [cur, prev]) for (const g of s.games.filter(isFinal)) {
  const file = `cache/shots/${g.id}.json`;
  const cached = readJson(file, null);
  // This season's games also need the missed and blocked attempts (shot attempts / Corsi on Nexus)
  if (cached?.v === 2 && (s !== cur || cached.attempts)) shotGames[g.id] = { ...cached, season: s.label };
  else shotTodo.push([s, g]);
}
await inBatches(shotTodo, 4, async ([s, g]) => {
  try {
    const { shots, attempts, strengthCheck } = processShots(await get(`/gameday/play-by-play/${g.id}`));
    const entry = { v: 2, home: g.home, away: g.away, start: g.start, shots, attempts, strengthCheck };
    writeJson(`cache/shots/${g.id}.json`, entry);
    shotGames[g.id] = { ...entry, season: s.label };
  } catch (e) { shotFails++; }
});
for (const sg of Object.values(shotGames)) { strAgree += sg.strengthCheck?.[0] || 0; strChecked += sg.strengthCheck?.[1] || 0; }
// Older cached games marked some saved shots as empty-net when the goalie feed had gaps; a saved shot always had a goalie in net
// Shootout attempts are not shots in the game; older cached games kept them with the period "shootout"
for (const sg of Object.values(shotGames)) sg.shots = sg.shots.filter((sh) => typeof sh.p === 'number' && sh.p < 5);
let enFixed = 0;
for (const sg of Object.values(shotGames)) for (const sh of sg.shots) if (!sh.g && sh.en) { sh.en = 0; enFixed++; }
const allShots = Object.values(shotGames).flatMap((sg) => sg.shots);
const xgModel = trainXG(allShots);

// Current-season aggregates for players, goalies and teams
const edgeIds = [], edgeIdx = new Map();
const idIndex = (id) => { if (!edgeIdx.has(id)) { edgeIdx.set(id, edgeIds.length); edgeIds.push(id); } return edgeIdx.get(id); };
const eSk = {}, eGk = {}, eTeam = {}, eShots = [];
const gameXg = {}; // game id → [xG home, xG away, dangerous chances home, away, shots home, away]
const eGames = [], eGameIdx = new Map(), eClips = [];
const xgByClip = {}; // goal video id → [xG, empty net] for the Media page
const gameIndex = (gid, sg) => { if (!eGameIdx.has(gid)) { eGameIdx.set(gid, eGames.length); eGames.push([gid, sg.home, sg.away, sg.start.slice(0, 10)]); } return eGameIdx.get(gid); };
const league = { sa: 0, ga: 0, xga: 0, hd: [0, 0], md: [0, 0], ld: [0, 0] };
for (const [gid, sg] of Object.entries(shotGames)) {
  if (sg.season !== cur.label) continue;
  for (const code of [sg.home, sg.away]) (eTeam[code] ??= { gp: 0, sf: 0, gf: 0, xgf: 0, sa: 0, ga: 0, xga: 0, hdf: 0, hda: 0, mf: 0, bf: 0, ma: 0, ba: 0 }).gp++;
  // Missed and blocked attempts: for the shooting team, against the other; and each shooter's own attempts
  for (const at of sg.attempts || []) {
    if (typeof at.p !== 'number' || at.p >= 5) continue;
    const team = sg[at.side], opp = at.side === 'home' ? sg.away : sg.home;
    if (at.k === 'miss') { eTeam[team].mf++; eTeam[opp].ma++; } else { eTeam[team].bf++; eTeam[opp].ba++; }
    const shooter = at.shooter ? refFor(at.shooter, team, at.num).id : null;
    if (shooter) { const P = (eSk[shooter] ??= { sog: 0, g: 0, xg: 0, hd: 0, hdg: 0, dist: 0, long: 0, att: 0 }); P.att = (P.att || 0) + 1; }
  }
  for (const sh of sg.shots) {
    if (sh.p >= 5 || sh.ps) continue;
    const team = sg[sh.side], opp = sh.side === 'home' ? sg.away : sg.home;
    const xg = xgModel.predict(sh), zone = zoneOf(xg);
    const shooter = sh.shooter ? refFor(sh.shooter, team, sh.num).id : null;
    // When the feed doesn't say who was in net, credit the goalie who faced most of that team's shots
    const mainGoalie = () => [...(gameDetails[gid]?.gk?.[sh.side === 'home' ? 'away' : 'home'] || [])].sort((a, b) => b.soga - a.soga)[0]?.id || null;
    const goalieId = sh.en ? null : sh.goalie ? refFor(sh.goalie, opp).id : mainGoalie();
    const T = eTeam[team], O = eTeam[opp];
    const GX = (gameXg[gid] ??= [0, 0, 0, 0, 0, 0]), hi = sh.side === 'home' ? 0 : 1;
    GX[hi] += xg; GX[hi + 4]++; if (zone === 'hd') GX[hi + 2]++;
    T.sf++; T.gf += sh.g; T.xgf += xg; O.sa++; O.ga += sh.g; O.xga += xg;
    if (zone === 'hd') { T.hdf++; O.hda++; }
    if (shooter) {
      const P = (eSk[shooter] ??= { sog: 0, g: 0, xg: 0, hd: 0, hdg: 0, dist: 0, long: 0 });
      P.sog++; P.g += sh.g; P.xg += xg; P.dist += sh.d;
      if (zone === 'hd') { P.hd++; P.hdg += sh.g; }
      if (sh.g && !sh.en && sh.x <= 190) P.long = Math.max(P.long, sh.d);
    }
    if (!sh.en) { // goalie numbers only count shots with a goalie in net
      league.sa++; league.ga += sh.g; league.xga += xg; league[zone][0]++; league[zone][1] += sh.g;
      if (goalieId) {
        const G = (eGk[goalieId] ??= { sa: 0, ga: 0, xga: 0, hd: [0, 0], md: [0, 0], ld: [0, 0] });
        G.sa++; G.ga += sh.g; G.xga += xg; G[zone][0]++; G[zone][1] += sh.g;
      }
    }
    // Compact shot list for the shot maps: shooter, goalie, x, y, goal, xG in thousandths, shooting team, empty net,
    // game state (0 even, 1 powerplay, 2 shorthanded), game, goal video (index into edge.clips, -1 if none)
    let clip = -1;
    if (sh.g) {
      const d = gameDetails[gid], goal = d?.goals.find((x) => x.p === sh.p && (x.p - 1) * 1200 + toSec(x.t) === sh.s);
      const c = goal && slimClip(clipOf(d, goal));
      if (c) { clip = eClips.length; eClips.push([c.embed, c.thumb]); xgByClip[c.id] = [Math.round(xg * 1000) / 1000, sh.en ? 1 : 0]; }
    }
    eShots.push([shooter ? idIndex(shooter) : -1, goalieId ? idIndex(goalieId) : -1, sh.x, sh.y, sh.g, Math.round(xg * 1000), team, sh.en,
      sh.str === 'PP' ? 1 : sh.str === 'SH' ? 2 : 0, gameIndex(gid, sg), clip]);
  }
}
const r3 = (x) => Math.round(x * 1000) / 1000;
const edge = {
  updated: new Date().toISOString(), season: cur.label,
  model: { ...xgModel.report, coef: xgModel.coef, zones: { hd: 0.15, md: 0.07 }, trainedOn: [cur.label, prev.label] },
  league: { ...league, xga: r3(league.xga) },
  ids: edgeIds,
  // skaters: [shots on goal, goals, xG, dangerous shots, dangerous goals, average distance, longest goal, missed + blocked attempts]
  skaters: Object.fromEntries(Object.entries(eSk).map(([id, P]) => [id, [P.sog, P.g, r3(P.xg), P.hd, P.hdg, P.sog ? r3(P.dist / P.sog) : 0, r3(P.long), P.att || 0]])),
  goalies: Object.fromEntries(Object.entries(eGk).map(([id, G]) => [id, [G.sa, G.ga, r3(G.xga), ...G.hd, ...G.md, ...G.ld]])),
  // teams: [games, shots, goals, xG, shots against, goals against, xG against, dangerous for, dangerous against, missed for, blocked for, missed against, blocked against]
  teams: Object.fromEntries(Object.entries(eTeam).map(([c, T]) => [c, [T.gp, T.sf, T.gf, r3(T.xgf), T.sa, T.ga, r3(T.xga), T.hdf, T.hda, T.mf, T.bf, T.ma, T.ba]])),
  shots: eShots,
  games: eGames,  // [id, home, away, date]
  clips: eClips,  // [embed, thumb]
};

// ---------- model ----------
const played = cur.games.filter(isFinal);
const prevPlayed = prev.games.filter(isFinal);
const model = buildRatings(prevPlayed, played, codes);
const remaining = cur.games.filter((g) => !isFinal(g));
// 40 000 seasons, so that splitting them by how a coming game ends still leaves thousands behind every number
const NEAR = Date.now() + 9 * 864e5;
const { teams: sim, stakes } = simulate(model, cur.standings, remaining, codes, 40000, remaining.filter((g) => gameTime(g) < NEAR).length);
const stakesOf = new Map(remaining.slice(0, stakes.length).map((g, i) => [g.id, stakes[i]]));
// Arenas: played games have theirs in the play-by-play; games in the next three weeks are looked up
// once via game-info (cached); anything further ahead uses the home team's usual arena.
const ARENA_CACHE = 'cache/arenas.json';
const arenaCache = readJson(ARENA_CACHE, {});
for (const d of Object.values(gameDetails)) if (d.arena) arenaCache[d.id] = d.arena;
const soon = Date.now() + 21 * 864e5;
await inBatches(cur.games.filter((g) => !isFinal(g) && !arenaCache[g.id] && gameTime(g) < soon), 4, async (g) => {
  try { const r = await get(`/sports-v2/game-info/${g.id}`); if (r?.gameInfo?.arenaName) arenaCache[g.id] = r.gameInfo.arenaName; } catch {}
});
writeJson(ARENA_CACHE, arenaCache);
const homeArena = {}; // most common known arena for each team's home games
for (const g of cur.games) {
  const a = arenaCache[g.id]; if (!a) continue;
  const m = (homeArena[g.home] ??= {}); m[a] = (m[a] || 0) + 1;
}
const usualArena = (code) => Object.entries(homeArena[code] || {}).sort((a, b) => b[1] - a[1])[0]?.[0];

const games = cur.games.map((g) => ({
  ...g,
  ph: isFinal(g) ? undefined : Math.round(winProb(model, g.home, g.away) * 1000) / 1000,
  st: stakesOf.get(g.id), // what is at stake: [home, away], each [win, overtime loss, loss], each [top 6, top 10, SHL-kval]
  hv: videos[g.id]?.hl || videos[g.id]?.clips.length ? 1 : undefined, // game has video
  arena: arenaCache[g.id] || usualArena(g.home) || undefined,
}));

// Odds history: one entry per day, updated only when new results have come in
const HISTORY = 'history/odds.json';
// This file is changed both here and by the scheduled run, so a commit can end up with git's conflict markers
// (<<<<<<< ... ======= ... >>>>>>>) in it. Then both versions are read and their days combined instead of failing.
const readHistory = () => {
  if (!existsSync(HISTORY)) return { days: {} };
  const text = readFileSync(HISTORY, 'utf8').replace(/^﻿/, '');
  if (!/^<{7} /m.test(text)) return JSON.parse(text);
  const sides = text.split(/^(?:<{7}|={7}|>{7}).*$/m).map((s) => s.trim()).filter((s) => s.startsWith('{'));
  const days = {};
  for (const s of sides) { try { Object.assign(days, JSON.parse(s).days); } catch { /* one side unreadable: keep the other */ } }
  console.log(`Odds history had conflict markers: combined ${sides.length} versions into ${Object.keys(days).length} days`);
  return { days };
};
const history = readHistory();
const lastDay = Object.keys(history.days).sort().pop();
if (!lastDay || history.days[lastDay].played !== played.length) {
  history.days[stockholmDate()] = {
    played: played.length,
    t: Object.fromEntries(codes.map((c) => [c, [sim[c].top6, sim[c].top10, sim[c].gold, sim[c].proj]])),
  };
  writeJson(HISTORY, history);
}

// Players not on a current roster (moved on, retired) resolve through the media service once, then stay cached
const HS_CACHE = 'cache/headshots.json';
const hsCache = readJson(HS_CACHE, {});
const mediaOf = {};
for (const s of [cur, prev]) for (const p of [...s.skaters, ...s.goalies]) if (p.ms) mediaOf[p.id] ??= p.ms;
const todo = [...new Set(Object.entries(mediaOf).filter(([id, ms]) => !headshots[id] && (!(ms in hsCache) || /[?&]w=[1-5]\d\d\b/.test(hsCache[ms]?.[1]))).map(([, ms]) => ms))];
let hsFails = 0;
await inBatches(todo, 6, async (ms) => {
  try {
    const r = await get(`/media/render?mediaString=${encodeURIComponent(ms)}&isCroppingEnabled=false`);
    const sm = pickSize(r.srcset, 100), lg = bigPhoto(r.srcset);
    hsCache[ms] = sm && lg ? [sm, lg] : null;
  } catch { hsFails++; }
});
writeJson(HS_CACHE, hsCache);
for (const [id, ms] of Object.entries(mediaOf)) if (!headshots[id] && hsCache[ms]) headshots[id] = hsCache[ms];

// ---------- SHL news ----------
// The 5 latest items from shl.se's news list: headline, the SHL's own short intro, image and date.
// The site links to the full article on shl.se instead of copying it. english.shl.se has the same articles with the same ids:
// `en` is what the site shows in English.
const NEWS_IMG_CACHE = 'cache/news-images.json';
const newsImgCache = readJson(NEWS_IMG_CACHE, {});
let news = [], shlArticles = [];
const articleOf = (a, host) => {
  const m = Array.isArray(a.mainMedia) ? a.mainMedia[0] : a.mainMedia;
  return {
    id: a.id, title: a.header.trim(), intro: (a.introRawText || a.intro || '').trim(), date: a.publishedAt,
    label: a.metadata?.label || '', ms: typeof m === 'string' ? m : m?.mediaString,
    url: a.externalUrl || `https://${host}/article/${a.id}/view`,
  };
};
try {
  const list = await get('/articles/site-news/list?page=0');
  shlArticles = (list?.data?.articleItems || []).filter((a) => a.header && !a.metadata?.isLocked).map((a) => articleOf(a, 'www.shl.se'));
  try {
    const r = await fetch('https://english.shl.se/api/articles/site-news/list?page=0', { headers: { 'user-agent': 'SHLstats (fan site data refresh)' } });
    if (!r.ok) throw new Error(r.status);
    const en = new Map(((await r.json())?.data?.articleItems || []).filter((a) => a.header && a.lang === 'en').map((a) => [a.id, articleOf(a, 'english.shl.se')]));
    for (const a of shlArticles) if (en.has(a.id)) { const { title, intro, url, label } = en.get(a.id); a.en = { title, intro, url, label: /\bJVM\b/.test(a.label) ? 'World Juniors' : label || a.label }; } // (they translate JVM as "Java Virtual Machine")
  } catch (e) { console.warn('English news failed', e.message); }
  news = shlArticles.slice(0, 5);
  await inBatches(news.filter((n) => n.ms && !(n.ms in newsImgCache)), 3, async (n) => {
    try {
      const r = await get(`/media/render?mediaString=${encodeURIComponent(n.ms)}&isCroppingEnabled=false`);
      newsImgCache[n.ms] = pickSize(r.srcset, 1200) || r.url || null;
    } catch { newsImgCache[n.ms] = null; }
  });
  writeJson(NEWS_IMG_CACHE, newsImgCache);
  news = news.map(({ ms, ...n }) => ({ ...n, img: (ms && newsImgCache[ms]) || null }));
} catch (e) { console.warn('news failed', e.message); }

// ---------- team news ----------
// Each club's own site runs on the same platform as shl.se and has the same news list. We take the
// latest first-team items (headline, intro, image, link to the club's site) and add SHL articles that
// name the team.
const CLUB_SITES = { BIF: 'www.brynas.se', DIF: 'www.difhockey.se', FBK: 'www.farjestadbk.se', FHC: 'www.frolundahockey.com', HV71: 'www.hv71.se',
  IFB: 'www.bjorkloven.com', LHC: 'www.lhc.eu', LHF: 'www.luleahockey.se', MIF: 'www.malmoredhawks.com', OHK: 'www.orebrohockey.se', RBK: 'www.roglebk.se',
  SAIK: 'www.skellefteaaik.se', TIK: 'www.timraik.se', VLH: 'www.vaxjolakers.se', LIF: 'www.leksandsif.se', MODO: 'www.modohockey.se' };
const NOT_FIRST_TEAM = /\b(U\d{2}|J\d{2}|akademi\w*|junior\w*|SDHL|dam\w*|flick\w*|pojk\w*|ungdom\w*|TV-pucken|hockeyskola\w*)\b/i;
const teamNews = {};
let clubFails = 0;
await inBatches(codes, 4, async (code) => {
  const host = CLUB_SITES[code];
  let club = [];
  if (host) {
    try {
      const r = await fetch(`https://${host}/api/articles/site-news/list?page=0`, { headers: { 'user-agent': 'SHLstats (fan site data refresh)' } });
      if (!r.ok) throw new Error(r.status);
      const list = await r.json();
      club = (list?.data?.articleItems || []).filter((a) => a.header && !a.metadata?.isLocked && !NOT_FIRST_TEAM.test(a.header))
        .map((a) => ({ ...articleOf(a, host), src: host.replace(/^www\./, '') }));
    } catch { clubFails++; }
  }
  const names = [cur.teams[code].short, cur.teams[code].name].filter((n) => n && n.length > 2);
  const mentions = shlArticles.filter((a) => names.some((n) => new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(`${a.title} ${a.intro}`)))
    .map((a) => ({ ...a, src: 'shl.se' }));
  teamNews[code] = [...club, ...mentions].sort((a, b) => b.date.localeCompare(a.date)).filter((a, i, all) => all.findIndex((x) => x.title === a.title) === i).slice(0, 6);
});
const cardKey = (ms) => `card|${ms}`; // smaller image for the team page's news cards
await inBatches(Object.values(teamNews).flat().filter((n) => n.ms && !(cardKey(n.ms) in newsImgCache)), 6, async (n) => {
  try {
    const r = await get(`/media/render?mediaString=${encodeURIComponent(n.ms)}&isCroppingEnabled=false`);
    newsImgCache[cardKey(n.ms)] = pickSize(r.srcset, 640) || r.url || null;
  } catch { newsImgCache[cardKey(n.ms)] = null; }
});
writeJson(NEWS_IMG_CACHE, newsImgCache);
for (const code in teamNews) teamNews[code] = teamNews[code].map(({ ms, id, label, ...n }) => ({ ...n, intro: n.intro.slice(0, 220), ...(n.en && { en: { title: n.en.title, intro: n.en.intro.slice(0, 220), url: n.en.url } }), img: (ms && newsImgCache[cardKey(ms)]) || null }));

// ---------- aggregates from game details ----------
const teamStats = Object.fromEntries(codes.map((c) => [c, { gp: 0, gf: 0, ga: 0, sog: 0, sa: 0, ppg: 0, ppo: 0, ppga: 0, pko: 0, shg: 0, fow: 0, fol: 0, hits: 0, blk: 0, pim: 0 }]));
const gamelogs = {}, goalieLogs = {}, teamLogs = {};
const lineups = {};
const detailsByDate = Object.values(gameDetails).filter((d) => isFinal(d)).sort((a, b) => a.start.localeCompare(b.start));
for (const d of detailsByDate) {
  for (const side of ['home', 'away']) {
    const other = side === 'home' ? 'away' : 'home';
    const code = d[side], opp = d[other], T = teamStats[code];
    const me = d.team[side] || {}, them = d.team[other] || {};
    if (T) {
      T.gp++; T.gf += side === 'home' ? d.hs : d.as; T.ga += side === 'home' ? d.as : d.hs;
      T.sog += me.SOG || 0; T.sa += them.SOG || 0; T.ppg += me.PPG || 0; T.ppo += me.NumPP || 0;
      T.ppga += me.PPGA || 0; T.pko += me.NumSH || 0; T.shg += me.SHG || 0;
      T.fow += me.FOW || 0; T.fol += them.FOW || 0; T.hits += me.Hits || 0; T.blk += me.BkS || 0; T.pim += me.PIM || 0;
      // Game by game for the team page: id, home?, goals for/against, xG for/against, powerplay goals/chances, PP goals against/times shorthanded
      const X = gameXg[d.id], i = side === 'home' ? 0 : 1;
      (teamLogs[code] ??= []).push([d.id, i ? 0 : 1, side === 'home' ? d.hs : d.as, side === 'home' ? d.as : d.hs,
        X ? r3(X[i]) : null, X ? r3(X[1 - i]) : null, me.PPG || 0, me.NumPP || 0, me.PPGA || 0, me.NumSH || 0]);
    }
    const won = side === 'home' ? d.hs > d.as : d.as > d.hs;
    for (const r of d.box[side] || []) if (r.id) (gamelogs[r.id] ??= []).push([d.id, code, opp, side === 'home' ? 1 : 0, r.g, r.a, r.pm, r.toi, r.sog, r.pim, r.hits, r.blk]);
    for (const r of d.gk[side] || []) if (r.id && r.soga > 0) (goalieLogs[r.id] ??= []).push([d.id, code, opp, side === 'home' ? 1 : 0, r.ga, r.soga, r.svs, won ? 1 : 0, r.toi || 0]);
    // The most recent game's line combinations become the projected lineup
    const lineRef = (r) => ({ id: r.id, name: r.name, num: r.num, pos: r.pos });
    const F = {}, D = {};
    for (const r of d.box[side] || []) {
      if (!r.line) continue;
      if (['LD', 'RD', 'D'].includes(r.pos)) (D[r.line] ??= []).push(lineRef(r));
      else (F[r.line] ??= []).push(lineRef(r));
    }
    const order = { LW: 0, CE: 1, C: 1, RW: 2, F: 1, LD: 0, RD: 1, D: 0 };
    for (const grp of [F, D]) for (const k in grp) grp[k].sort((a, b) => (order[a.pos] ?? 1) - (order[b.pos] ?? 1));
    const G = [...(d.gk[side] || [])].sort((a, b) => (b.soga > 0) - (a.soga > 0) || a.line - b.line).map((r) => ({ id: r.id, name: r.name, num: r.num, pos: 'GK' }));
    lineups[code] = { gid: d.id, date: d.start.slice(0, 10), opp, F, D, G };
  }
}

// ---------- why players are missing ----------
// Everyone in a squad who was not in the team's latest line-up, with the reason and the time when somebody has said so (absence.mjs).
// Articles are read once; the cache keeps those of the last two months that mention an injury, a suspension or the World Juniors.
const out = {};
{
  const ART_CACHE = 'cache/absences.json', now = new Date(), today = now.toISOString().slice(0, 10), cut = new Date(now - 60 * 864e5).toISOString().slice(0, 10);
  const page = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'SHLstats (fan site data refresh)' } }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
  const cached = readJson(ART_CACHE, { read: {}, articles: [] }), read = Object.fromEntries(Object.entries(cached.read).filter(([, d]) => d >= cut));
  const todoArt = [];
  let artFails = 0;
  await inBatches([['SHL', 'www.shl.se'], ...codes.filter((c) => CLUB_SITES[c]).map((c) => [c, CLUB_SITES[c]])], 5, async ([code, host]) => {
    try {
      for (let p = 0; p < 8; p++) {
        const items = (await (await page(`https://${host}/api/articles/site-news/list?page=${p}`)).json())?.data?.articleItems || [];
        const fresh = items.filter((a) => a.header && !a.metadata?.isLocked && a.publishedAt >= cut && !read[`${code}|${a.id}`]);
        todoArt.push(...fresh.filter((a) => !NOT_FIRST_TEAM.test(a.header)).map((a) => ({ code, id: a.id, title: a.header.trim(), date: a.publishedAt, url: `https://${host}/article/${a.id}/view` })));
        if (!items.length || !fresh.length || items.some((a) => a.publishedAt < cut)) break; // the rest is read already, or too old
      }
    } catch { artFails++; }
  });
  const articles = cached.articles.filter((a) => a.date >= cut);
  await inBatches(todoArt, 10, async (a) => {
    try {
      const text = articleText(await (await page(a.url)).text());
      read[`${a.code}|${a.id}`] = a.date.slice(0, 10);
      if (KEYWORDS.test(text)) articles.push({ ...a, text });
    } catch { artFails++; }
  });
  articles.sort((a, b) => b.date.localeCompare(a.date));
  writeJson(ART_CACHE, { read, articles });

  // The World Juniors run from Christmas to the first days of January
  let atJuniors = () => false, juniorsEnd = '';
  const y = now.getUTCFullYear() + (now.getUTCMonth() > 6 ? 1 : 0);
  if (today >= `${y - 1}-12-08` && today <= `${y}-01-07`) {
    const wiki = async (title) => (await page(`https://en.wikipedia.org/w/index.php?action=raw&title=${encodeURIComponent(title)}`)).text();
    try {
      const [squads, about] = await Promise.all([wiki(`${y} World Junior Ice Hockey Championships rosters`), wiki(`${y} World Junior Ice Hockey Championships`)]);
      atJuniors = juniorSquad(squads);
      const end = about.match(/\|\s*dates?\s*=.*?January\s*(?:&nbsp;)?(\d+)/i);
      juniorsEnd = `${y}-01-${(end?.[1] || '5').padStart(2, '0')}`;
    } catch (e) { console.warn('World Juniors squads failed', e.message); }
  }
  let bans = [];
  try { bans = suspensions(await (await page('https://www.shl.se/disciplinarenden')).text(), Object.values(rosters).flat().map((p) => p.name)); } catch (e) { console.warn('suspensions failed', e.message); }

  const seen = {}; // the last game each player was dressed for
  for (const d of detailsByDate) for (const side of ['home', 'away']) for (const r of [...(d.box[side] || []), ...(d.gk[side] || [])]) if (r.id) seen[r.id] = d.start;
  const after = (a, start) => !start || Date.parse(a.date.replace(' ', 'T')) > Date.parse(start.replace(' ', 'T')) + 2 * 36e5;
  const born = Object.fromEntries([...cur.skaters, ...cur.goalies].map((p) => [p.id, Number((p.born || '').slice(0, 4))]));
  for (const [code, L] of Object.entries(lineups)) {
    const on = new Set([...Object.values(L.F).flat(), ...Object.values(L.D).flat(), ...L.G].map((p) => p.id));
    for (const p of rosters[code] || []) {
      if (on.has(p.id)) continue;
      const ban = bans.find((b) => b.name === p.name);
      if (juniorsEnd >= today && !(born[p.id] < y - 20) && atJuniors(p.name)) out[p.id] = shown.juniors(juniorsEnd);
      else if (ban && ban.until >= today) out[p.id] = shown.ban(ban.until);
      else {
        const why = reasonFor(p, rosters[code], articles.filter((a) => (a.code === code || a.code === 'SHL') && after(a, seen[p.id])), today);
        if (why && why.why !== 'jvm' && why.why !== 'avstängd') out[p.id] = shown.injury(why);
        else if (ban && ban.until >= L.date) out[p.id] = { back: 1 }; // served since the team's latest game: not missing any more
      }
    }
  }
  console.log(`Absences: ${Object.values(out).filter((o) => o.r).length} explained, ${todoArt.length} new articles read (${artFails} failed), ${articles.length} kept`);
}

// Form: a skater's last five games as [goals, assists, Game Score per game] (the weights of gameScore in web/src/lib/stats.ts).
// Only players who took part in one of their team's two latest games
const form = {};
for (const [id, log] of Object.entries(gamelogs)) {
  const last = log.slice(-5), code = last[last.length - 1][1];
  if (last.length < 5 || !(teamLogs[code] || []).slice(-2).some((t) => t[0] === last[4][0])) continue;
  const t = (k) => last.reduce((s, r) => s + (r[k] || 0), 0);
  form[id] = [t(4), t(5), Math.round((0.75 * t(4) + 0.62 * t(5) + 0.075 * t(8) + 0.05 * t(11) + 0.15 * t(6) - 0.075 * t(9)) / 5 * 100) / 100];
}

// ---------- career rows across the loaded seasons ----------
const career = {}, goalieCareer = {};
// Older seasons often lack player IDs; match those rows to the player's ID by name and birth date
const idByNameBorn = new Map();
for (const s of ALL_SEASONS) for (const p of [...s.skaters, ...s.goalies]) if (p.id && p.born) idByNameBorn.set(`${norm(p.name)}|${p.born}`, p.id);
const pidOf = (p) => p.id || (p.born ? idByNameBorn.get(`${norm(p.name)}|${p.born}`) : null) || null;
for (const s of ALL_SEASONS) {
  for (const p of s.skaters) { const id = pidOf(p); if (id) (career[id] ??= []).push([s.label, p.team, p.gp, p.g, p.a, p.pts, p.pm, p.pim, p.sog, p.toi, p.ppg]); }
  for (const p of s.goalies) { const id = pidOf(p); if (id) (goalieCareer[id] ??= []).push([s.label, p.team, p.gpi, p.sv, p.ga, p.svp, p.gaa, p.so, p.w_, p.l, Math.round(p.mins)]); }
}
// Bio for everyone in the loaded seasons (newest season wins)
const bios = {};
for (const s of [...ALL_SEASONS].reverse()) for (const p of [...s.skaters, ...s.goalies]) {
  const id = pidOf(p); if (!id) continue;
  bios[id] = { name: p.name, num: p.num, pos: p.pos, born: p.born, nat: p.nat, team: p.team, h: p.h, w: p.w, last: s.label };
}

// ---------- goal clip index ----------
const goalClips = {}; // player id → [[gameId, clipId, thumb, embed, date, opponent]]
const allClips = [];
// The goal that decided the game: the winner's goal that put them one ahead of the loser's final total
const gwgOf = (d) => {
  if (d.so || d.hs === d.as) return null;
  const win = d.hs > d.as ? 'home' : 'away', l = Math.min(d.hs, d.as); let n = 0;
  for (const x of d.goals) if (x.p < 5 && x.team === win && ++n === l + 1) return x;
  return null;
};
for (const d of detailsByDate) {
  for (const x of d.goals) {
    const c = clipOf(d, x);
    if (!c) continue;
    const team = d[x.team], opp = x.team === 'home' ? d.away : d.home;
    allClips.push({ gid: d.id, date: d.start, p: x.p, t: x.t, team, opp, score: x.score, scorer: x.scorer, str: x.str, gwg: gwgOf(d) === x ? 1 : 0, ...slimClip(c) });
    if (x.scorer?.id) (goalClips[x.scorer.id] ??= []).push([d.id, c.id, c.thumb, c.embed, d.start.slice(0, 10), opp]);
  }
}
allClips.sort((a, b) => b.date.localeCompare(a.date) || b.p - a.p || b.t.localeCompare(a.t));
const highlights = detailsByDate.filter((d) => videos[d.id]?.hl).reverse().slice(0, 12)
  .map((d) => ({ gid: d.id, date: d.start, home: d.home, away: d.away, hs: d.hs, as: d.as, ...slimClip(videos[d.id].hl) }));

// ---------- write site ----------
const strip = (rows) => rows.map(({ ms, ...r }) => r);
// Juniors as shl.se counts them: its stats pages' "Junior" age group (the API's status=Junior), so the site lists the
// same players. If that request fails, the same rule by birth year: at most 20 in the year the season ends.
const juniorsOf = async (s) => {
  const ids = new Set();
  for (const mod of ['players_summary', 'goalkeepers_summary']) {
    try {
      const [r] = await get(`/statistics-v2/stats-info/${mod}?count=1000&ssgtUuid=${s.ssgt}&provider=statnet&state=${s.state}&moduleType=summary&status=Junior`);
      for (const x of r?.stats ?? []) if (x.info?.uuid) ids.add(x.info.uuid);
    } catch (e) { console.warn('juniors failed', s.label, mod, e.message); }
  }
  if (!ids.size) for (const p of [...s.skaters, ...s.goalies]) if (p.born && Number(p.born.slice(0, 4)) >= Number(s.code) + 1 - 20) ids.add(p.id);
  return ids;
};
const [curJr, prevJr] = [await juniorsOf(cur), await juniorsOf(prev)];
const markJuniors = (rows, ids) => rows.map((p) => (ids.has(p.id) ? { ...p, jr: 1 } : p));
const core = {
  updated: new Date().toISOString(),
  seasonOrder: SEASONS.map((s) => s.label),
  cur: cur.label, prev: prev.label,
  teams: Object.fromEntries(Object.entries({ ...Object.assign({}, ...SEASONS.slice(1).map((s) => s.teams)), ...cur.teams }).map(([c, t]) => [c, { code: c, name: t.name, logo: t.logo }])),
  currentTeams: codes,
  games, standings: cur.standings, sim, model,
  history: history.days,
  seasons: { [cur.label]: { skaters: markJuniors(strip(cur.skaters), curJr), goalies: markJuniors(strip(cur.goalies), curJr) }, [prev.label]: { skaters: markJuniors(strip(prev.skaters), prevJr), goalies: markJuniors(strip(prev.goalies), prevJr) } },
  teamStats, form, lineups, out, rosters, coaches, headshots,
  pastStandings: Object.fromEntries(SEASONS.map((s) => [s.label, s.standings])),
  pastGames: SEASONS.slice(1).flatMap((s) => s.games.filter(isFinal).map((g) => [s.label, g.start.slice(0, 10), g.home, g.away, g.hs, g.as, g.ot || g.so ? 1 : 0])),
  recentClips: allClips.slice(0, 16),
  highlights,
  news,
  // What the live relay needs to ask shl.se for today's games
  live: { season: cur.uuid, series: SERIES, type: REGULAR },
};
mkdirSync('site/data/games', { recursive: true });
writeJson('site/data/core.json', core);
writeJson('site/data/players.json', { bios, career, goalieCareer, gamelogs, goalieLogs, goalClips });
writeJson('site/data/edge.json', edge);
// ---------- playoffs (English Wikipedia's season pages) ----------
// shl.se's API has no playoff data for past seasons, so each season's bracket comes from its Wikipedia page
// ("1990–91 Elitserien season", "2015–16 SHL season"). Every team's furthest round becomes its playoff result:
// champion, final, semifinal, quarter-final or eighth-final (play in). Finished seasons are cached; the latest
// finished season is looked up again until it has a champion.
const PO_CACHE = 'cache/playoffs.json';
const poCache = readJson(PO_CACHE, {});
const PO_ROUND = ['Guld', 'Final', 'Semifinal', 'Kvartsfinal', 'Åttondelsfinal']; // by rounds from the final (0 = won it)
const tkey = (name) => {
  const n = String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/vastra\s*frolunda/.test(n)) return 'frolunda';
  if (/^aik\b/.test(n)) return 'aik'; // AIK, AIK IF, AIK Ishockey (not Skellefteå AIK)
  if (/vasteras/.test(n)) return 'vasteras'; // VIK Västerås HK, Västerås IK
  if (/redh?w?a?w?ks|^mif\b|malmo/.test(n)) return 'malmo'; // Malmö IF, Malmö Redhawks (and a misspelt MIF Redhwaks)
  return n.replace(/\b(if|bk|hc|ik|hk|sk|hf|aik|hockey|club)\b/g, ' ').replace(/[^a-z0-9]/g, '') || n.replace(/[^a-z0-9]/g, '');
};
const codeFor = (names, teams) => {
  // The season's team whose name shares the longest start with any of the bracket's names for it
  let best = null, bestLen = 2;
  for (const nm of names) {
    const k = tkey(nm);
    for (const [code, t] of Object.entries(teams)) {
      const c = tkey(t.name);
      const len = k.startsWith(c) || c.startsWith(k) ? Math.min(k.length, c.length) : 0;
      if (len > bestLen) { best = code; bestLen = len; }
    }
  }
  return best;
};
async function playoffsOf(s) {
  const y = Number(s.code), page = `${y}–${String((y + 1) % 100).padStart(2, '0')} ${y >= 2013 ? 'SHL' : 'Elitserien'} season`;
  const res = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&redirects=1&page=${encodeURIComponent(page)}`,
    { headers: { 'user-agent': 'SHLstats/1.0 (fan site data refresh; https://shlstats.net)' } });
  const text = (await res.json()).parse?.wikitext?.['*'];
  if (!text) return null;
  const at = text.search(/\{\{\s*[^|{}]*Bracket/i);
  if (at < 0) return { none: 1 }; // no playoffs that season (2019/20)
  let depth = 0, end = at;
  for (; end < text.length; end++) { if (text.startsWith('{{', end)) { depth++; end++; } else if (text.startsWith('}}', end)) { depth--; end++; if (!depth) break; } }
  const body = text.slice(at, end);
  const clean = (v) => v.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').replace(/'''?/g, '').trim();
  const val = (k) => { const m = body.match(new RegExp(`\\|\\s*${k}\\s*=([^\\n]*)`)); return m ? clean(m[1]) : '' }; // each parameter has its own line
  const names = (raw) => { const out = []; for (const m of raw.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) { out.push(m[1]); if (m[2]) out.push(m[2]); } if (!out.length && raw) out.push(raw); return out };
  const rounds = [...new Set([...body.matchAll(/RD(\d+)-team\d+/g)].map((m) => +m[1]))].sort((a, b) => a - b);
  if (!rounds.length) return null;
  const last = rounds[rounds.length - 1], result = {};
  for (const r of rounds) {
    for (let i = 1; ; i += 2) {
      const a = val(`RD${r}-team${i}`), b = val(`RD${r}-team${i + 1}`);
      if (!a && !b) break;
      const ca = codeFor(names(a), s.teams), cb = codeFor(names(b), s.teams);
      const sa = parseFloat(val(`RD${r}-score${i}`)) || 0, sb = parseFloat(val(`RD${r}-score${i + 1}`)) || 0;
      for (const [c, won] of [[ca, sa > sb], [cb, sb > sa]]) {
        if (!c) continue;
        const reach = last - r + (won && r === last ? 0 : 1); // rounds from the final it went out in (0 = champion)
        if (result[c] == null || reach < result[c]) result[c] = reach;
      }
    }
  }
  return { teams: result };
}
const finished = HIST_SEASONS.filter((s) => s.state === 'closed');
let poFails = 0;
for (const s of finished) {
  const have = poCache[s.label];
  if (have && (have.none || Object.values(have.teams || {}).includes(0))) continue; // complete
  try { const p = await playoffsOf(s); if (p) poCache[s.label] = p; } catch (e) { poFails++; }
}
writeJson(PO_CACHE, poCache);

// ---------- team logos as files of our own ----------
// The headers draw the club logo as outlines, which needs the logo's SVG code; the logo CDN sends no CORS headers, so
// the site can't read it from there. Each current team's SVG is kept in cache/logos and copied to site/data/logos,
// with scripts and event attributes removed.
mkdirSync('cache/logos', { recursive: true }); mkdirSync('site/data/logos', { recursive: true });
let logoFails = 0;
await inBatches(codes, 4, async (code) => {
  const url = cur.teams[code]?.logo, file = `cache/logos/${code}.svg`;
  if (!url || !/\.svg(\?|$)/i.test(url)) return;
  if (!existsSync(file)) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'SHLstats (fan site data refresh)' } });
      if (!res.ok) throw new Error(String(res.status));
      const svg = (await res.text()).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '');
      if (!/<svg[\s>]/i.test(svg)) throw new Error('not an svg');
      writeFileSync(file, svg);
    } catch (e) { logoFails++; return; }
  }
  writeFileSync(`site/data/logos/${code}.svg`, readFileSync(file, 'utf8'));
});
if (logoFails) console.warn('logos failed', logoFails);

// ---------- Swedish champions since 1922 (English Wikipedia's list) ----------
// SM-guld was played for long before Elitserien (Djurgården has 16 titles, ten of them before 1976), so every
// champion and runner-up comes from the list "List of Swedish ice hockey champions". Kept in cache/champions.json and
// looked up again each run (one request), so a new champion appears once the list has it.
const CH_CACHE = 'cache/champions.json';
let champions = readJson(CH_CACHE, []); // [year the season ended, winner names[], runner-up names[]]
try {
  const r = await fetch(`https://en.wikipedia.org/w/api.php?action=parse&format=json&prop=wikitext&redirects=1&page=${encodeURIComponent('List of Swedish ice hockey champions')}`,
    { headers: { 'user-agent': 'SHLstats/1.0 (fan site data refresh; https://shlstats.net)' } });
  const text = (await r.json()).parse?.wikitext?.['*'] || '';
  const table = text.split('{|')[1]?.split('|}')[0] || '';
  const linkNames = (cell) => { const out = []; for (const m of cell.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) { out.push(m[1]); if (m[2]) out.push(m[2]); } return out };
  const rows = [];
  for (const line of table.split('\n')) {
    if (!/^\|\s*\[\[/.test(line)) continue;
    // Footnotes name other clubs (2019/20: no playoffs, "Luleå HF won the regular season"), so they are dropped first
    const bare = line.replace(/\{\{(?:efn|refn|sfn|ref)[\s\S]*?\}\}/gi, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '');
    const [yc, wc = '', rc = ''] = bare.replace(/^\|/, '').split('||');
    const year = Number((yc.match(/(\d{4})\]\]/) || yc.match(/(\d{4})/) || [])[1]);
    if (year) rows.push([year, linkNames(wc), linkNames(rc)]);
  }
  if (rows.length > 50) { champions = rows; writeJson(CH_CACHE, champions); }
} catch (e) { console.warn('champions list failed', e.message); }

// ---------- club history (every SHL/Elitserien season, back to 1975/76) ----------
// Per current team: the table row of every season it played with its playoff result, that season's top scorer, the
// club's all-time points and goalie leaders over the seasons with player stats, and its record against every
// opponent. Codes are compared case-insensitively (the standings write "MoDo" where the schedule writes "MODO").
const same = (a, b) => String(fix(a)).toUpperCase() === String(fix(b)).toUpperCase();
const clubHistory = {}, histNames = {};
for (const s of HIST_SEASONS) for (const [c, t] of Object.entries(s.teams || {})) histNames[c.toUpperCase()] ??= t.name;
for (const code of codes) {
  const seasons = [], leaders = {}, goalies = {}, vs = {};
  for (const s of HIST_SEASONS) {
    const row = (s.standings || []).find((r) => same(r.code, code));
    const sk = s.skaters.filter((p) => same(p.team, code)), gk = s.goalies.filter((p) => same(p.team, code));
    if (row) {
      const top = [...sk].sort((a, b) => b.pts - a.pts || b.g - a.g)[0];
      const po = poCache[s.label]?.teams, poCode = po && Object.keys(po).find((c) => same(c, code));
      seasons.push([s.label, row.rank, row.gp, row.w, row.otw, row.otl, row.l, row.gf, row.ga, row.pts, (s.standings || []).length,
        top ? top.name : null, top ? pidOf(top) : null, top ? top.pts : null, poCode != null ? po[poCode] : null]);
    }
    for (const p of sk) { const id = pidOf(p) || `n:${norm(p.name)}`, e = (leaders[id] ??= { id: pidOf(p), name: p.name, gp: 0, g: 0, a: 0, pts: 0, n: 0 }); e.gp += p.gp || 0; e.g += p.g || 0; e.a += p.a || 0; e.pts += p.pts || 0; e.n++; }
    for (const p of gk) { const id = pidOf(p) || `n:${norm(p.name)}`, e = (goalies[id] ??= { id: pidOf(p), name: p.name, gp: 0, w: 0, so: 0, sv: 0, sa: 0, n: 0 }); e.gp += p.gpi || 0; e.w += p.w_ || 0; e.so += p.so || 0; e.sv += p.sv || 0; e.sa += (p.sv || 0) + (p.ga || 0); e.n++; }
    for (const g of s.games.filter(isFinal)) {
      const home = same(g.home, code), away = same(g.away, code);
      if (!home && !away) continue;
      const opp = (home ? g.away : g.home).toUpperCase(), us = home ? g.hs : g.as, them = home ? g.as : g.hs;
      const v = (vs[opp] ??= [0, 0, 0, 0, 0]); v[0]++; if (us > them) v[1]++; else v[2]++; v[3] += us; v[4] += them;
    }
  }
  // Every SM final the club played since 1922: [year, 0 = won (SM-guld) / 1 = lost, the other finalist]
  const titles = [];
  const shown = (names) => (names[1] || names[0] || '').replace(/\s*\(\d{4}[–-]\d{4}\)/, '') // the link's text, as the list shows it
  for (const [year, w, ru] of champions) { if (codeFor(w, cur.teams) === code) titles.push([year, 0, shown(ru)]); else if (codeFor(ru, cur.teams) === code) titles.push([year, 1, shown(w)]); }
  clubHistory[code] = {
    titles,
    seasons, // [label, rank, gp, w, otw, otl, l, gf, ga, pts, teams in the league, top scorer, id, points, playoff result: rounds from the final, 0 = champion, null = none], newest first
    leaders: Object.values(leaders).sort((a, b) => b.pts - a.pts).slice(0, 10).map((e) => [e.id, e.name, e.gp, e.g, e.a, e.pts, e.n]),
    goalies: Object.values(goalies).filter((e) => e.gp > 0).sort((a, b) => b.gp - a.gp).slice(0, 5).map((e) => [e.id, e.name, e.gp, e.w, e.so, e.sa ? Math.round((e.sv / e.sa) * 1000) / 10 : null, e.n]),
    vs: Object.entries(vs).filter(([o]) => !same(o, code)).map(([o, v]) => [o, ...v]).sort((a, b) => b[1] - a[1]), // [opp, gp, w, l, gf, ga]
  };
}
// ---------- forward lines and defence pairs ----------
// Per team: the trios and pairs listed as one line in at least two games: [ids, names, games as a line, goals for, goals against].
// The goals are those at even strength, with a goalie in net, when all of them were on the ice.
const lines = {};
for (const code of codes) {
  const found = { F: new Map(), D: new Map() }, goals = [];
  for (const d of detailsByDate) {
    const side = d.home === code ? 'home' : d.away === code ? 'away' : null;
    if (!side) continue;
    const by = {};
    for (const r of d.box[side] || []) if (r.line && r.id) (by[(['LD', 'RD', 'D'].includes(r.pos) ? 'D' : 'F') + r.line] ??= []).push(r);
    for (const [k, list] of Object.entries(by)) {
      if (list.length !== (k[0] === 'D' ? 2 : 3)) continue;
      const place = { LW: 0, LD: 0, CE: 1, C: 1, RW: 2, RD: 2 };
      const key = list.map((r) => r.id).sort().join(' '), e = found[k[0]].get(key) || { gp: 0 };
      e.gp++; e.list = [...list].sort((a, b) => (place[a.pos] ?? 1) - (place[b.pos] ?? 1)); // as they lined up the last time
      found[k[0]].set(key, e);
    }
    for (const x of d.goals) if (x.on && x.p < 5 && !x.en && !x.ps && x.str === 'EQ') goals.push(x.team === side ? [1, new Set(x.on[0])] : [0, new Set(x.on[1])]);
  }
  const rows = (m, n) => [...m.values()].filter((e) => e.gp > 1).map((e) => {
    const on = goals.filter(([, ids]) => e.list.every((r) => ids.has(r.id)));
    return [e.list.map((r) => r.id), e.list.map((r) => r.name), e.gp, on.filter((x) => x[0]).length, on.filter((x) => !x[0]).length];
  }).sort((a, b) => b[2] - a[2] || (b[3] - b[4]) - (a[3] - a[4])).slice(0, n);
  lines[code] = { F: rows(found.F, 10), D: rows(found.D, 8) };
}

// ---------- every meeting between two of today's teams since 1975/76 (regular season) ----------
// h2h/<A>-<B>.json with the codes in alphabetical order, newest first:
// [season, date, 1 when A played at home, A's goals, B's goals, 0 regulation / 1 overtime or shootout, game id (this season)]
mkdirSync('site/data/h2h', { recursive: true });
const meetings = {};
for (const s of HIST_SEASONS) for (const g of s.games.filter(isFinal)) {
  const h = codes.find((c) => same(c, g.home)), a = codes.find((c) => same(c, g.away));
  if (!h || !a || h === a || g.hs === g.as && s === cur) continue;
  const first = h < a;
  (meetings[first ? `${h}-${a}` : `${a}-${h}`] ??= []).push([s.label, g.start.slice(0, 10), first ? 1 : 0, first ? g.hs : g.as, first ? g.as : g.hs, g.ot || g.so ? 1 : 0, ...(s === cur ? [g.id] : [])]);
}
for (const [pair, list] of Object.entries(meetings)) writeJson(`site/data/h2h/${pair}.json`, list.sort((a, b) => b[1].localeCompare(a[1])));

writeJson('site/data/teams.json', { lines, logs: teamLogs, news: teamNews, history: clubHistory, names: histNames, poRounds: PO_ROUND });
// Media page (phones): goal videos from the last two weeks with their xG, and every highlights package this season
const mediaCut = Date.now() - 14 * 864e5;
writeJson('site/data/media.json', {
  clips: allClips.filter((c) => gameTime({ start: c.date }) > mediaCut).map((c) => ({ ...c, xg: xgByClip[c.id]?.[0] ?? null, en: xgByClip[c.id]?.[1] ?? 0 })),
  highlights: detailsByDate.filter((d) => videos[d.id]?.hl).reverse().map((d) => ({ gid: d.id, date: d.start, home: d.home, away: d.away, hs: d.hs, as: d.as, ...slimClip(videos[d.id].hl) })),
});
for (const d of Object.values(gameDetails)) {
  const v = videos[d.id], X = gameXg[d.id];
  writeJson(`site/data/games/${d.id}.json`, {
    ...d,
    xg: X ? X.map((x, i) => (i < 2 ? r3(x) : x)) : null,
    goals: d.goals.map(({ on, ...x }) => ({ ...x, clip: slimClip(clipOf(d, x)) || undefined })),
    hl: slimClip(v?.hl) || null,
  });
}
// The app itself (built from web/) next to the data, stamped with this build's version
assembleSite();

const rosterIds = new Set(Object.values(rosters).flat().map((p) => p.id));
const matched = cur.skaters.filter((p) => rosterIds.has(p.id)).length;
console.log([
  `Seasons: ${SEASONS.map((s) => `${s.label} (${s.state})`).join(', ')}; careers from ${ALL_SEASONS.length} seasons (${ALL_SEASONS[ALL_SEASONS.length - 1].label} onwards)`,
  `Games: ${games.length}, played ${played.length}, details ${Object.keys(gameDetails).length} (${toFetch.length} fetched, ${gameFails} failed)`,
  `Videos: ${Object.keys(videos).length} games, ${allClips.length} goal clips, ${highlights.length} highlight packages (${vidFails} failed)`,
  `Headshots: ${Object.keys(headshots).length} (${todo.length} looked up, ${hsFails} failed); roster ids matching stats: ${matched}/${cur.skaters.length}`,
  `Shots: ${allShots.length} from ${Object.keys(shotGames).length} games (${shotTodo.length} fetched, ${shotFails} failed); strength from penalty timeline matches ${strAgree}/${strChecked} official goal strengths`,
  `xG model: ${JSON.stringify(xgModel.report)} (${enFixed} saved shots no longer counted as empty-net)`,
  `xG weights: ${xgModel.coef.map((c) => `${c.name} ${c.weight}`).join(', ')}`,
  `Edge (${cur.label}): ${Object.keys(eSk).length} skaters, ${Object.keys(eGk).length} goalies, ${eShots.length} shots; unmatched shooters ${eShots.filter((s) => s[0] < 0).length}, unmatched goalies ${eShots.filter((s) => s[1] < 0 && !s[7]).length}`,
  `Team news: ${Object.entries(teamNews).map(([c, n]) => `${c} ${n.length}`).join(', ')} (${clubFails} club sites failed)`,
  `Games fetched again for corrections: ${corrected.size}`,
  `Meetings: ${Object.values(meetings).reduce((n, m) => n + m.length, 0)} between ${Object.keys(meetings).length} pairs; games upgraded ${toUpgrade.length}`,
  `Unmatched game players:${Object.values(gameDetails).flatMap((d) => [...d.box.home, ...d.box.away]).filter((r) => !r.id).length}`,
].join('\n'));
