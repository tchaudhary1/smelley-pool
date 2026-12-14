// Tests for the bowl pool (js/bowls.js) against the commissioner's real files. The files are private, so
// they live outside the repo; a test whose file is missing is skipped, not failed.
//   node tools/test-bowls.mjs [--espn]     (--espn also matches the 2026 sheet against ESPN)
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { docText } from '../js/doc.js';
import * as B from '../js/bowls.js';
import { cleanName } from '../js/upload.js';

const ROOT_DIR = fileURLToPath(new URL('../../', import.meta.url)).replace(/\\/g, '/');
const ROOT = ROOT_DIR;
const F = {
  odds26: 'smelley-pool/inputs/bowls2026/2026-2027 Bowl Odds.doc',
  form26: 'smelley-pool/inputs/bowls2026/' + (fs.existsSync(ROOT_DIR + 'smelley-pool/inputs/bowls2026') ? fs.readdirSync(ROOT_DIR + 'smelley-pool/inputs/bowls2026').find(f => /entry\s*form.*\.xls$/i.test(f)) || 'none' : 'none'),
  odds25: '2025_historic_data/2025_26 College football Bowl Games Odds.doc',
  amend25: '2025_historic_data/AMENDED 2025_2026 CFP BOWL GAMES ODDS.doc',
  matrix25: '2025_historic_data/2025-2026 Auto Calculate Matrix.xls',
  hist25: 'smelley-pool/local-data/history2025.json',
};
const has = k => fs.existsSync(ROOT + F[k]);
const doc = k => docText(XLSX.CFB, fs.readFileSync(ROOT + F[k]));
const rows = (k, sheet) => { const wb = XLSX.readFile(ROOT + F[k]); return XLSX.utils.sheet_to_json(wb.Sheets[sheet || wb.SheetNames[0]], { header: 1, blankrows: false, defval: '' }); };
let pass = 0, fail = 0, skip = 0;
const t = (name, need, fn) => { if (need.some(k => !has(k))) { skip++; console.log(`- skip ${name}`); return; }
  try { fn(); pass++; console.log(`✓ ${name}`); } catch (e) { fail++; console.log(`✗ ${name}\n    ${e.message}`); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };

let s26;
t('2026 sheet: 47 games, 40 lined, playoff rounds, tiebreaker, stages', ['odds26'], () => {
  s26 = B.parseBowlSheet(doc('odds26'));
  eq(s26.season, 2026, 'season'); eq(s26.games.length, 47, 'games'); eq(s26.games.filter(g => g.lined).length, 40, 'lined');
  eq(s26.tiebreakerGame, 40, 'tiebreaker');
  eq(s26.games.filter(g => g.round).map(g => g.no), [6, 7, 8, 9, 41, 42, 43, 44, 45, 46, 47], 'playoff games');
  eq([s26.games[5].round, s26.games[40].round, s26.games[45].round, s26.games[46].round], ['First round', 'Quarterfinal', 'Semifinal', 'Championship'], 'rounds');
  eq(s26.games.slice(40, 44).map(g => g.seed), ['Utah', 'Notre Dame', 'Georgia', 'Wake Forest'], 'seeds');
  eq(s26.games[0].kickoff, '2026-12-15T22:30:00.000Z', '#1 kickoff');
  eq(s26.games[10].kickoff, '2026-12-21T19:30:00.000Z', '#11 kickoff (no year on the sheet)');
  eq(s26.games[22].kickoff, '2026-12-26T20:30:00.000Z', '#23 kickoff (year twice)');
  eq(s26.stages.map(s => [s.from, s.to, s.due.slice(0, 10)]), [[1, 40, '2026-12-26'], [41, 44, '2026-12-26'], [45, 46, '2027-01-09'], [47, 47, '2027-01-23']], 'stages (a "2026" typo read as 2027)');
  if (!s26.problems.some(p => /#46.*45 points/.test(p))) throw new Error('the "45-POINT" heading on #46 should be flagged');
});
t('an entry form: one entry, 40 valid picks and a tiebreaker', ['odds26', 'form26'], () => {
  // (No names or picks in here: the repo is public.)
  const r = B.parseBowlRows(rows('form26'), s26, 'form', cleanName);
  eq(r.fileErrors, [], 'file errors'); eq(r.entries.length, 1, 'entries');
  const e = r.entries[0]; if (!/\p{L}/u.test(e.name)) throw new Error('no name read'); eq(Object.keys(e.picks).length, 40, 'picks'); eq(e.errors, [], 'errors');
  if (!Number.isInteger(e.tiebreaker)) throw new Error('no tiebreaker read');
  for (const [no, t] of Object.entries(e.picks)) if (t !== 2 * no - 1 && t !== 2 * no) throw new Error(`game ${no}: #${t}`);
});
t('a later form adds games without dropping earlier ones; late picks are flagged', ['odds26'], () => {
  const old = { picks: { 1: 1, 2: 4 }, tiebreaker: 48 };
  const d = B.diffBowlEntry(old, { picks: { 2: 3, 41: 81 }, tiebreaker: null }, s26, Date.parse('2026-12-16T12:00Z'));
  eq(d.merged, { 1: 1, 2: 3, 41: 81 }, 'merged'); eq(d.tiebreaker, 48, 'tiebreaker kept'); eq(d.status, 'changed', 'status'); eq(d.late, [2], 'late');
});
t('a bad team number is rejected', ['odds26'], () => {
  const r = B.parseBowlRows([[...Array.from({ length: 47 }, (_, i) => i + 1), 'T B'], [5, 4], ['Name:', '', 'Test Person']], s26, 'x', cleanName);
  if (!r.entries[0].errors.some(x => /game 1/.test(x))) throw new Error('game 1 = #5 should be an error');
});
t('grading: points = game number, missed games count as lost', ['odds26'], () => {
  const live = new Map(); const g1 = s26.games[0], g2 = s26.games[1];
  g1.espn = { id: 'a', espnFav: 'F', espnDog: 'D' }; g2.espn = { id: 'b', espnFav: 'F', espnDog: 'D' };
  live.set('a', { state: 'post', teams: { F: { score: 30 }, D: { score: 20 } } });   // Tulsa by 10 covers 7.5
  live.set('b', { state: 'post', teams: { F: { score: 20 }, D: { score: 10 } } });   // N. Texas by 10 doesn't cover 11.5
  const gr = B.gradeBowl({ picks: { 1: 1, 2: 3 } }, s26, live, {}, Date.parse('2026-12-16T12:00Z'));
  eq([gr.banked, gr.lost, gr.w, gr.l], [1, 2, 1, 1], 'banked/lost');
  const none = B.gradeBowl({ picks: {} }, s26, live, {}, Date.parse('2026-12-16T12:00Z'));
  eq(none.missed, 3, 'two games played without a pick = 3 points missed');
  eq(none.maxPossible, B.bowlTotal(s26) - 3, 'max');
  delete g1.espn; delete g2.espn;
});

let s25;
t('2025 sheet + amended playoff sheet merge', ['odds25', 'amend25'], () => {
  s25 = B.parseBowlSheet(doc('odds25'));
  const before = s25.games.filter(g => g.lined).length;
  const am = B.parseBowlSheet(doc('amend25'));
  const m = B.mergeBowlSheet(s25, am);
  console.log(`    2025: ${s25.games.length} games, ${before} lined; amended adds ${m.newlyLined.length} (${m.newlyLined.join(', ')}), changes ${m.changed.length}`);
  if (!m.newlyLined.length) throw new Error('the amended sheet should line some playoff games');
  s25 = { ...s25, games: m.games };
});
t("2025 matrix: every entry's bowl points match last season's archive", ['odds25', 'amend25', 'matrix25', 'hist25'], () => {
  const r = B.parseBowlRows(rows('matrix25', 'Picks'), s25, 'matrix', cleanName);
  const H = JSON.parse(fs.readFileSync(ROOT + F.hist25, 'utf8')).bowls;
  if (!r.winners) throw new Error('no winners row found');
  const bowls = { ...s25, picks: Object.fromEntries(r.entries.map(e => [e.name, { picks: e.picks, tiebreaker: e.tiebreaker }])), official: { winners: r.winners } };
  // History filled the winners the workbook never recorded from ESPN; use those too.
  for (const [k, v] of Object.entries(H.winners)) if (bowls.official.winners[k] == null && v != null) bowls.official.winners[k] = v;
  const ranks = B.bowlRanks(bowls, new Map(), {});
  let ok = 0, bad = [];
  for (const [name, pts] of Object.entries(H.points)) { const x = ranks.find(q => q.name === name); if (!x) continue; if (x.gr.banked === pts) ok++; else bad.push(`${name} ${x.gr.banked} vs ${pts}`); }
  console.log(`    ${r.entries.length} entries; ${ok} match the archive${bad.length ? `, ${bad.length} differ: ${bad.slice(0, 3).join('; ')}` : ''}`);
  if (ok < 100 || bad.length) throw new Error('points differ from the archive');
});

if (process.argv.includes('--espn') && s26) {
  const aliases = JSON.parse(fs.readFileSync(new URL('../js/aliases.json', import.meta.url), 'utf8'));
  const { unmatched } = await B.matchBowls(s26.games, aliases);
  console.log(`${unmatched.length ? '✗' : '✓'} ESPN: ${s26.games.filter(g => g.espn).length} of ${s26.games.filter(g => g.lined).length} lined games matched${unmatched.length ? ': missing ' + unmatched.map(g => '#' + g.no).join(', ') : ''}`);
  unmatched.length ? fail++ : pass++;
}
console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped`);
process.exit(fail ? 1 : 0);
