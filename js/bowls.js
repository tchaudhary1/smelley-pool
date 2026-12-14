// The bowl pool: the commissioner's bowl odds sheet, entry forms and bowl matrix, and grading.
// Pure JS (browser + Node), no DOM. One dataset, "bowls", holds a season's pool:
//   { season, built, source, games: [game], tiebreakerGame, stages: [stage], picks: { name: entry },
//     official?: { winners: { no: teamNo }, file, updated } }
// game:  { no, points, bowl, round, fav_no, dog_no, fav, dog, spread, seed, lined, kickoff, league: 'CFB', espn }
// entry: { picks: { no: teamNo }, tiebreaker, updated }
// Rules (the commissioner's guidelines): pick a side in each bowl against the sheet's spread; game #N is
// worth N points; no confidence ranking; every spread ends in ½ (no pushes); a pick must be in before that
// game's scheduled kickoff or the game counts as a loss; the tiebreaker is total points in one game.
// Picks are team numbers: game N's teams are 2N-1 (the sheet's favorite) and 2N (the underdog).
import { parseOdds, findEvent, espnEvents } from './odds.js';
import { gameState, fmtHalf } from './live.js';

const MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
const SMALL = new Set(['to', 'of', 'the', 'and', 'a', 'in']);
export const titleCase = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()
  .replace(/[a-z][a-z']*/g, (w, i) => (i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)))
  .replace(/\bCfp\b/g, 'CFP');
// Sheet spellings that read oddly on screen ("Byu", "TX tech").
const TEAM_FIX = { byu: 'BYU', lsu: 'LSU', smu: 'SMU', usc: 'USC', ucla: 'UCLA', unlv: 'UNLV', mtsu: 'MTSU', uconn: 'UConn', 'tx tech': 'Texas Tech', tcu: 'TCU', ucf: 'UCF', utep: 'UTEP', utsa: 'UTSA' };
export const teamName = s => { const t = String(s || '').trim().replace(/\.$/, '').replace(/\s+/g, ' '); return TEAM_FIX[t.toLowerCase()] || t; };

// "Tuesday, December 15, 2026, 5:30 PM EST" -> ISO. Tolerates a missing or doubled year and "2:30PM".
// Eastern time: December and January are always standard time (UTC-5).
export function sheetKickoff(when, season) {
  const m = String(when || '').match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:,?\s*(\d{4}))?.*?(\d{1,2}):(\d{2})\s*([AP])M/i);
  if (!m) return null;
  const mon = MONTHS[m[1].toLowerCase()];
  const year = season ? (mon < 6 ? season + 1 : season) : +m[3];   // the season decides: Dec = season, Jan = season + 1
  let h = +m[4] % 12; if (/p/i.test(m[6])) h += 12;
  return new Date(Date.UTC(year, mon, +m[2], h + 5, +m[5])).toISOString();
}
const etYmd = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');

// ---------------------------------------------------------------- the odds sheet
// Returns { season, games, tiebreakerGame, stages, problems }. Games come out numbered by their place on
// the sheet (header N = game N); the header's own point value is checked against that.
export function parseBowlSheet(text) {
  const t = String(text || '').replace(/ /g, ' ').replace(/[‘’]/g, "'");
  const sm = t.match(/(20\d\d)\s*[-–]\s*20\d\d\s+College Football Bowl/i);
  const season = sm ? +sm[1] : null;
  const problems = [], games = [];
  let hdr = null;
  const flush = line => {
    const no = games.length + 1;
    const g = line != null ? parseOdds(line)[0] : null;
    // A playoff slot with only the seeded team named ("81.  Utah  ½  82."): not lined yet.
    const seed = g?.fav && !g.dog ? g.fav : !g && line != null ? (line.match(/^\s*\d{1,3}\.\s*([A-Za-z][A-Za-z.&' ()]*?)\s+\d*½/) || [])[1] : null;
    if (hdr.points !== no) problems.push(`#${no} ${titleCase(hdr.name)}: the sheet's heading says ${hdr.points} points; counted as ${no} (game #${no} is worth ${no})`);
    if (g && g.fav_no !== 2 * no - 1) problems.push(`#${no}: team numbers ${g.fav_no}/${g.dog_no} don't fit game ${no} (expected ${2 * no - 1}/${2 * no})`);
    const lined = !!(g && g.fav && g.dog && g.spread > 0);
    games.push({ no, points: no, bowl: hdr.name, when: hdr.when, kickoff: sheetKickoff(hdr.when, season),
      fav_no: 2 * no - 1, dog_no: 2 * no, fav: lined ? teamName(g.fav) : null, dog: lined ? teamName(g.dog) : null,
      spread: lined ? g.spread : null, seed: lined ? null : seed ? teamName(seed) : null, lined, home: null, league: 'CFB' });
    hdr = null;
  };
  for (const line of t.split(/\r?\n/)) {
    const h = line.match(/^\s*(\d{1,2})-POINT\s*(?:GAME)?\s*\(?\s*(.+?)\s*\)?\s*((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day.*)$/i);
    if (h) { if (hdr) flush(null); hdr = { points: +h[1], name: h[2].replace(/\)\s*$/, '').trim(), when: h[3].trim() }; continue; }
    if (hdr && /^\s*\d{1,3}\.\s/.test(line)) flush(line);
  }
  if (hdr) flush(null);
  for (const g of games) if (!g.kickoff) problems.push(`#${g.no}: couldn't read the date "${g.when}"`);
  // Playoff rounds, counted back from the title game: 2 semifinals, 4 quarterfinals, the rest first round.
  const cfp = games.filter(g => /CFP|PLAYOFF|CHAMPIONSHIP/i.test(g.bowl));
  const champ = cfp.findLast(g => /CHAMPIONSHIP/i.test(g.bowl));
  const rest = cfp.filter(g => g !== champ && (!champ || g.no < champ.no));
  rest.forEach((g, i) => { const fromEnd = rest.length - i; g.round = fromEnd <= 2 ? 'Semifinal' : fromEnd <= 6 ? 'Quarterfinal' : 'First round'; });
  if (champ) champ.round = 'Championship';
  for (const g of games) g.bowl = bowlLabel(g);
  const tb = t.match(/Tie\s*Breaker[^#]*#\s*(\d+)/i);
  return { season, games, tiebreakerGame: tb ? +tb[1] : null, stages: parseStages(t, season, games), problems };
}
function bowlLabel(g) {
  const raw = g.bowl.replace(/\bBOWL\s+BOWL\b/i, 'BOWL').replace(/\s+/g, ' ').trim();
  if (/^CFP\s+PLAYOFF(\s+BOWL)?$/i.test(raw)) return `CFP ${titleCase(g.round || 'Playoff')}`;
  if (/CHAMPIONSHIP/i.test(raw)) return 'CFP National Championship';
  return titleCase(raw.replace(/\s*CFP\s*PLAYOFF\s*$/i, '').replace(/\s+GAME$/i, ''));
}
// The deadline paragraphs: "...games 1-40 and tiebreaker must be submitted NLT Saturday, December 26, ..."
// and "The line for Games #41 - #44 will be emailed to you NLT December 23, ... deadline ... NLT Saturday, ...".
function parseStages(t, season, games) {
  const out = [];
  for (const para of t.split(/\n+/)) {
    if (!/NLT/i.test(para) || !/(deadline|submitted)/i.test(para)) continue;
    let from, to;
    const r = para.match(/games?\s*#?\s*(\d+)\s*[-–]\s*#?\s*(\d+)/i);
    if (r) [from, to] = [+r[1], +r[2]];
    else if (/championship/i.test(para)) { const c = games.find(g => g.round === 'Championship'); if (c) from = to = c.no; }
    if (!from) continue;
    const dates = [...para.matchAll(/NLT\s+((?:[A-Za-z]+,?\s+)?[A-Za-z]+\s+\d{1,2}(?:,?\s*\d{4})?(?:,?\s*at\s*\d{1,2}:\d{2}\s*[AP]M)?)/gi)].map(m => m[1]);
    const due = dates.at(-1), lines = dates.length > 1 ? dates[0] : null;
    const at = s => sheetKickoff(/\d:\d\d/.test(s) ? s : s + ' 12:00 PM', season);
    out.push({ from, to, tiebreaker: /tie\s*breaker/i.test(para.split(/NLT/i)[0]), due: due ? at(due) : null, linesBy: lines ? at(lines).slice(0, 10) : null });
  }
  return out.sort((a, b) => a.from - b.from);
}

// Match lined games to ESPN (by the sheet's date, ±1 day). Sets g.espn; returns the lined games it couldn't find.
export async function matchBowls(games, aliases, fetchJson) {
  const want = games.filter(g => g.lined && g.kickoff);
  const days = new Set(); for (const g of want) for (const k of [-1, 0, 1]) days.add(etYmd(new Date(Date.parse(g.kickoff) + k * 864e5).toISOString()));
  const ev = await espnEvents('CFB', [...days].sort(), fetchJson);
  const unmatched = [];
  for (const g of want) {
    const m = findEvent(ev, g.fav, g.dog, 'CFB', aliases);
    if (m) { delete m.typo; g.espn = m; } else { delete g.espn; unmatched.push(g); }
  }
  return { unmatched };
}

// An amended sheet (playoff lines filled in) against what's saved. Never touches picks.
// Returns { games (merged), newlyLined: [no], changed: [text], added: [no] }.
export function mergeBowlSheet(old, fresh) {
  const games = [], newlyLined = [], changed = [], added = [];
  for (const f of fresh.games) {
    const o = old.games.find(x => x.no === f.no);
    if (!o) { games.push(f); added.push(f.no); continue; }
    if (!o.lined && f.lined) { games.push({ ...f, espn: undefined }); newlyLined.push(f.no); continue; }
    if (o.lined && f.lined && (o.fav !== f.fav || o.dog !== f.dog || o.spread !== f.spread)) {
      changed.push(`#${f.no} ${f.bowl}: ${o.fav} −${fmtHalf(o.spread)} v ${o.dog} → ${f.fav} −${fmtHalf(f.spread)} v ${f.dog}`);
      games.push({ ...f, espn: o.fav === f.fav && o.dog === f.dog ? o.espn : undefined }); continue;
    }
    games.push({ ...o, seed: f.seed ?? o.seed, kickoff: f.kickoff || o.kickoff, when: f.when || o.when, round: f.round || o.round, bowl: f.bowl || o.bowl });
  }
  for (const o of old.games) if (!fresh.games.some(f => f.no === o.no)) games.push(o);
  games.sort((a, b) => a.no - b.no);
  return { games, newlyLined, changed, added };
}

// ---------------------------------------------------------------- entry forms and the bowl matrix
// rows: arrays from the first sheet (or the "Picks" sheet). Handles both layouts:
//  - the entry form: a numbered header row (1 ... 47, "T B"), the picks row under it, then "Name:  First Last"
//  - the commissioner's matrix: a "Winner" row of winning team numbers, the header row, then one row per
//    entry with the name before the picks.
// Returns { entries: [{ name, picks, tiebreaker, errors, warnings }], winners: { no: team } | null, fileErrors }.
const cellInt = v => { if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : Number(String(v).trim()); return Number.isInteger(n) ? n : NaN; };
export function parseBowlRows(rows, bowls, fileName = 'file', cleanName = s => String(s).trim()) {
  const nGames = bowls.games.length;
  // The header row: game numbers 1, 2, 3 … left to right (the matrix splits them into blocks with "Name"
  // and "SUB TOTAL" columns between, and repeats them later for its scoring block).
  const isHeader = r => { const seen = []; for (const c of r) { const n = cellInt(c); if (n >= 1 && n <= nGames && !seen.includes(n)) { if (seen.length && n < seen.at(-1)) break; seen.push(n); } }
    return seen.length >= Math.min(20, nGames) && seen.every((n, i) => n === i + 1); };   // a picks row (1, 4, 5 …) never runs 1, 2, 3
  const headers = rows.map((r, i) => (isHeader(r) ? i : -1)).filter(i => i >= 0);
  if (!headers.length) return { entries: [], winners: null, fileErrors: [`${fileName}: couldn't find the row of game numbers (1, 2, 3 …). Is this a bowl entry form or the bowl matrix?`] };
  const entries = [], fileErrors = []; let winners = null;
  const valid = (no, team) => team === 2 * no - 1 || team === 2 * no;
  const textCells = (r, upto) => r.slice(0, upto).map(c => String(c ?? '').trim()).filter(c => c && !/^name:?$/i.test(c) && Number.isNaN(Number(c)));
  for (let h = 0; h < headers.length; h++) {
    const hi = headers[h], hdr = rows[hi], end = h + 1 < headers.length ? headers[h + 1] : rows.length;
    const col = {}; hdr.forEach((c, i) => { const n = cellInt(c); if (n >= 1 && n <= nGames && !(n in col)) col[n] = i; });
    const tbCol = hdr.findIndex(c => /^(t\s*b|tie\s*break(er)?)$|\btb$/i.test(String(c).trim()));
    const firstCol = Math.min(...Object.values(col));
    const readPicks = r => { const p = {}, bad = []; for (const [no, i] of Object.entries(col)) { if (/^\s*[x\-–]?\s*$/i.test(String(r[i] ?? ''))) continue;   // "X": no pick
      const v = cellInt(r[i]); if (v == null) continue;
      if (Number.isNaN(v) || !valid(+no, v)) bad.push(`game ${no}: "${String(r[i]).slice(0, 8)}" isn't #${2 * no - 1} or #${2 * no}`); else p[no] = v; } return { p, bad }; };
    // A winners row just above the header (the matrix).
    const above = rows[hi - 1];
    if (above && /winner/i.test(above.slice(0, firstCol).join(' '))) { const { p } = readPicks(above); if (Object.keys(p).length) winners = p; }
    let pending = null;
    for (let i = hi + 1; i < end; i++) {
      const r = rows[i]; const label = r.slice(0, Math.max(1, firstCol)).map(c => String(c ?? '').trim()).join(' ').trim();
      if (/winner/i.test(label)) { const { p } = readPicks(r); if (Object.keys(p).length) winners = p; continue; }
      const { p, bad } = readPicks(r); const has = Object.keys(p).length || bad.length;
      const nameRow = /^name:?/i.test(String(r[0] ?? '').trim()) || /^name:?$/i.test(label.split(' ')[0] || '');
      if (nameRow) {
        const name = cleanName(textCells(r, r.length).join(' '));
        if (pending && name) entries.push(entry(name, pending, r));
        else if (pending && !name) fileErrors.push(`${fileName}: a row of picks has no name under it`);
        pending = null; continue;
      }
      if (!has) continue;
      const nm = cleanName(textCells(r, firstCol).join(' '));
      const tb = tbCol >= 0 ? cellInt(r[tbCol]) : null, tbRaw = tbCol >= 0 ? String(r[tbCol] ?? '').trim().slice(0, 10) : '';
      if (nm) entries.push(entry(nm, { p, bad, tb, tbRaw }, r));
      else if (firstCol > 1) fileErrors.push(`${fileName}: row ${i + 1} has picks but no name; skipped`);   // the matrix: names sit left of the picks
      else pending = { p, bad, tb, tbRaw };   // the entry form: the name comes on the "Name:" row below
    }
    if (pending) fileErrors.push(`${fileName}: found picks with no "Name:" row under them`);
  }
  function entry(name, { p, bad, tb, tbRaw }, row) {
    const e = { name, picks: p, tiebreaker: null, errors: [...bad], warnings: [] };
    if (tb != null) { if (Number.isNaN(tb) || tb < 0 || tb > 200) e.warnings.push(`tiebreaker "${tbRaw}" ignored (expected a number 0–200)`); else e.tiebreaker = tb; }
    if (!Object.keys(p).length && !bad.length) e.errors.push('no picks in this row');
    return e;
  }
  const seen = new Set(); for (const e of entries) { const k = e.name.toLowerCase(); if (seen.has(k)) e.errors.push('this name appears more than once'); seen.add(k); }
  if (!entries.length && !fileErrors.length) fileErrors.push(`${fileName}: no picks found.`);
  return { entries, winners, fileErrors };
}
// What an upload changes for one entry. Picks only ever get added or changed, never dropped: a later form
// that leaves out games already picked keeps the earlier picks.
export function diffBowlEntry(old, e, bowls, now = Date.now()) {
  const changes = [], late = [];
  const merged = { ...(old?.picks || {}) };
  for (const [no, team] of Object.entries(e.picks)) {
    if (merged[no] === team) continue;
    const g = bowls.games.find(x => x.no === +no);
    if (merged[no] != null) changes.push(`#${no}: #${merged[no]} → #${team}`);
    if (g?.kickoff && Date.parse(g.kickoff) < now) late.push(+no);
    merged[no] = team;
  }
  const tb = e.tiebreaker ?? old?.tiebreaker ?? null;
  if (old && (old.tiebreaker ?? null) !== tb) changes.push(`tiebreaker: ${old.tiebreaker ?? '–'} → ${tb ?? '–'}`);
  const added = Object.keys(merged).length - Object.keys(old?.picks || {}).length;
  const status = !old ? 'new' : added || changes.length ? 'changed' : 'unchanged';
  return { status, merged, tiebreaker: tb, changes, added, late };
}

// ---------------------------------------------------------------- grading
// The pool's view of a bowl game as a "week" game, so js/live.js and js/model.js work on it unchanged.
export const bowlWeek = (bowls, research) => ({ games: (bowls?.games || []).filter(g => g.lined), research });
export const teamSide = (g, team) => team === g.fav_no ? 'fav' : team === g.dog_no ? 'dog' : null;
export const bowlSide = (g, side) => side === 'fav' ? `${g.fav} −${fmtHalf(g.spread)}` : `${g.dog} +${fmtHalf(g.spread)}`;
export const started = (g, live, now = Date.now()) => { const s = g.espn && live?.get(g.espn.id); return s ? s.state !== 'pre' : !!g.kickoff && Date.parse(g.kickoff) <= now; };

// One game's result for the pool: official winners (the commissioner's matrix) beat ESPN.
export function bowlGameState(g, bowls, live, research) {
  const w = bowls.official?.winners?.[g.no];
  if (!g.lined) return w != null ? { state: 'post', official: true, detail: 'Final', pFav: w === g.fav_no ? 1 : 0, favCovers: w === g.fav_no, margin: null } : { state: 'tbd' };
  const st = gameState(g, live, research);
  if (w != null) return { ...st, state: 'post', official: true, pFav: w === g.fav_no ? 1 : 0, favCovers: w === g.fav_no, detail: st.state === 'post' ? st.detail : 'Final' };
  return st;
}
// entry: { picks: { no: team } }. Returns totals and one row per game (all games, picked or not).
export function gradeBowl(entry, bowls, live, research, now = Date.now()) {
  let banked = 0, lost = 0, missed = 0, maxLeft = 0, expected = 0, liveNow = 0, w = 0, l = 0, nPicked = 0, openNeed = 0;
  const rows = [];
  for (const g of bowls.games) {
    const team = entry?.picks?.[g.no] ?? null, side = team ? teamSide(g, team) : null;
    if (side) nPicked++;
    const st = bowlGameState(g, bowls, live, research);
    let status, pSide = 0.5;
    if (st.state === 'void') { rows.push({ g, team, side, st, status: 'void', pSide: 0 }); continue; }
    if (!side) {
      // No pick: a game that has started is lost; one still to come can be picked (if it's lined).
      if (started(g, live, now) || st.state === 'post') { status = 'missed'; missed += g.points; }
      else { status = g.lined ? 'open' : 'tbd'; maxLeft += g.points; expected += g.points * 0.5; if (g.lined) openNeed++; }
      rows.push({ g, team, side, st, status, pSide: status === 'missed' ? 0 : 0.5 }); continue;
    }
    if (st.state === 'tbd') { maxLeft += g.points; expected += g.points * 0.5; rows.push({ g, team, side, st, status: 'pending', pSide: 0.5 }); continue; }
    pSide = side === 'fav' ? st.pFav : 1 - st.pFav;
    status =st.state === 'post' ? (pSide === 1 ? 'won' : 'lost') : st.state === 'in' ? (pSide >= 0.5 ? 'winning' : 'losing') : 'pending';
    if (status === 'won') { banked += g.points; w++; } else if (status === 'lost') { lost += g.points; l++; } else maxLeft += g.points;
    if (status === 'winning') liveNow += g.points;
    expected += st.state === 'post' ? (status === 'won' ? g.points : 0) : g.points * pSide;
    const cushion = st.margin == null ? null : side === 'fav' ? st.margin - g.spread : g.spread - st.margin;
    rows.push({ g, team, side, st, status, pSide, cushion });
  }
  return { banked, lost, missed, maxPossible: banked + maxLeft, expected, liveNow, w, l, nPicked, openNeed, rows, tiebreaker: entry?.tiebreaker ?? null };
}
export const bowlTotal = bowls => bowls.games.reduce((s, g) => s + g.points, 0);

// Monte Carlo of the rest of the bowl pool: final points for every entry, then ranks. Unpicked games still
// to come count as a coin flip (people often send picks in stages). Returns { [name]: { mean, pWin, pTop10, rank } }.
export function simulateBowls(bowls, live, research, n = 1000) {
  const names = Object.keys(bowls.picks || {}); if (names.length < 2) return null;
  const now = Date.now();
  const graded = names.map(nm => gradeBowl(bowls.picks[nm], bowls, live, research, now));
  const OPEN = ['pending', 'winning', 'losing', 'open', 'tbd'];
  const open = bowls.games.map((g, j) => ({ g, j })).filter(({ j }) => graded.some(gr => OPEN.includes(gr.rows[j].status)));
  const pFav = open.map(({ g }) => { if (!g.lined) return 0.5; const st = bowlGameState(g, bowls, live, research); return st.pFav ?? 0.5; });
  const out = Object.fromEntries(names.map(nm => [nm, { sum: 0, win: 0, top10: 0, rankSum: 0 }]));
  const pts = new Float64Array(names.length);
  for (let s = 0; s < n; s++) {
    const favWins = open.map((_, k) => Math.random() < pFav[k]);
    for (let i = 0; i < names.length; i++) {
      const gr = graded[i]; let t = gr.banked;
      for (let k = 0; k < open.length; k++) {
        const row = gr.rows[open[k].j];
        if (row.status === 'open' || row.status === 'tbd') { if (Math.random() < 0.5) t += row.g.points; }
        else if (row.side && ['pending', 'winning', 'losing'].includes(row.status)) { if ((row.side === 'fav') === favWins[k]) t += row.g.points; }
      }
      pts[i] = t;
    }
    const order = names.map((_, i) => i).sort((x, y) => pts[y] - pts[x]);
    const best = pts[order[0]]; let nBest = 0; while (nBest < order.length && pts[order[nBest]] === best) nBest++;
    for (let r = 0; r < order.length; r++) {
      const i = order[r]; const rank = r && pts[i] === pts[order[r - 1]] ? out[names[order[r - 1]]].lastRank : r + 1;
      const o = out[names[i]]; o.lastRank = rank; o.sum += pts[i]; o.rankSum += rank;
      if (pts[i] === best) o.win += 1 / nBest;   // tiebreaker unknown until its game is played: share the win
      if (rank <= 10) o.top10++;
    }
  }
  for (const nm of names) { const o = out[nm]; out[nm] = { mean: o.sum / n, pWin: o.win / n, pTop10: o.top10 / n, rank: o.rankSum / n }; }
  return out;
}

// Competition ranks on points banked (ties share a rank; the tiebreaker only settles first place at the end).
export function bowlRanks(bowls, live, research) {
  const rows = Object.entries(bowls.picks || {}).map(([name, e]) => ({ name, gr: gradeBowl(e, bowls, live, research) }));
  for (const r of rows) r.rank = 1 + rows.filter(o => o.gr.banked > r.gr.banked).length;
  return rows.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

// The current stage's deadline, and the next game that locks (kicks off) without a pick, for one entry.
export function nextDeadline(bowls, now = Date.now()) {
  return (bowls.stages || []).filter(s => s.due && Date.parse(s.due) > now).sort((a, b) => Date.parse(a.due) - Date.parse(b.due))[0] || null;
}
export function nextLock(entry, bowls, live, now = Date.now()) {
  return bowls.games.filter(g => g.lined && !entry?.picks?.[g.no] && !started(g, live, now) && g.kickoff).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))[0] || null;
}
export const bowlsActive = (bowls, now = Date.now()) => {
  if (!bowls?.games?.length) return false;
  const last = Math.max(...bowls.games.map(g => Date.parse(g.kickoff) || 0));
  return now < last + 10 * 864e5;
};

// Same shape as a past season's archive (local-data/historyYYYY.json "bowls"), for the History tab later.
export function toHistoryBowls(bowls, live, research) {
  const winners = {}, nos = bowls.games.map(g => g.no);
  for (const g of bowls.games) { const st = bowlGameState(g, bowls, live, research); winners[g.no] = st.state === 'post' ? (st.favCovers ? g.fav_no : g.dog_no) : null; }
  const picks = {}, points = {}, tiebreakers = {};
  for (const [name, e] of Object.entries(bowls.picks || {})) {
    picks[name] = nos.map(no => e.picks[no] ?? null);
    points[name] = nos.reduce((s, no) => s + (e.picks[no] != null && e.picks[no] === winners[no] ? no : 0), 0);
    tiebreakers[name] = e.tiebreaker ?? null;
  }
  return { games: bowls.games.map(g => ({ points: g.points, bowl: g.bowl.toUpperCase(), when: g.when, fav_no: g.fav_no, dog_no: g.dog_no, fav: g.fav, dog: g.dog, spread: g.spread })),
    winners, picks, points, tiebreakers, maxPoints: bowlTotal(bowls), unofficialWinners: bowls.official ? [] : nos.filter(no => winners[no] != null) };
}

// For the Commentator: the bowl pool in plain facts. fam: [{ key, short, pool }].
export function bowlBrief(bowls, live, research, fam, odds) {
  if (!bowls?.games?.length) return '';
  const now = Date.now(), out = [];
  const total = bowlTotal(bowls), decided = bowls.games.filter(g => bowlGameState(g, bowls, live, research).state === 'post').reduce((s, g) => s + g.points, 0);
  const ranks = bowlRanks(bowls, live, research), n = ranks.length;
  out.push(`BOWL POOL ${bowls.season}-${String(bowls.season + 1).slice(2)} (a separate contest running alongside the weekly pool): ${bowls.games.length} bowl games, pick a side against the bowl sheet's spread, game #N is worth N points (no confidence ranking), ${total} points in all; ${decided} decided so far. Bowl points are added to weekly points for the league's season (Guru Season) standings. A pick must be in before that game's kickoff or the game is lost. ${n} bowl entries loaded.`);
  const dl = nextDeadline(bowls, now); if (dl) out.push(`Next deadline: games ${dl.from}-${dl.to}${dl.tiebreaker ? ' and the tiebreaker' : ''} due ${new Date(dl.due).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ET.`);
  for (const f of fam) {
    const e = bowls.picks?.[f.pool];
    if (!e) { const m = gradeBowl(null, bowls, live, research, now).missed; out.push(`${f.short.toUpperCase()} (bowls): no bowl picks loaded${m ? `; ${m} points already lost to games played without a pick` : ''}.`); continue; }
    const gr = gradeBowl(e, bowls, live, research, now), r = ranks.find(x => x.name === f.pool), o = odds?.[f.pool];
    const recent = gr.rows.filter(x => ['won', 'lost', 'winning', 'losing'].includes(x.status)).slice(-4).map(x => `#${x.g.no} ${bowlSide(x.g, x.side)} ${x.status === 'won' ? `WON +${x.g.points}` : x.status === 'lost' ? 'LOST' : x.status === 'winning' ? `covering by ${fmtHalf(x.cushion)}` : `short by ${fmtHalf(-x.cushion)}`}`);
    const next = gr.rows.filter(x => x.status === 'pending').slice(0, 3).map(x => `#${x.g.no} (${x.g.points} pts) ${bowlSide(x.g, x.side)}`);
    out.push(`${f.short.toUpperCase()} (bowls): ${gr.banked} banked, ${gr.w}-${gr.l} against the spread, max ${gr.maxPossible}${gr.missed ? `, lost ${gr.missed} by not picking in time` : ''}, ${gr.nPicked} of ${bowls.games.length} picked${r ? `, bowl-pool rank #${r.rank} of ${n}` : ''}${o ? `, chance to win the bowl pool ${Math.round(o.pWin * 100)}%, top-10 ${Math.round(o.pTop10 * 100)}%` : ''}. ${recent.length ? 'Recent: ' + recent.join('; ') + '. ' : ''}${next.length ? 'Next: ' + next.join('; ') + '.' : ''}`);
  }
  return out.join('\n');
}
