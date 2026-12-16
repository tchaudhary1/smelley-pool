import { FAMILY, BOT, CURRENT_WEEK, MOTTO, MOTTO_EN, REACTIONS, HISTORY_SEASONS, VAPID_PUBLIC } from './config.js';
import { DEFAULT_PREFS, LABELS, mergePrefs } from './notify.js';
import * as db from './data.js';
import { checkFile, parsePickRows, diffPicks, parseTotalsRows, diffTotals, cleanName } from './upload.js';
import { parseOdds, sheetInfo, oddsProblems, weekDates, matchEspn } from './odds.js';
import { docText } from './doc.js';
import { HELP } from './help.js';
import { leagueStorylines } from './storylines.js';
import { fetchGameNews, lineMove, lineMoveText } from './news.js';
import { buildContext, scoutingReport, leagueLessons, lessonVerdicts } from './profile.js';
import { samePerson } from './names.js';
import { fetchLive, gameState, gradeEntry, indexGames, sideName, sideSpread, fmtHalf } from './live.js';
import { buildModel } from './model.js';
import { simulateWeek, describeWhatIf, fieldModel } from './sim.js';
import { parseBowlSheet, matchBowls, mergeBowlSheet, parseBowlRows, diffBowlEntry, bowlWeek, teamSide, bowlSide, bowlGameState, gradeBowl, bowlTotal,
  simulateBowls, bowlRanks, nextDeadline, nextLock, bowlsActive, started as bowlStarted } from './bowls.js';
import { $, $$, esc, pct, fmt1, fam, famByPool, avatar, etTime, etDay, ago, until, ranks, mean, median, quantile,
  openModal, closeModal, modalHead, lineChart, stripPlot, histogram } from './ui.js';

const S = { user: null, league: null, week: null, live: new Map(), bowls: null, bowlLive: new Map(), bowlResearch: {}, bowlFilter: 'upnext', msgs: [], reacts: [], tab: 'gameday',
  slateFilter: 'family', famOnly: true, search: '', standSort: (() => { try { return localStorage.getItem('sp.standSort') || 'season'; } catch { return 'season'; } })(), lastLive: null, timer: null };

// ============================================================ boot
init();
async function init() {
  if (db.LOCAL && !['localhost', '127.0.0.1'].includes(location.hostname)) {
    $('#login').classList.remove('hidden'); $('#loginForm').innerHTML = `<p>The dashboard isn't connected to its database yet. Check back soon.</p>`; return;
  }
  if (db.LOCAL) { $('#previewBanner').classList.remove('hidden'); $('#lname').type = 'text'; $('#lname').placeholder = 'jamie'; }
  $('#loginForm').addEventListener('submit', onLogin);
  $('#magicBtn').onclick = async () => { await emailAction(db.sendSignInLink, 'Check your email. Tap the link in it, or type its 6-digit code below (use the code if you’re in the Home Screen app).');
    if (!$('#loginOk').classList.contains('hidden')) { $('#codeRow').classList.remove('hidden'); $('#lcode').focus(); } };
  $('#codeBtn').onclick = async () => { $('#loginErr').textContent = '';
    const code = $('#lcode').value.replace(/\D/g, ''); if (code.length !== 6) { $('#loginErr').textContent = 'The code is 6 digits.'; return; }
    try { S.user = await db.signInWithCode($('#lname').value, code); $('#lcode').value = ''; $('#codeRow').classList.add('hidden'); $('#loginOk').classList.add('hidden'); start(); }
    catch (err) { $('#loginErr').textContent = err.message; } };
  $('#lcode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#codeBtn').click(); } });
  $('#forgotBtn').onclick = () => emailAction(db.sendPasswordReset, 'Check your email for a link to choose a new password.');
  $('#pwForm').addEventListener('submit', onSetPassword);
  $('#pwSkip').onclick = () => { $('#pwForm').classList.add('hidden'); S.user ? start() : showLogin(); };
  let recovering = false;
  db.onAuthEvent(ev => { if (ev === 'recovery') { recovering = true; showPasswordForm(); } });
  try { S.user = await db.currentUser(); } catch (err) { S.user = null; $('#loginErr').textContent = err.message; }
  if (recovering) return;
  S.user ? start() : showLogin();
}
function showLogin() { $('#login').classList.remove('hidden'); $('#app').classList.add('hidden'); $('#loginForm').classList.remove('hidden'); $('#lname').focus(); }
function showPasswordForm() {
  $('#login').classList.remove('hidden'); $('#app').classList.add('hidden');
  $('#loginForm').classList.add('hidden'); $('#pwForm').classList.remove('hidden'); $('#newpw').focus();
}
async function onLogin(e) {
  e.preventDefault(); $('#loginErr').textContent = ''; $('#loginOk').classList.add('hidden');
  if (!$('#lpass').value && !db.LOCAL) { $('#loginErr').textContent = 'Enter your password, or tap "Email me a sign-in link".'; return; }
  try { S.user = await db.signIn($('#lname').value, $('#lpass').value); $('#lpass').value = ''; start(); }
  catch (err) { $('#loginErr').textContent = err.message; }
}
async function emailAction(fn, okMsg) {
  $('#loginErr').textContent = ''; $('#loginOk').classList.add('hidden');
  const email = $('#lname').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) { $('#loginErr').textContent = 'Type your email address first.'; $('#lname').focus(); return; }
  try { await fn(email); $('#loginOk').textContent = okMsg; $('#loginOk').classList.remove('hidden'); }
  catch (err) { $('#loginErr').textContent = err.message; }
}
async function onSetPassword(e) {
  e.preventDefault(); $('#pwErr').textContent = '';
  const pw = $('#newpw').value;
  if (pw.length < 8) { $('#pwErr').textContent = 'Use at least 8 characters.'; return; }
  try { await db.setPassword(pw); $('#newpw').value = ''; $('#pwForm').classList.add('hidden');
    S.user = S.user || await db.currentUser(); S.user ? start() : showLogin(); }
  catch (err) { $('#pwErr').textContent = err.message; }
}
// ---------- light / dark ----------
// Follows the device until someone taps the header button; the choice is kept in this browser.
const themeNow = () => document.documentElement.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
function setTheme(t) {   // 'light' | 'dark' | null (match the device)
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { t ? localStorage.setItem('sp.theme', t) : localStorage.removeItem('sp.theme'); } catch { /* private mode: just this visit */ }
  drawThemeBtn(); if (S.started) render();
}
function drawThemeBtn() {
  const b = $('#themeBtn'); if (!b) return; const dark = themeNow() === 'dark';
  b.textContent = dark ? '☀️' : '🌙'; b.title = dark ? 'Switch to light mode' : 'Switch to dark mode'; b.setAttribute('aria-label', b.title);
}

// ---------- "a new version is ready" ----------
// The dashboard stays open for hours, so after a deploy it can keep running old code. Every 5
// minutes, compare the server's app.js with the copy this page loaded; if it changed, offer a reload.
async function watchVersion() {
  if (db.LOCAL) return;
  const stamp = r => r.headers.get('etag') || r.headers.get('last-modified');
  // Watch the script and the stylesheet, so a style-only update is noticed too.
  const WATCH = ['js/app.js', 'css/app.css'];
  const stamps = async opts => (await Promise.all(WATCH.map(u => fetch(u, opts).then(stamp)))).join('|');
  let base; try { base = await stamps({ cache: 'force-cache' }); } catch { return; }
  if (!base) return;
  setInterval(async () => {
    if (document.hidden || $('.update-bar')) return;
    let now; try { now = await stamps({ method: 'HEAD', cache: 'no-store' }); } catch { return; }
    if (!now || now === base) return;
    const bar = document.createElement('div'); bar.className = 'update-bar'; bar.setAttribute('role', 'status');
    bar.innerHTML = 'A new version of the dashboard is ready. <button type="button">Reload</button>';
    bar.querySelector('button').onclick = async () => {   // refresh cached scripts and styles, then reload
      const own = performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(location.origin) && /\.(js|css)(\?|$)/.test(u));
      await Promise.all(own.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
      location.reload();
    };
    document.body.appendChild(bar);
  }, 5 * 60e3);
}

function accountMenu() {
  const old = $('.menu'); if (old) { old.remove(); return; }
  const m = document.createElement('div'); m.className = 'menu';
  m.innerHTML = `<div class="who">${esc(S.user.email || fam(S.user.key)?.short || '')}</div>
    <button data-a="theme">${themeNow() === 'dark' ? '☀️ Light mode' : '🌙 Dark mode'}</button>
    ${document.documentElement.dataset.theme ? '<button data-a="theme-auto">Match my device\'s light/dark</button>' : ''}
    <button data-a="notify">🔔 Notifications</button>
    ${db.LOCAL ? '' : '<button data-a="pw">Set or change password</button>'}<button data-a="out">Sign out</button>`;
  document.body.appendChild(m);
  m.onclick = async ev => { const a = ev.target.dataset.a; if (!a) return; m.remove();
    if (a === 'out') { await db.signOut(); location.hash = ''; location.reload(); }
    if (a === 'pw') showPasswordForm();
    if (a === 'notify') openNotifications();
    if (a === 'theme') setTheme(themeNow() === 'dark' ? 'light' : 'dark');
    if (a === 'theme-auto') setTheme(null); };
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target) && ev.target.closest('#meChip') == null) { m.remove(); document.removeEventListener('click', off); } }), 0);
}
// ---------- notifications (Web Push; Android and desktop for now) ----------
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // iPadOS reports a Mac
// The installed app opens ./?app=1 (manifest start_url): remembered for the visit, because not every
// browser reports display-mode for installed apps (Firefox on Android doesn't reliably).
const LAUNCHED_AS_APP = (() => { try { if (new URLSearchParams(location.search).has('app')) sessionStorage.setItem('sp.app', '1'); return sessionStorage.getItem('sp.app') === '1'; } catch { return false; } })();
// One line for troubleshooting (bottom of Help): how the app was opened and its back-step state.
let popstates = 0; window.addEventListener('popstate', () => { popstates++; });
const appInfo = () => { const ua = navigator.userAgent; const br = (ua.match(/(Firefox|Chrome|Version)\/(\d+)/) || [])[0] || 'browser';
  return `installed app: ${isStandalone() ? 'yes' : 'no'} (tag ${LAUNCHED_AS_APP ? 'yes' : 'no'}, display ${['standalone', 'fullscreen', 'minimal-ui', 'browser'].find(m => window.matchMedia(`(display-mode: ${m})`).matches) || '?'}) · steps ${history.length} · state ${JSON.stringify(history.state)} · backs ${popstates} · ${/Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : 'desktop'} ${br}`; };
const isStandalone = () => LAUNCHED_AS_APP || window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
// iPhone/iPad: notifications only work from the Home Screen app (iOS 16.4+), which keeps its own sign-in.
const IOS_STEPS = `<ol class="nf-steps"><li>In <b>Safari</b>, tap the <b>Share</b> button (the square with an arrow ↑).</li><li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Close Safari and open <b>Smelley Pool</b> from your Home Screen.</li><li>Sign in there: type your email, tap <b>Email me a sign-in link or code</b>, and type the <b>6-digit code</b> from the email (or use your password).</li><li>Tap your name (top right) → <b>🔔 Notifications</b> → <b>Turn on notifications</b>, and tap <b>Allow</b>.</li></ol>`;
async function openNotifications() {
  let prefs = mergePrefs(await db.loadNotifyPrefs().catch(() => ({})));
  if (!prefs.tz || prefs.tz === DEFAULT_PREFS.tz) prefs.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_PREFS.tz;
  let devices = await db.listDevices().catch(() => []);
  let state = await db.pushState().catch(() => ({ supported: false }));
  let msg = '';
  const sel = (id, opts, val) => `<select id="${id}" class="search">${Object.entries(opts).map(([k, v]) => `<option value="${k}" ${String(val) === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  const chk = (id, on, label) => `<label class="nf-chk"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
  const deviceBox = () => {
    if (!VAPID_PUBLIC) return '<p class="note">Notifications are being set up. Check back soon.</p>';
    if (isIOS() && !isStandalone()) return `<p>On iPhone, notifications work from the Smelley Pool app on your Home Screen. It takes a minute:</p>${IOS_STEPS}`;
    if (isIOS() && !state.supported) return '<p class="note">This iPhone needs iOS 16.4 or newer for notifications: Settings → General → Software Update.</p>';
    if (!state.supported) return '<p class="note">This browser can’t show notifications. On Android, use Chrome or Firefox.</p>';
    if (state.permission === 'denied') return isIOS() ? '<p class="note">Notifications are turned off for Smelley Pool. Open the iPhone’s Settings → Notifications → Smelley Pool, turn on Allow Notifications, then come back.</p>' : '<p class="note">Notifications are blocked for this site. Open the browser’s site settings (the icon next to the address), allow notifications, then come back.</p>';
    return state.subscribed
      ? `<p>✅ On for this device.</p><div class="nf-btns"><button class="btn gold" id="nfTest">Send me a test</button><button class="btn ghost" id="nfOff">Turn off on this device</button></div>`
      : `<p>Off for this device.</p><button class="btn gold" id="nfOn">Turn on notifications</button>`;
  };
  const draw = () => `${modalHead('Notifications', 'What should buzz your phone?')}
    <div class="mb nf">
      <h4>This device</h4>${deviceBox()}<p class="nf-msg" id="nfMsg">${esc(msg)}</p>
      ${devices.length ? `<h4>Your devices</h4><ul class="sr-list">${devices.map(d => `<li>${esc(d.label || 'Device')} <span class="muted">· added ${esc(etDay(d.created_at))}${d.endpoint === state.endpoint ? ' · this one' : ''}</span> <button class="btn ghost small" data-rm="${esc(d.endpoint)}">Remove</button></li>`).join('')}</ul>` : ''}
      <h4>Smack Talk</h4>${sel('nfChat', LABELS.chat, prefs.chat)}
      <h4>The Commentator</h4>${sel('nfBot', LABELS.commentator, prefs.commentator)}
      <h4>My picks</h4>${chk('nfFinal', prefs.picks.final, 'Final result of each pick')}${chk('nfFlips', prefs.picks.flips, 'Cover flips (second half on)')}${chk('nfSweats', prefs.picks.sweats, 'Late sweats (last 6 minutes, within a score of the number)')}
      <h4>Games I follow</h4><p class="note" style="margin-top:0">Tap 🔔 Follow on any game card.</p>${sel('nfFollow', LABELS.follows, prefs.follows)}
      <h4>The family race</h4>${chk('nfWeek', prefs.family.myWeek, 'My week’s total when my last game ends')}${chk('nfLead', prefs.family.lead, 'When the family lead changes hands (points banked)')}
      <h4>How much</h4>${sel('nfCap', LABELS.cap, prefs.cap)}
      ${chk('nfQuiet', prefs.quiet.on, 'Quiet hours')} <span class="nf-quiet"><input type="time" id="nfQs" value="${esc(prefs.quiet.start)}"> to <input type="time" id="nfQe" value="${esc(prefs.quiet.end)}"></span>
      ${chk('nfLock', prefs.lock === 'generic', 'Hide details on the lock screen ("New activity", no names or scores)')}
      <p class="note">Saved as you change them, for all your devices. Notifications during quiet hours are skipped, not saved for later.</p>
    </div>`;
  const read = () => ({ ...prefs, chat: $('#nfChat').value, commentator: $('#nfBot').value, follows: $('#nfFollow').value, cap: +$('#nfCap').value,
    picks: { final: $('#nfFinal').checked, flips: $('#nfFlips').checked, sweats: $('#nfSweats').checked },
    family: { myWeek: $('#nfWeek').checked, lead: $('#nfLead').checked },
    quiet: { on: $('#nfQuiet').checked, start: $('#nfQs').value || '23:00', end: $('#nfQe').value || '08:00' },
    lock: $('#nfLock').checked ? 'generic' : 'full' });
  const redraw = () => { const m = $('.modal'); if (m) { m.innerHTML = draw(); mount(m); } };
  const say = t => { msg = t; const el = $('#nfMsg'); if (el) el.textContent = t; };
  const mount = m => {
    $$('select, input', m).forEach(el => el.onchange = async () => { prefs = read(); try { await db.saveNotifyPrefs(prefs); say('Saved.'); } catch (e) { say('Couldn’t save: ' + e.message); } });
    const on = $('#nfOn', m), off = $('#nfOff', m), test = $('#nfTest', m);
    if (on) on.onclick = async () => { on.disabled = true; say('Asking the browser…');
      try { await db.enablePush(VAPID_PUBLIC); await db.saveNotifyPrefs(prefs); state = await db.pushState(); devices = await db.listDevices(); msg = 'Turned on. Try "Send me a test".'; }
      catch (e) { msg = e.message; state = await db.pushState().catch(() => state); } redraw(); };
    if (off) off.onclick = async () => { await db.disablePush().catch(() => {}); state = await db.pushState(); devices = await db.listDevices(); msg = 'Turned off for this device.'; redraw(); };
    if (test) test.onclick = async () => { test.disabled = true; say('Sending…');
      try { const r = await db.sendTestPush(); say(r.status === 'sent' ? `Sent to ${r.devices} device${r.devices === 1 ? '' : 's'}. It should arrive in a few seconds.` : `Not sent (${r.status}).`); }
      catch (e) { say('Couldn’t send: ' + e.message); } test.disabled = false; };
    $$('[data-rm]', m).forEach(b => b.onclick = async () => { await db.removeDevice(b.dataset.rm); if (b.dataset.rm === state.endpoint) await db.disablePush().catch(() => {}); devices = await db.listDevices(); state = await db.pushState(); redraw(); });
  };
  modalRefresher = null;   // live updates must not redraw a previously opened game card over this screen
  openModal(draw(), { onMount: mount });
}
// The service worker asks the page to save a replaced subscription, or to open a screen.
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', async e => {
  if (e.data?.type === 'resubscribe' && VAPID_PUBLIC && Notification.permission === 'granted') db.enablePush(VAPID_PUBLIC).catch(() => {});
  if (e.data?.type === 'open' && e.data.url) openFromNotification(e.data.url);
});
// A tapped notification while the app is open: go straight to what it was about, without a reload.
// ?game=N opens that game's card (on Game Day); #tab switches tab; ?notify opens the settings.
function openFromNotification(raw) {
  let u; try { u = new URL(raw, location.href); } catch { return; }
  if (!S.started) { location.href = u.href; return; }   // not signed in yet: a normal load handles it
  const tab = u.hash.slice(1), game = u.searchParams.get('game'), bowl = u.searchParams.get('bowl');
  S.navLock = Date.now() + 1500;   // closing a card fires a late "hash changed" echo; don't let it switch tabs back
  const run = () => {
    if (game) { if (S.tab !== 'gameday') go('gameday'); openGame(+game); }
    else if (bowl && S.bowls) { if (S.tab !== 'bowls' && bowlOn()) go('bowls'); openBowl(+bowl); }
    else if (u.searchParams.has('notify')) openNotifications();
    else if (tab && ['gameday', 'bowls', 'standings', 'h2h', 'lab', 'talk', 'history', 'admin', 'help'].includes(tab)) go(tab);
  };
  // An open card is closed first; its "back" step settles asynchronously, so switch after it.
  if ($('.modal')) {
    let done = false; const go2 = () => { if (!done) { done = true; window.removeEventListener('popstate', go2); setTimeout(run, 0); } };
    window.addEventListener('popstate', go2); setTimeout(go2, 1000);
    closeModal();
  } else run();
}
// Tapping a chat notification opens #talk; switch tabs when only the hash changes.
window.addEventListener('hashchange', () => { if (Date.now() < (S.navLock || 0)) return; const h = location.hash.slice(1); if (S.started && h && h !== S.tab && ['gameday', 'bowls', 'standings', 'h2h', 'lab', 'talk', 'history', 'admin', 'help'].includes(h)) { go(h); } });

// ---------- light usage tracking ----------
// Who had the dashboard open, when, on what kind of device, and which tabs (counts only). Stamped on
// opening, every 5 minutes while on screen, and on return; a new visit after 30 minutes away.
function startVisit() {
  if (db.LOCAL || !S.user) return;
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : 'Other';
  const br = /Firefox\//.test(ua) ? 'Firefox' : /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'browser';
  const fresh = () => { S.visit = { id: crypto.randomUUID(), device: `${os} · ${br}${isStandalone() ? ' · app' : ''}`, tabs: { [S.tab]: 1 }, saved: false, at: Date.now() };
    db.saveVisit(S.visit, true).then(() => { S.visit.saved = true; }).catch(() => {}); };
  const beat = () => { if (!document.hidden && S.visit?.saved) { S.visit.at = Date.now(); db.saveVisit(S.visit, false).catch(() => {}); } };
  fresh();
  setInterval(beat, 5 * 60e3);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { beat(); return; } if (Date.now() - (S.visit?.at || 0) > 30 * 60e3) fresh(); else beat(); });
}
function countTab(tab) { if (S.visit && tab !== S.tab) S.visit.tabs[tab] = (S.visit.tabs[tab] || 0) + 1; }
async function drawVisits() {
  const box = $('#visitsBox'); if (!box) return;
  const vs = await db.listVisits(14).catch(() => []);
  const fmt = iso => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const people = FAMILY.filter(f => !f.shadow || f.key === S.user.key).map(f => {
    const mine = vs.filter(v => v.who === f.key); const last = mine[0];
    const tabs = {}; for (const v of mine) for (const [t, n] of Object.entries(v.tabs || {})) tabs[t] = (tabs[t] || 0) + n;
    const top = Object.entries(tabs).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => ({ gameday: 'Game Day', standings: 'Standings', h2h: 'Head to Head', lab: 'Pick Lab', talk: 'Smack Talk', history: 'History', admin: 'Upload', help: 'Help' }[t] || t));
    return `<li><b>${esc(f.short)}</b>: ${last ? `last seen ${esc(fmt(last.last_seen))} on ${esc(last.device || 'a device')} · ${mine.length} visit${mine.length === 1 ? '' : 's'} in 14 days${top.length ? ` · mostly ${esc(top.join(', '))}` : ''}` : '<span class="muted">no visits recorded yet</span>'}</li>`; });
  box.innerHTML = `<ul class="sr-list">${people.join('')}</ul><p class="note">Recorded since Oct 3 2026: when the dashboard was open, the kind of device, and which tabs. Nothing else.</p>`;
}

async function start() {
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  if (S.started) return;   // e.g. returning from "change password"
  S.started = true;
  startVisit();
  // Installed app (Home Screen / Install): there's nothing "behind" the dashboard, and swiping back
  // used to leave a blank screen. Keep one spare step in hand. Browsers skip steps a page adds
  // without a tap, so it's added on the first tap and re-armed on the next tap after it's used.
  if (isStandalone()) {
    const clean = new URL(location.href); clean.searchParams.delete('app');   // keep ?app=1 out of the address
    history.replaceState({ ...(history.state || {}), spBase: 1 }, '', clean.pathname + clean.search + clean.hash);
    // Browsers skip back over any step the user never touched, so the spare is only added after a
    // tap on the dashboard (adding it at launch made the dashboard's own step skippable). Once used,
    // it's put back at once: the dashboard's step has been touched by then.
    const spare = () => { if (history.state?.spBase) history.pushState({ spTop: 1 }, ''); };
    document.addEventListener('pointerdown', spare, { capture: true });
    window.addEventListener('popstate', e => { if (e.state?.spBase) spare(); });
  }
  if (!db.LOCAL) db.listFollows().then(f => { S.follows = new Set(f); }).catch(() => {});
  const me = fam(S.user.key);
  $('#meChip').innerHTML = `${avatar(me)} ${esc(me?.short)} <span class="so" style="opacity:.6">▾</span>`;
  $('#meChip').title = 'Account';
  $('#meChip').onclick = accountMenu;
  drawThemeBtn(); $('#themeBtn').onclick = () => setTheme(themeNow() === 'dark' ? 'light' : 'dark');
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { drawThemeBtn(); if (!document.documentElement.dataset.theme) render(); });
  watchVersion();
  if (S.user.admin) $('#adminTab').classList.remove('hidden');
  showBowlsTab();
  $$('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
  // Show ‹ › on the tab bar whenever more tabs are hidden off that side.
  const nav = $('#tabs'), wrap = $('#tabsWrap');
  const edges = () => { const max = nav.scrollWidth - nav.clientWidth;
    wrap.classList.toggle('can-l', nav.scrollLeft > 4); wrap.classList.toggle('can-r', nav.scrollLeft < max - 4); };
  nav.addEventListener('scroll', () => { edges(); updateUnread(); }, { passive: true }); window.addEventListener('resize', edges);
  $('#tabL').onclick = () => nav.scrollBy({ left: -nav.clientWidth * 0.7, behavior: 'smooth' });
  $('#tabR').onclick = () => nav.scrollBy({ left: nav.clientWidth * 0.7, behavior: 'smooth' });
  S.tabEdges = edges; setTimeout(edges, 50);
  $('#mottoBtn').onclick = openMotto; $('#crestBtn').onclick = openMotto;
  $('#main').innerHTML = `<div class="empty">Loading the pool…</div>`;
  try {
    const roster = await db.loadRoster().catch(() => ({}));
    for (const f of FAMILY) if (roster[f.key]) f.pool = roster[f.key];
    // Two people sharing a first initial (Jamie, Joe) get first + last initials ("JS", "JP"),
    // worked out from the private roster so last names never live in the public code.
    for (const f of FAMILY) {
      const same = FAMILY.filter(o => !o.shadow && o.short[0] === f.short[0]);
      const last = String(f.pool || '').trim().split(/\s+/).at(-1);
      if (!f.shadow && same.length > 1 && last && f.pool.includes(' ')) f.initial = (f.short[0] + last[0]).toUpperCase();
    }
    const settings = await db.loadDataset('settings').catch(() => null);
    S.settings = settings || { currentWeek: CURRENT_WEEK };
    const wk = settings?.currentWeek ?? CURRENT_WEEK;
    [S.league, S.week, S.bowls] = await Promise.all([db.loadDataset('league'), db.loadDataset(`week${wk}`), db.loadDataset('bowls').catch(() => null)]);
    canonBowls(S.bowls);
  } catch (err) { $('#main').innerHTML = `<div class="empty">Couldn't load pool data: ${esc(err.message)}</div>`; return; }
  if (!S.week) { $('#main').innerHTML = `<div class="empty">No data for this week yet.</div>`; return; }
  showBowlsTab();
  await Promise.all([refreshLive(), refreshSocial()]);
  db.subscribe(() => syncChat(),
    ({ on }) => { if (on) botWait('typing'); else if (S.botWait?.phase === 'typing') botWait(null); });
  const hash = location.hash.slice(1); if (['gameday', 'bowls', 'standings', 'h2h', 'lab', 'talk', 'history', 'admin', 'help'].includes(hash) && (hash !== 'bowls' || bowlsActive(S.bowls))) S.tab = hash;
  // Deep links: ?season=2024|all opens History on that season, ?profile=<name> opens a scouting report.
  const q = new URLSearchParams(location.search);
  if (q.get('season')) { S.histYr = q.get('season'); if (!hash) S.tab = 'history'; }
  render(); schedule();
  // These links are one-time instructions (often from a notification tap): read now, take them
  // out of the address so pull-to-refresh reloads the page you're on, not the card the link opened.
  // (Done before any card opens, so closing the card can't step back to the old address.)
  const once = ['game', 'bowl', 'notify', 'h2h', 'profile', 'season'].filter(k => q.has(k));
  if (once.length) { const u = new URL(location.href); once.forEach(k => u.searchParams.delete(k)); history.replaceState(history.state, '', u.pathname + u.search + (location.hash || '#' + S.tab)); }
  if (q.get('profile')) openProfile(q.get('profile'));
  // ?game=<pool number> opens a game card; ?h2h=debbie,jamie opens a rivalry card.
  if (q.get('game')) openGame(+q.get('game'));
  if (q.get('bowl') && S.bowls) openBowl(+q.get('bowl'));
  if (q.has('notify')) openNotifications();   // link from the "turn on notifications" email
  if (q.get('h2h')) { const [ha, hb] = q.get('h2h').split(','); if (fam(ha) && fam(hb)) openH2H(ha, hb); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { syncChat(); syncData(); refreshLive().then(() => { if (LIVE_TABS.has(S.tab) && !$('.modal')) render(); }); } });
  syncData(); setInterval(() => { if (!document.hidden) syncData(); }, 3 * 60e3);
  window.addEventListener('online', () => syncChat());
  setInterval(() => { if (!document.hidden) syncChat(); }, 20e3);
  chatSig = JSON.stringify([S.msgs.map(m => [m.id, m.body]), S.reacts]);
}
function go(tab) { countTab(tab); S.tab = tab; history.replaceState(history.state, '', '#' + tab); render(); window.scrollTo({ top: 0 }); }

// Model + simulation are recomputed whenever scores/lines refresh or new picks arrive.
function simEntries() {
  // Every family member (projected from their history if their picks aren't in), the shadow card,
  // and any other league entries whose picks have been uploaded.
  const famNames = new Set(FAMILY.map(f => f.pool).filter(Boolean));
  const fam = entries().map(e => ({ key: e.f.key, label: e.f.shadow ? "Tarun's shadow card" : e.f.short, group: e.f.shadow ? 'shadow' : 'family', name: e.f.pool, conf: e.picks?.conf }))
    .filter(e => e.conf || e.group === 'family');
  const lg = Object.entries(S.week.picks || {}).filter(([n]) => !famNames.has(n)).map(([name, p]) => ({ key: 'lg:' + name, label: name, group: 'league', name, conf: p.conf }));
  return [...fam, ...lg];
}
function recompute() {
  S.week.research = buildModel(S.week, S.live);
  const ents = simEntries();
  S.field = S.league ? fieldModel(S.league, S.week.week) : null;
  if (!ents.some(e => e.conf)) { S.sim = null; S.simPending = false; simSeq++; return; }
  simulate(ents);
}
// The simulation runs in a background worker (js/sim-worker.js) so the screen stays responsive; the
// page keeps showing the previous odds until the new ones arrive, then redraws. Browsers without
// module workers (or if the worker fails) run it here as before.
let simWorker = null, simSeq = 0;
function simulate(ents) {
  const id = ++simSeq; S.simPending = true;
  const runHere = () => { if (id !== simSeq) return; S.sim = simulateWeek(S.week, S.live, S.week.research, ents, 5000, S.field); S.simPending = false; };
  if (simWorker === null) {
    try {
      simWorker = new Worker(new URL('./sim-worker.js', import.meta.url), { type: 'module' });
      simWorker.onmessage = e => {
        if (e.data.id !== simSeq) return;   // a newer calculation is on its way
        if (e.data.error) { simWorker = false; runHere(); } else { S.sim = e.data.sim; S.simPending = false; }
        simDrawn();
      };
      simWorker.onerror = () => { simWorker = false; runHere(); simDrawn(); };
    } catch { simWorker = false; }
  }
  if (!simWorker) { runHere(); return; }
  simWorker.postMessage({ id, week: S.week, live: [...S.live], research: S.week.research, ents, n: 5000, field: S.field });
}
// New odds arrived: redraw what shows them (not the chat or history, and not mid-typing).
function simDrawn() {
  if (!S.started) return;
  if ($('.modal')) refreshOpenModal(); else if (LIVE_TABS.has(S.tab)) render();
}
// The latest market line for a game, and how far it has moved from the pool's printed spread.
// null when ESPN has no DraftKings line (the cover chance is then a 50/50 placeholder).
function marketNow(g) {
  const r = S.week.research?.[g.fav_no]; if (!r || r.noMarket || !Number.isFinite(r.line)) return null;
  const line = `${r.line > 0 ? '−' : '+'}${fmtHalf(Math.abs(r.line))}`, d = r.line - g.spread;
  const move = d === 0 ? 'same as the sheet' : `${fmtHalf(Math.abs(d))} toward ${d > 0 ? g.fav : g.dog} since the sheet`;
  return { line, d, move, p: r.p };
}
function raceLine(f) {
  if (!S.sim && S.simPending && fam(f.key) && entries().some(e => e.f.key === f.key && e.picks)) return `<div class="meta race"><span class="calculating">🏆 Calculating odds…</span></div>`;
  const se = S.sim?.entries.find(x => x.key === f.key); if (!se || !se.picked) return '';
  const lg = se.league ? `<div class="meta race"><span>🏟️ League: about #${se.league.weekRank} this week · top-10 ${pct(se.league.pTop10)}</span></div>` : '';
  if (se.pWin != null) return `<div class="meta race"><span>🏆 Win week <b>${pct(se.pWin)}</b></span></div>${lg}`;
  const vsShadow = !f.shadow && S.sim.h2h?.[f.key]?.tarun;
  return (vsShadow != null && !f.shadow ? `<div class="meta race"><span>⚔️ Beats shadow <b>${pct(vsShadow)}</b></span></div>` : '') + lg;
}
const simLabel = key => key === 'tarun' ? "Tarun's shadow card" : key === 'family' ? 'The family' : (fam(key)?.short || key.replace(/^lg:/, ''));
// Demo mode: overlay a staged game state (demo-data/live.json) on top of the real ESPN feed.
async function applyDemoLive() {
  const staged = await db.loadDataset('live'); if (!staged) return;
  for (const [id, st] of Object.entries(staged)) {
    const cur = S.live.get(id) || { teams: {} };
    const g = S.week.games.find(x => x.espn?.id === id); if (!g) continue;
    const teams = { ...cur.teams };
    teams[g.espn.espnFav] = { ...(teams[g.espn.espnFav] || {}), score: st.fav };
    teams[g.espn.espnDog] = { ...(teams[g.espn.espnDog] || {}), score: st.dog };
    S.live.set(id, { ...cur, state: st.state, completed: st.state === 'post', detail: st.detail, period: st.period ?? 4, clock: st.clock, clockSec: st.clockSec ?? 0, teams, situation: st.last ? { last: st.last } : null });
  }
}
async function refreshLive() {
  const [live] = await Promise.all([fetchLive(S.week), refreshBowlLive().catch(err => console.warn('bowl scores', err))]);
  S.live = live; S.lastLive = new Date();
  if (db.DEMO) await applyDemoLive();
  // Local preview only: ?voidgame=<pool no> pretends that game was postponed, to check how it shows.
  if (db.LOCAL) { const v = +new URLSearchParams(location.search).get('voidgame'); const vg = v && S.week.games.find(x => x.fav_no === v || x.dog_no === v);
    if (vg?.espn) S.live.set(vg.espn.id, { ...(S.live.get(vg.espn.id) || { teams: {} }), state: 'post', completed: false, voided: true, detail: 'Postponed' }); }
  recompute();
  const n = new Set([...S.live, ...S.bowlLive].filter(([, s]) => s.state === 'in').map(([id]) => id)).size;
  $('#liveDot').classList.toggle('on', n > 0);
  $('#liveTxt').textContent = n ? `${n} live` : `updated ${S.lastLive.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}
// Uploaded data (pick sheets, standings totals, settings) changes a few times a week. Open pages
// check every 3 minutes (and on return to the page) and reload whatever changed, so nobody has to
// refresh to see newly uploaded picks. A new current week reloads the page.
let dataStamps = null;
async function syncData() {
  const wkKey = `week${S.week.week}`, keys = ['settings', 'league', wkKey, 'bowls'];
  let st; try { st = await db.datasetStamps(keys); } catch { return; }
  if (!st) return;
  if (!dataStamps) { dataStamps = st; return; }
  const changed = keys.filter(k => st[k] && st[k] !== dataStamps[k]); dataStamps = st;
  if (!changed.length) return;
  try {
    if (changed.includes('settings')) {
      const s = await db.loadDataset('settings');
      if (s && s.currentWeek != null && s.currentWeek !== S.week.week) { location.reload(); return; }
      if (s) S.settings = s;
    }
    if (changed.includes('league')) { const l = await db.loadDataset('league'); if (l) S.league = l; }
    if (changed.includes(wkKey)) { const w = await db.loadDataset(wkKey); if (w) S.week = w; }
    if (changed.includes('bowls')) { const b = await db.loadDataset('bowls'); if (b) { S.bowls = canonBowls(b); bowlFullAt = 0; await refreshBowlLive().catch(() => {}); showBowlsTab(); } }
  } catch { return; }
  if (S.hist) S.ctx = buildContext({ archives: S.hist, league: S.league });   // scouting "neighborhood" uses this season's standings
  recompute();
  if ($('.modal')) refreshOpenModal(); else if (LIVE_TABS.has(S.tab)) render();
}

async function refreshSocial() {
  // A failed fetch (weak signal) keeps what's on screen rather than emptying the chat.
  const got = await Promise.all([db.listMessages(), db.listReactions()]).catch(() => null);
  if (got) [S.msgs, S.reacts] = got;
}
// Fetch the chat and update whatever shows it. Realtime pushes changes instantly, but phones drop
// that connection when the screen locks or the app is in the background, and nothing is replayed
// afterwards; so this also runs on return to the page, on reconnect, and every 20 s while visible.
// It only redraws Smack Talk when something actually changed.
let chatSig = '';
async function syncChat() {
  await refreshSocial();
  const sig = JSON.stringify([S.msgs.map(m => [m.id, m.body]), S.reacts]);
  const changed = sig !== chatSig; chatSig = sig;
  if (changed) botReplied();
  if (changed && S.tab === 'talk' && !$('.modal')) render(); else updateUnread();
}
// Tabs that show live scores and odds redraw on each refresh; the rest (Help, History, Smack Talk,
// Upload) keep what the reader has open.
const LIVE_TABS = new Set(['gameday', 'bowls', 'standings', 'h2h', 'lab']);
function schedule() {
  clearTimeout(S.timer);
  const anyLive = [...S.live.values()].some(s => s.state === 'in');
  const soon = [...S.week.games, ...(bowlsActive(S.bowls) ? S.bowls.games : [])].some(g => g.espn && Math.abs(new Date(g.espn.kickoff) - Date.now()) < 20 * 60e3)
    || [...S.bowlLive.values()].some(s => s.state === 'in');
  S.timer = setTimeout(async () => { await refreshLive(); if ($('.modal')) refreshOpenModal(); else if (LIVE_TABS.has(S.tab)) render(); schedule(); }, anyLive || soon ? 45e3 : 5 * 60e3);
}
let modalRefresher = null;
function refreshOpenModal() { modalRefresher?.(); }

// ============================================================ model
const GB = () => indexGames(S.week);
function entries() {
  // Family entries with picks this week, plus the shadow card.
  return FAMILY.map(f => {
    const picks = f.shadow ? S.week.shadow : (f.pool ? S.week.picks?.[f.pool] : null);
    return { f, picks, grade: picks ? gradeEntry(picks, S.week, S.live) : null };
  });
}
// On-screen league label: "College" rather than the sheet's "CFB".
const leagueName = g => (g.league === 'CFB' ? 'College' : g.league || '');
function allEntriesForGame(g) {
  const out = { fav: [], dog: [] };
  for (const e of entries()) if (e.picks) for (const [c, no] of Object.entries(e.picks.conf)) {
    if (no === g.fav_no) out.fav.push({ e, conf: +c }); if (no === g.dog_no) out.dog.push({ e, conf: +c });
  }
  for (const k of ['fav', 'dog']) out[k].sort((a, b) => b.conf - a.conf);
  return out;
}
function leagueTable() {
  const L = S.league; if (!L) return { rows: [], weeks: 0 };
  const weeks = Math.max(0, ...L.members.map(m => m.weeks.reduce((w, v, i) => v != null ? i + 1 : w, 0)));
  const curW = S.week.week;
  const rows = L.members.map(m => {
    const f = famByPool(m.name);
    const official = m.weeks.slice(0, weeks);
    const cur = m.weeks[curW - 1];
    const picks = S.week.picks?.[m.name];
    const gr = cur == null && picks ? gradeEntry(picks, S.week, S.live) : null;
    const liveCur = gr ? gr.banked : null;
    const total = official.reduce((a, v) => a + (v || 0), 0);
    // Games left this week (live ones count, called-off ones don't) and the confidence points riding on them.
    // Official week score: nothing left. No picks loaded: unknown (null).
    const left = gr ? gr.rows.filter(x => ['pending', 'winning', 'losing'].includes(x.status)).length : cur != null ? 0 : null;
    const inPlay = gr ? gr.maxPossible - gr.banked : cur != null ? 0 : null;
    const bowls = S.bowls || m.bowls != null ? bowlPointsFor(m.name) : null;   // bowl pool points (official, or graded from picks)
    return { name: m.name, f, weeks: official, cur: cur ?? liveCur, curLive: cur == null && liveCur != null, total, withCur: total + (cur == null ? (liveCur || 0) : 0), left, inPlay,
      bowls, season: total + (bowls?.pts || 0) };
  });
  const rk = ranks(rows.map(r => r.total)); rows.forEach((r, i) => r.rank = rk[i]);
  const wr = []; for (let w = 0; w < weeks; w++) { const rr = ranks(rows.map(r => r.weeks[w])); rows.forEach((r, i) => (r.wrank ??= [])[w] = rr[i]); wr.push(rr); }
  rows.forEach(r => r.rankLabel = (rows.filter(o => o.total === r.total).length > 1 ? 'T-' : '#') + r.rank);
  rows.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  // Bowl points are only comparable across the league once most entries have them (the commissioner's
  // totals or the bowl matrix). Until then they're provisional: the family's own, graded from their picks.
  const bowlKnown = rows.filter(r => r.bowls).length, bowlFull = bowlKnown >= 0.8 * rows.length;
  return { rows, weeks, n: rows.length, leader: rows[0]?.total ?? 0, bowlKnown, bowlFull };
}
function shadowRow() {
  const f = FAMILY.find(x => x.shadow); const sc = S.league?.shadowScores || {};
  const g = S.week.shadow ? gradeEntry(S.week.shadow, S.week, S.live) : null;
  const weeks = []; for (let w = 1; w <= (leagueTable().weeks || 0); w++) weeks.push(sc[w] ?? null);
  return { f, weeks, cur: g ? g.banked : null, total: weeks.reduce((a, v) => a + (v || 0), 0), since: Object.keys(sc).length ? Math.min(...Object.keys(sc).map(Number)) : S.week.week };
}
const pctile = (rank, n) => Math.round(100 * (n - rank) / Math.max(1, n - 1));

// ============================================================ render
// ---------- unread Smack Talk ----------
// Per device: the time of the newest message this browser has shown in Smack Talk. New messages
// from others badge the tab (an "@" when someone mentions you), pulse it, and count in the page title.
const seenKey = () => `sp.chatSeen.${S.user?.key}`;
const msgTime = m => Date.parse(m.at) || 0;
function chatSeen() { try { const v = localStorage.getItem(seenKey()); return v == null ? null : +v; } catch { return S.chatSeenMem ?? null; } }
function markChatSeen() {
  const t = Math.max(0, ...S.msgs.map(msgTime));
  try { localStorage.setItem(seenKey(), String(t)); } catch { /* private mode: remember for this visit */ }
  S.chatSeenMem = t;
}
function updateUnread() {
  const btn = $('#tabs button[data-tab="talk"]'); if (!btn || !S.user) return;
  if (chatSeen() == null || (S.tab === 'talk' && !document.hidden)) markChatSeen();   // first visit on this device, or reading now
  const seen = chatSeen() ?? 0, me = fam(S.user.key);
  const tag = me ? new RegExp(`@(${me.short}|all)\\b`, 'i') : null;
  const fresh = S.msgs.filter(m => msgTime(m) > seen && m.who !== S.user.key);
  const n = fresh.length, mention = !!tag && fresh.some(m => tag.test(m.body));
  btn.querySelector('.tab-badge')?.remove();
  btn.classList.toggle('has-new', n > 0); btn.classList.toggle('has-mention', mention);
  if (n) btn.insertAdjacentHTML('beforeend', `<span class="tab-badge" aria-label="${n} unread${mention ? ', you were mentioned' : ''}">${mention ? '@' : n > 9 ? '9+' : n}</span>`);
  if (n > (S.unreadN || 0)) { btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse'); }   // restart the pulse
  S.unreadN = n;
  document.title = n ? `(${n}) Smelley Pool` : 'Smelley Pool';
  // Unread count on the app icon (installed app on iPhone, Android and desktop, where supported).
  try { if ('setAppBadge' in navigator) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch?.(() => {}); } catch { /* not supported */ }
  // On a phone the tab may be scrolled out of view: put a dot on the arrow that points to it.
  const nav = $('#tabs'), mid = btn.offsetLeft + btn.offsetWidth / 2;
  $('#tabL')?.classList.toggle('has-new', n > 0 && mid < nav.scrollLeft + 20);
  $('#tabR')?.classList.toggle('has-new', n > 0 && mid > nav.scrollLeft + nav.clientWidth - 20);
}

function render() {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  document.body.classList.toggle('talk-mode', S.tab === 'talk');
  const activeTab = $('#tabs button.on');
  if (activeTab) { const nav = $('#tabs'); nav.scrollTo({ left: activeTab.offsetLeft - (nav.clientWidth - activeTab.offsetWidth) / 2, behavior: 'smooth' }); }
  setTimeout(() => S.tabEdges?.(), 400);
  const views = { gameday: viewGameDay, bowls: viewBowls, standings: viewStandings, h2h: viewH2H, lab: viewLab, talk: viewTalk, history: viewHistory, admin: viewAdmin, help: viewHelp };
  (views[S.tab] || viewGameDay)();
  updateUnread();
}
function title(t, sub = '') { return `<div class="section-title"><h2>${t}</h2>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`; }
// "How to read this" panel at the top of a screen. Open on someone's first visit to that screen (remembered on
// their device), closed after; within a visit it stays however they left it, even as live scores redraw the page.
function howTo(id, heading, items, helpId) {
  S.howOpen ??= {};
  if (!(id in S.howOpen)) {
    let seen = false;
    try { seen = !!localStorage.getItem('sp.howSeen.' + id); localStorage.setItem('sp.howSeen.' + id, '1'); } catch { /* private mode: open each visit */ }
    S.howOpen[id] = !seen;
  }
  return `<details class="panel insight how howto" data-how="${id}" ${S.howOpen[id] ? 'open' : ''}><summary><h3 style="display:inline">${heading}</h3></summary>
    <ul class="tight">${items.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>${helpId ? `<p class="note"><a href="#" data-help="${helpId}">More in Help →</a></p>` : ''}</details>`;
}
document.addEventListener('toggle', e => { const d = e.target; if (d?.dataset?.how) (S.howOpen ??= {})[d.dataset.how] = d.open; }, true);
document.addEventListener('click', e => {
  const a = e.target.closest?.('[data-help]'); if (!a) return;
  e.preventDefault(); const id = a.dataset.help;
  (S.helpOpen ??= new Set()).add(id); S.helpQ = ''; $('.modal')?.remove(); go('help');
  setTimeout(() => document.getElementById('help-' + id)?.scrollIntoView({ block: 'start' }), 50);
});
// Tap a table heading with data-explain (phones have no hover tooltips): its meaning shows under the table.
document.addEventListener('click', e => {
  const th = e.target.closest?.('th[data-explain]'); if (!th) return;
  const out = $('#thExplain'); if (out) out.innerHTML = `<b>${esc(th.textContent.trim())}</b>: ${esc(th.dataset.explain)}`;
});

// ------------------------------------------------------------ GAME DAY
function viewGameDay() {
  const T = leagueTable();
  const cards = entries().map(({ f, picks, grade }) => {
    const row = T.rows.find(r => r.f === f);
    const pips = grade ? grade.rows.map(r => `<span class="pip ${r.status}" title="${r.conf}: ${esc(r.g ? sideName(r.g, r.side) : '#' + r.no)}">${r.conf}</span>`).join('') : '';
    const season = f.shadow ? `<span class="shadow-tag">shadow · unofficial</span>` : row ? `Season ${row.rankLabel} of ${T.n} · ${row.total} pts` : '';
    return `<div class="panel fcard clickable" tabindex="0" style="--c:${f.color}" data-member="${f.key}">
      <div class="who">${avatar(f)}<div>${esc(f.short)}<br><small>${f.shadow ? 'Watson–Tarun' : esc(f.pool)}</small></div></div>
      ${grade ? `<div class="big">${grade.banked}<span> pts banked</span></div>
        <div class="meta"><span>Live +${grade.liveNow}</span><span>Max ${grade.maxPossible}</span><span>Exp ${fmt1(grade.expected)}</span></div>${raceLine(f)}
        <div class="pips">${pips}</div>${grade.partial ? `<div class="muted" style="font-size:12px;margin-top:4px">Partial card: ${10 - grade.missingConf.length} of 10 picks in</div>` : ''}` : `<div class="none">Picks not in yet</div>`}
      <div class="rankline">${season}</div></div>`;
  }).join('');
  const how = howTo('gameday', 'ℹ️ How to read Game Day', [
    `One card per family member for week ${S.week.week}. <b>pts banked</b> = points already won. <b>Live +N</b> = points on games being played that are covering right now (not locked in yet). <b>Max</b> = the most they can still finish with. <b>Exp</b> = a best guess at the final score.`,
    `The numbered boxes are the picks, 10 points on the left down to 1: <b>solid green</b> won, <b>red crossed out</b> lost, <b>green outline</b> covering right now, <b>orange outline</b> not covering right now, <b>grey</b> not started.`,
    `Every pick is graded against <b>the pool's printed spread</b>, not today's betting line, so a team can win the game and still lose the pick.`,
    `<b>Season</b> on each card is the official league rank from the commissioner's weekly totals; this week's live points don't move it until the week is official.`,
  ], 'family-card');
  $('#main').innerHTML = `${bowlStrip()}${title(`Week ${S.week.week} family scoreboard`, 'Tap anyone for their card')}
    ${how}
    <div class="grid fam">${cards}</div>
    ${title('Lead Watch', `${esc(MOTTO_EN)}. Live games where a family pick is on the line`)}
    <div class="leadwatch" id="lw">${leadWatch()}</div>
    ${title('The slate', `${S.week.games.length} games, graded against the pool's printed spreads`)}
    <div class="filters" id="slateFilters">${[['family', 'Family picks'], ['all', 'All games'], ['live', 'Live'], ['nfl', 'NFL'], ['cfb', 'College'], ['final', 'Final']]
      .map(([k, l]) => `<button class="chip ${S.slateFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div id="slate">${slate()}</div>`;
  $$('[data-member]').forEach(el => { el.onclick = () => openMember(el.dataset.member); el.onkeydown = e => e.key === 'Enter' && el.click(); });
  $$('#slateFilters button').forEach(b => b.onclick = () => { S.slateFilter = b.dataset.f; viewGameDay(); });
  $('#bowlStrip')?.addEventListener('click', () => go('bowls'));
  bindGames();
}
function bindGames() { $$('[data-game]').forEach(el => { el.onclick = () => openGame(+el.dataset.game); el.onkeydown = e => e.key === 'Enter' && el.click(); }); }

function leadWatch() {
  const items = [];
  for (const g of S.week.games) {
    const on = allEntriesForGame(g); if (!on.fav.length && !on.dog.length) continue;
    const st = gameState(g, S.live, S.week.research);
    if (st.state === 'in') items.push({ g, st, on, sort: 0 });
    else if (st.state === 'post') { const cush = Math.abs(st.margin - g.spread); if (cush <= 3.5 && Date.now() - new Date(g.espn.kickoff) < 30 * 3600e3) items.push({ g, st, on, sort: 1, close: true }); }
  }
  if (!items.length) {
    const next = S.week.games.filter(g => { const on = allEntriesForGame(g); return (on.fav.length || on.dog.length) && gameState(g, S.live).state === 'pre'; })
      .sort((a, b) => new Date(a.espn.kickoff) - new Date(b.espn.kickoff)).slice(0, 6);
    if (!next.length) return `<div class="panel empty" style="flex:1">No family games live right now.</div>`;
    return next.map(g => { const on = allEntriesForGame(g);
      return `<div class="panel lw clickable" data-game="${g.fav_no}"><div class="hd"><span>${leagueName(g)} · kicks in ${until(g.espn.kickoff)}</span><span>${etTime(g.espn.kickoff)}</span></div>
      <div class="sc"><span style="font-size:14px">${esc(g.fav)} −${fmtHalf(g.spread)}</span></div><div class="sc"><span style="font-size:14px">${esc(g.dog)} +${fmtHalf(g.spread)}</span></div>
      <div class="picks">${[...on.fav, ...on.dog].map(p => pickChip(p, g)).join('')}</div></div>`; }).join('');
  }
  items.sort((a, b) => a.sort - b.sort);
  return items.map(({ g, st, on, close }) => {
    const favCover = st.margin > g.spread; const cushion = Math.abs(st.margin - g.spread);
    const leader = favCover ? g.fav : g.dog;
    const head = st.state === 'post' ? `Final: ${esc(leader)} covered by ${fmtHalf(cushion)}${close ? ' (photo finish)' : ''}` : `${esc(leader)} covering by ${fmtHalf(cushion)}`;
    const picks = [...on.fav.map(p => ({ ...p, s: 'fav' })), ...on.dog.map(p => ({ ...p, s: 'dog' }))];
    const lines = picks.map(p => {
      const c = p.s === 'fav' ? st.margin - g.spread : g.spread - st.margin;
      let txt, cls;
      if (st.state === 'post') { txt = c > 0 ? `banked ${p.conf}` : `lost ${p.conf}`; cls = c > 0 ? 'safe' : 'gone'; }
      else if (c > 0) { txt = c < 8 ? `up ${fmtHalf(c)}. Not safe` : c < 14 ? `up ${fmtHalf(c)}. Breathing room` : `up ${fmtHalf(c)}. Looks safe (famous last words)`; cls = c < 8 ? 'danger' : 'safe'; }
      else { txt = `needs ${fmtHalf(-c)} to cover`; cls = 'gone'; }
      return `<div class="verdict ${cls}">${avatar(p.e.f)} ${esc(p.e.f.short)} (${p.conf}): ${txt}</div>`;
    }).join('');
    return `<div class="panel lw clickable" data-game="${g.fav_no}">
      <div class="hd"><span>${leagueName(g)} · ${esc(st.detail)}</span><span>${st.state === 'pre' && st.noMarket ? 'no market line yet' : `cover ${pct(st.pFav)} / ${pct(1 - st.pFav)}`}</span></div>
      <div class="sc"><span style="font-size:14px">${esc(g.fav)} −${fmtHalf(g.spread)}</span><span>${st.favScore}</span></div>
      <div class="sc"><span style="font-size:14px">${esc(g.dog)} +${fmtHalf(g.spread)}</span><span>${st.dogScore}</span></div>
      <div class="muted" style="font-size:12px;margin-bottom:4px">${head}</div>${lines}</div>`;
  }).join('');
}
function pickChip({ e, conf }, g, side) {
  const r = e.grade?.rows.find(x => x.conf === conf);
  const cls = r?.status === 'won' ? 'won' : r?.status === 'lost' ? 'lost' : '';
  return `<span class="pk ${cls} ${e.f.shadow ? 'shadowpk' : ''}" title="${esc(e.f.short)}: ${conf} on ${esc(sideName(g, r?.side ?? side ?? 'fav'))}">${avatar(e.f)}${conf}</span>`;
}

function slate() {
  const f = S.slateFilter;
  const games = S.week.games.filter(g => {
    const on = allEntriesForGame(g); const st = gameState(g, S.live);
    if (f === 'family') return on.fav.length || on.dog.length;
    if (f === 'live') return st.state === 'in'; if (f === 'final') return st.state === 'post';
    if (f === 'nfl') return g.league === 'NFL'; if (f === 'cfb') return g.league === 'CFB'; return true;
  }).sort((a, b) => new Date(a.espn?.kickoff) - new Date(b.espn?.kickoff) || a.fav_no - b.fav_no);
  if (!games.length) return `<div class="panel empty">${f === 'family' ? 'No family picks loaded for this week yet.' : 'Nothing here right now.'}</div>`;
  let out = '', day = '';
  for (const g of games) {
    const d = g.espn ? etDay(g.espn.kickoff) : g.day;
    if (d !== day) { out += `<div class="day-hd">${esc(d.toUpperCase())}</div>`; day = d; }
    out += gameRow(g);
  }
  return out;
}
function gameRow(g) {
  const st = gameState(g, S.live, S.week.research); const on = allEntriesForGame(g);
  const played = st.state === 'in' || st.state === 'post';
  const favCov = played && st.margin > g.spread, dogCov = played && !favCov;
  const team = (side, cov) => {
    const nm = side === 'fav' ? g.fav : g.dog, logo = side === 'fav' ? g.espn?.favLogo : g.espn?.dogLogo, no = side === 'fav' ? g.fav_no : g.dog_no;
    return `<div class="team ${cov ? 'cover' : ''}">${logo ? `<img src="${logo}" alt="" loading="lazy">` : ''}<span class="nm">${esc(nm)}</span>
      <span class="sp">${sideSpread(g, side)}</span>${g.home === side ? '<span class="home">HOME</span>' : ''}<span class="pn">#${no}</span></div>`;
  };
  const mid = st.state === 'void'
    ? `<div class="score void-tag">${esc(st.detail.toUpperCase())}</div><div class="st">Called off: picks on it can be swapped</div>`
    : st.state === 'pre'
    ? `<div class="score" style="font-size:14px">${etTime(g.espn?.kickoff)}</div><div class="st">${esc(leagueName(g))}${S.live.get(g.espn?.id)?.broadcast ? ' · ' + esc(S.live.get(g.espn.id).broadcast) : ''}</div>`
    : `<div class="score">${st.favScore}–${st.dogScore}</div><div class="st ${st.state === 'in' ? 'in' : ''}">${esc(st.detail)}</div>
       <div class="coverbar" title="${esc(g.fav)} cover chance ${pct(st.pFav)}"><i style="left:0;width:${st.pFav * 100}%"></i></div>`;
  const hookNote = st.state === 'post' && Math.abs(st.margin - g.spread) === 0.5 ? `<div class="hook">DECIDED BY THE HOOK</div>` : '';
  return `<div class="panel game clickable" tabindex="0" data-game="${g.fav_no}">
    <div class="side">${team('fav', favCov)}<div class="picks">${on.fav.map(p => pickChip(p, g, 'fav')).join('')}</div></div>
    <div class="mid">${mid}${hookNote}</div>
    <div class="side r">${team('dog', dogCov)}<div class="picks">${on.dog.map(p => pickChip(p, g, 'dog')).join('')}</div></div></div>`;
}

// ------------------------------------------------------------ STANDINGS
// "Around the league": storylines from the official weekly scores (js/storylines.js).
function aroundTheLeague() {
  const L = leagueStorylines(S.league, FAMILY); if (!L) return '';
  const who = n => { const f = famOf(n); return f ? `${avatar(f)} <b>${esc(f.short)}</b>` : nameLink(n); };
  const mv = x => `${who(x.name)} <span class="muted">#${x.from}→#${x.to}</span>`;
  const arrow = f => f.prev == null ? '' : f.prev === f.rank ? '<span class="muted">–</span>' : f.prev > f.rank ? `<span class="delta up">▲${f.prev - f.rank}</span>` : `<span class="delta dn">▼${f.rank - f.prev}</span>`;
  const famRows = [...L.family].sort((a, b) => a.rank - b.rank).map(f => `<div class="stat-row"><span>${avatar(fam(f.key))} ${esc(f.short)} <span class="muted">#${f.rank}</span> ${arrow(f)}</span><span class="num">wk ${f.week ?? '–'} <span class="muted">(#${f.weekRank ?? '–'})</span></span></div>`).join('');
  return `${title(`Around the league`, `Storylines through week ${L.week}, from the official scores`)}
    <div class="grid two">
      <div class="panel insight"><h3>👑 The lead</h3><p>${L.current.names.map(who).join(' and ')} ${L.current.names.length > 1 ? 'share' : 'leads'} with <b>${L.current.total}</b>${L.lead != null ? `, ${L.lead} ahead` : ''}. ${L.heldSince === 1 ? 'In front since week 1.' : `In front since week ${L.heldSince}.`}</p>
        <p class="note">Lead changes this season: ${L.changes.length ? L.changes.map(w => 'week ' + w).join(', ') : 'none'}. Best single week so far: ${L.best.map(b => `${who(b.name)} ${b.s} (wk ${b.week})`).join(', ')}.</p></div>
      <div class="panel insight"><h3>🏆 Week ${L.week}</h3><p>Top scores: ${L.top.map(x => `${who(x.name)} ${x.s}`).join(' · ')}</p><p class="note">League average ${fmt1(L.weekAvg)}. The family beat the rest of the league's average in ${L.beatN} of ${L.week} weeks.</p></div>
      ${L.climbers.length ? `<div class="panel insight"><h3>📈 Movers in week ${L.week}</h3><p>Up: ${L.climbers.map(mv).join(' · ')}</p><p>Down: ${L.fallers.map(mv).join(' · ') || '–'}</p></div>` : ''}
      <div class="panel insight"><h3>🏠 The family</h3>${famRows}<p class="note">Arrows: season-rank change from last week. "wk": week ${L.week} score and rank that week.</p></div>
    </div>`;
}
const STAND_SORTS = { season: 'Season', week: 'This week (W#)', left: 'Games left', withweek: 'Season + this week', withbowls: 'Weeks + bowls' };
function viewStandings() {
  const T = leagueTable(); const sh = shadowRow(); const cw = S.week.week;
  const wkCols = Array.from({ length: T.weeks }, (_, i) => `W${i + 1}`);
  const q = S.search.toLowerCase();
  const rows = T.rows.filter(r => (!S.famOnly || r.f) && (!q || r.name.toLowerCase().includes(q)));
  // Sort: season rank (default), this week's points, games left this week, or season total + this week.
  // The # column stays the season rank. Entries with nothing known for the week sort last.
  const showBowls = bowlOn() || T.rows.some(r => r.bowls?.official);
  const seasonOk = showBowls && T.bowlFull;   // Season column and Weeks + bowls sort only once bowl points cover the league
  const sort = STAND_SORTS[S.standSort] && (S.standSort !== 'withbowls' || seasonOk) ? S.standSort : 'season';
  const unknownLast = (a, b) => (a == null) - (b == null);
  const by = {
    week: (a, b) => unknownLast(a.cur, b.cur) || (b.cur ?? 0) - (a.cur ?? 0),
    left: (a, b) => unknownLast(a.left, b.left) || (b.left ?? 0) - (a.left ?? 0) || (b.inPlay ?? 0) - (a.inPlay ?? 0),
    withweek: (a, b) => b.withCur - a.withCur,
    withbowls: (a, b) => b.season - a.season,
  }[sort];
  if (by) rows.sort((a, b) => by(a, b) || a.rank - b.rank || a.name.localeCompare(b.name));
  const showLeft = T.rows.some(r => r.left > 0);
  const withMode = sort === 'withweek', leadWith = Math.max(0, ...T.rows.map(r => r.withCur));
  const bowlMode = sort === 'withbowls', leadSeason = Math.max(0, ...T.rows.map(r => r.season));
  const bowlCell = r => r.bowls ? `${r.bowls.pts}${r.bowls.official ? '' : '<span class="muted">*</span>'}` : '<span class="muted">–</span>';
  const tr = r => `<tr class="row ${r.f ? 'fam' : ''}" style="--c:${r.f?.color || 'transparent'}" data-name="${esc(r.name)}">
    <td class="num">${r.rankLabel.replace("#", "")}</td><td class="l nm-cell">${r.f ? avatar(r.f) + ' ' : ''}${esc(r.name)}</td>
    ${r.weeks.map((v, i) => `<td class="num wk" title="Week rank ${r.wrank?.[i] ?? '–'}">${v ?? '–'}</td>`).join('')}
    <td class="num">${r.cur == null ? '<span class="muted">–</span>' : `${r.cur}${r.curLive ? '<span class="muted">*</span>' : ''}`}</td>
    ${showLeft ? `<td class="num left-cell">${r.left == null ? '<span class="muted">–</span>' : r.left ? `${r.left} <span class="muted">· ${r.inPlay}</span>` : '<span class="muted">0</span>'}</td>` : ''}
    <td class="num">${withMode ? `<b>${r.withCur}</b>` : bowlMode ? r.total : `<b>${r.total}</b>`}</td>${showBowls ? `<td class="num">${bowlCell(r)}</td>` : ''}${seasonOk ? `<td class="num">${bowlMode ? `<b>${r.season}</b>` : r.season}</td>` : ''}
    <td class="num muted">${bowlMode ? (r.season === leadSeason ? '—' : '−' + (leadSeason - r.season)) : withMode ? (r.withCur === leadWith ? '—' : '−' + (leadWith - r.withCur)) : r.rank === 1 ? '—' : '−' + (T.leader - r.total)}</td><td class="num pc">${pctile(r.rank, T.n)}</td></tr>`;
  const ghost = `<tr class="ghost row" style="--c:${sh.f.color}" data-member="tarun"><td>—</td><td class="l nm-cell">${avatar(sh.f)} Shadow card <span class="shadow-tag">unofficial</span></td>
    ${sh.weeks.map(v => `<td class="num wk">${v ?? '–'}</td>`).join('')}<td class="num">${sh.cur ?? '–'}<span class="muted">*</span></td>${showLeft ? '<td></td>' : ''}<td class="num">${withMode ? sh.total + (sh.cur || 0) : sh.total}</td>${showBowls ? '<td></td>' : ''}${seasonOk ? '<td></td>' : ''}<td class="muted">since W${sh.since}</td><td class="pc"></td></tr>`;

  const fams = T.rows.filter(r => r.f);
  const cols = Array.from({ length: T.weeks }, (_, w) => T.rows.map(r => r.weeks[w]));
  const cumul = r => { let s = 0; return r.weeks.map(v => (s += v || 0)); };
  const medCum = Array.from({ length: T.weeks }, (_, w) => median(T.rows.map(r => cumul(r)[w])));
  const top10 = Array.from({ length: T.weeks }, (_, w) => { const s = T.rows.map(r => cumul(r)[w]).sort((a, b) => b - a); return s[9]; });

  const liveWk = T.rows.some(r => r.curLive);
  const how = howTo('standings', 'ℹ️ How to read the standings', [
    `<b>What it ranks:</b> each entry's weekly points added up, weeks 1–${T.weeks}, from the commissioner's official totals. <b>#</b> is the rank (<b>T-</b> means tied), <b>Back</b> is points behind first place, and <b>Pctl</b> is the share of the league you're ahead of (90 = ahead of 90%).`,
    liveWk ? `<b>W${cw}</b> is this week so far, live from ESPN for the picks we have (marked *). It doesn't change anyone's rank until the commissioner posts the week's official scores.` : '',
    showLeft ? `<b>Left</b> is games still to play this week · the points riding on them ("3 · 17" = 3 games, 17 points).` : '',
    showBowls && !seasonOk ? `<b>Bowls* are provisional.</b> Only ${T.bowlKnown} of ${T.n} entries have bowl picks loaded (mostly the family), so bowl points don't change anyone's rank yet. Once the commissioner's bowl results are in, a <b>Season</b> column (weeks + bowls, the league's Guru Season total) and a <b>Weeks + bowls</b> sort appear.` : '',
    seasonOk ? `<b>Season</b> is weeks + bowls, the league's Guru Season total; sort by <b>Weeks + bowls</b> to rank by it. A * on bowl points means graded here, before the commissioner's official bowl totals.` : '',
    `<b>Sort by</b> shows other views (this week, games left…); <b>#</b> always stays the weekly-points rank. Tap any name for that person's card. The striped <b>shadow card</b> row is Tarun's unofficial card and isn't ranked.`,
  ], 'standings');
  $('#main').innerHTML = `${title('League standings', `${T.n} entries · through week ${T.weeks}${S.week.picks ? ` · W${cw} column is live for the picks we have*` : ''}`)}
    ${how}
    <div class="filters"><button class="chip ${S.famOnly ? 'on' : ''}" id="fOnly">Family only</button><button class="chip ${!S.famOnly ? 'on' : ''}" id="fAll">Whole league</button>
      <input class="search" id="srch" placeholder="Search a name…" value="${esc(S.search)}"></div>
    <div class="filters sort-row"><span class="muted sort-lbl">Sort by</span>${Object.entries(STAND_SORTS).filter(([k]) => k !== 'withbowls' || seasonOk).map(([k, v]) => `<button class="chip ${sort === k ? 'on' : ''}" data-sort="${k}">${v.replace('W#', 'W' + cw)}</button>`).join('')}</div>
    ${sort !== 'season' ? `<div class="note" style="margin:-4px 0 8px">Sorted by ${{ week: `week ${cw} points so far`, left: `games still to play in week ${cw} (then the points riding on them)`, withweek: `season total plus week ${cw} so far`, withbowls: `weekly total plus bowl pool points: the league's season (Guru Season) total` }[sort]}. # is still the weekly-points rank.</div>` : ''}
    <div class="panel tbl-wrap"><table><thead><tr><th data-explain="League rank by weekly points. T- means tied.">#</th><th class="l">Name</th>${wkCols.map(c => `<th class="wk">${c}</th>`).join('')}<th class="sortable" data-sort="week" title="Sort by this week">W${cw}</th>${showLeft ? '<th class="sortable" data-sort="left" title="Games left · points still in play">Left</th>' : ''}<th class="sortable" data-sort="season" title="Sort by season rank">${withMode ? `Total+W${cw}` : showBowls ? 'Weeks' : 'Total'}</th>${showBowls ? (seasonOk ? '<th class="sortable" data-sort="withbowls" title="Bowl pool points">Bowls</th>' : `<th data-explain="Provisional bowl pool points, graded from the bowl picks loaded so far (${T.bowlKnown} of ${T.n} entries). They don't count toward rank until the commissioner's bowl results are loaded.">Bowls*</th>`) : ''}${seasonOk ? '<th class="sortable" data-sort="withbowls" title="Weeks + bowls (Guru Season)">Season</th>' : ''}<th data-explain="Points behind first place, in whichever total the table is sorted by.">Back</th><th class="pc" data-explain="Percentile: the share of the league this entry is ahead of. 90 = ahead of 90%.">Pctl</th></tr></thead>
      <tbody>${rows.map(tr).join('')}${S.famOnly || !q ? ghost : ''}</tbody></table></div>
    <div class="note" id="thExplain"></div>
    <div class="note">* = not official yet (live, or graded here); the commissioner's totals replace it. Tap #, Back, Pctl${showBowls && !seasonOk ? ' or Bowls*' : ''} for what they mean.</div>
    ${aroundTheLeague()}
    ${title('How the family stacks up')}
    <div class="grid two">
      <div class="panel chart clickable" id="chStrip"><h3>Every weekly score in the league</h3><div class="cap">Grey dots are the ${T.n} entries; dashed line is the weekly average. Tap for details.</div>
        ${stripPlot({ columns: cols, labels: wkCols, highlights: fams.map(r => ({ label: r.f.short, color: r.f.color, values: r.weeks })).concat([{ label: 'Shadow', color: sh.f.color, values: sh.weeks }]) })}
        <div class="legend">${fams.map(r => `<span><i style="background:${r.f.color}"></i>${esc(r.f.short)}</span>`).join('')}<span><i style="background:${sh.f.color}"></i>Shadow</span></div></div>
      <div class="panel chart"><h3>The race</h3><div class="cap">Cumulative points vs the league median and the 10th-place line</div>
        ${lineChart({ labels: wkCols, series: [{ label: 'League median', color: 'var(--ink-3)', values: medCum, dash: '4 4' }, { label: '10th place', color: 'var(--gold)', values: top10, dash: '2 3' },
          ...fams.map(r => ({ label: r.f.short, color: r.f.color, values: cumul(r), width: 2.5 }))] })}
        <div class="legend"><span><i style="background:var(--ink-3)"></i>Median</span><span><i style="background:var(--gold)"></i>10th place</span>${fams.map(r => `<span><i style="background:${r.f.color}"></i>${esc(r.f.short)}</span>`).join('')}</div></div>
      <div class="panel chart"><h3>Season totals</h3><div class="cap">Where the family sits in the league distribution</div>
        ${histogram({ values: T.rows.map(r => r.total), markers: fams.map(r => ({ label: r.f.short, color: r.f.color, value: r.total })) })}</div>
      <div class="panel chart">${familyCup(T)}</div>
      ${familyVsLeagueHistory(T)}
    </div>`;
  $$('[data-sort]').forEach(b => b.onclick = e => { e.stopPropagation(); S.standSort = b.dataset.sort; try { localStorage.setItem('sp.standSort', S.standSort); } catch { /* this visit only */ } viewStandings(); });
  $('#fOnly').onclick = () => { S.famOnly = true; viewStandings(); }; $('#fAll').onclick = () => { S.famOnly = false; viewStandings(); };
  $('#srch').oninput = e => { S.search = e.target.value; S.famOnly = S.famOnly && !S.search; viewStandings(); const s = $('#srch'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); };
  $$('tr.row').forEach(tr => tr.onclick = () => tr.dataset.member ? openMember(tr.dataset.member) : famOf(tr.dataset.name) ? openMember(famOf(tr.dataset.name).key) : openProfile(tr.dataset.name));
  $('#chStrip').onclick = () => openWeekSpread(T);
  bindProfileLinks($('#main'));
  $$('.cup-row').forEach(el => el.onclick = () => el.dataset.member ? openMember(el.dataset.member) : openLeagueMember(el.dataset.name));
}
function familyCup(T) {
  const fams = T.rows.filter(r => r.f);
  const weekWins = {}; fams.forEach(r => weekWins[r.name] = 0);
  for (let w = 0; w < T.weeks; w++) { const best = Math.max(...fams.map(r => r.weeks[w] ?? -1)); fams.filter(r => r.weeks[w] === best).forEach(r => weekWins[r.name]++); }
  const medals = ['🥇', '🥈', '🥉'];
  // Shadow card: unofficial, and only exists from its first week, so compare it on that window.
  const sh = shadowRow(); const from = sh.since - 1;
  const since = r => r.weeks.slice(from).reduce((a, v) => a + (v || 0), 0);
  const famSince = fams.map(since); const lo = Math.min(...famSince), hi = Math.max(...famSince);
  const shRank = 1 + famSince.filter(v => v > sh.total).length;
  const row = (medal, f, name, big, sub, attrs, cls = '') => `<div class="cup-row clickable ${cls}" ${attrs}>
      <span class="cup-medal">${medal}</span>${avatar(f)}<span class="cup-name">${name}</span>
      <span class="cup-pts num">${big}</span><span class="cup-sub">${sub}</span></div>`;
  return `<h3>The Family Cup</h3><div class="cap">Season order inside the family, with weekly family wins</div>
    ${fams.map((r, i) => row(medals[i] || '', r.f, esc(r.f.short), r.total,
      `${weekWins[r.name]} week${weekWins[r.name] === 1 ? '' : 's'} won · league ${r.rankLabel}`, `data-name="${esc(r.name)}"`)).join('')}
    ${row('', sh.f, `Tarun <span class="shadow-tag">shadow · unofficial</span>`, sh.total,
      `since W${sh.since} only · family ${lo === hi ? lo : `${lo}–${hi}`} over the same weeks · would be #${shRank}`, 'data-member="tarun"', 'cup-ghost')}`;
}

// ------------------------------------------------------------ HEAD TO HEAD
// ---------- head to head ----------
// Weekly scores for a family member in a season: 'now' = this season's official weeks, or a past
// season from the rebuilt archives. null = not in the pool that season.
function h2hWeeks(f, yr, T) {
  if (yr === 'now') { if (f.shadow) return shadowRow().weeks; return T.rows.find(r => r.f === f)?.weeks || null; }
  const A = S.ctx?.seasons[yr]?.archive; if (!A || !f.pool || f.shadow) return null;
  return A.entries.find(e => e.name === f.pool || samePerson(e.name, f.pool))?.weeks || null;
}
function h2hRecord(a, b) {
  let w = 0, l = 0, t = 0; if (!a || !b) return null;
  a.forEach((v, i) => { const u = b[i]; if (v == null || u == null) return; v > u ? w++ : v < u ? l++ : t++; });
  return w + l + t ? { w, l, t } : null;
}
// All seasons on file plus this one, summed.
function h2hAllTime(fa, fb, T) {
  const yrs = [...Object.keys(S.ctx?.seasons || {}).sort(), 'now'];
  const per = yrs.map(y => ({ y, r: h2hRecord(h2hWeeks(fa, y, T), h2hWeeks(fb, y, T)) })).filter(x => x.r);
  const tot = per.reduce((s, x) => ({ w: s.w + x.r.w, l: s.l + x.r.l, t: s.t + x.r.t }), { w: 0, l: 0, t: 0 });
  return { per, tot };
}
const recTxt = r => (r ? `${r.w}–${r.l}${r.t ? '–' + r.t : ''}` : '–');

function viewH2H() {
  const T = leagueTable();
  if (!S.ctx) ensureHistory().then(() => { if (S.tab === 'h2h' && !$('.modal')) render(); }).catch(() => {});
  const yrs = Object.keys(S.ctx?.seasons || {}).sort().reverse();
  const yr = S.h2hYr === 'all' || S.h2hYr === 'now' || yrs.includes(S.h2hYr) ? S.h2hYr : 'now';
  const famList = FAMILY.filter(f => !f.shadow && T.rows.some(r => r.f === f));
  const sh = shadowRow(); const showShadow = yr === 'now';
  const missing = famList.filter(f => yrs.some(y => S.ctx && !h2hWeeks(f, y, T)));
  const recOf = (fa, fb) => (yr === 'all' ? h2hAllTime(fa, fb, T).tot : h2hRecord(h2hWeeks(fa, yr, T), h2hWeeks(fb, yr, T)));
  const cell = (fa, fb) => {
    if (fa === fb) return `<td class="muted">—</td>`;
    const r = recOf(fa, fb); if (!r || !(r.w + r.l + r.t)) return `<td class="muted" title="Not both in the pool">–</td>`;
    const c = r.w > r.l ? 'var(--win-bg)' : r.w < r.l ? 'var(--lose-bg)' : 'transparent';
    return `<td class="cell" style="background:${c}" data-a="${fa.key}" data-b="${fb.key}">${recTxt(r)}</td>`;
  };
  const who = (f, label = f.short, extra = '') => `<button type="button" class="rh-in plink-btn" data-member="${f.key}" title="Open ${esc(label)}'s card">${avatar(f)}<span>${esc(label)}${extra}</span></button>`;
  const chips = [['now', 'This season'], ...yrs.map(y => [y, y]), ...(yrs.length ? [['all', 'All-time']] : [])]
    .map(([k, l]) => `<button class="chip ${k === yr ? 'on' : ''}" data-h2hyr="${k}"${partialOf(S.ctx, k) ? ` title="Incomplete season: through week ${partialOf(S.ctx, k).throughWeek}"` : ''}>${l}${partialOf(S.ctx, k) ? '*' : ''}</button>`).join('');
  const sub = yr === 'all' ? `Every season on file plus this one (${[...yrs].reverse().join(', ')} and now). Tap a record for the rivalry card`
    : yr === 'now' ? 'Weekly score records this season. Read across: row vs column. Tap a record for the rivalry card, or a name for that person'
    : `Weekly score records in ${yr}, rebuilt from the commissioner's files. Tap a record for the rivalry card`;
  const how = howTo('h2h', 'ℹ️ How to read Head to Head', [
    `Each box is a week-by-week record between two people. <b>Read across the row</b>: "3–1" means the row's person outscored the column's person in 3 weeks and was outscored in 1. <b>Green</b>: the row leads; <b>red</b>: the row trails.`,
    `Only weeks when both people played count. The buttons switch between this season, past seasons and all-time (* = a season we only have part of).`,
    `Tap a record for the rivalry card: what decides it this week, and their history. Tap a name for that person's card.`,
  ], 'h2h');
  $('#main').innerHTML = `${title('Head to head', sub)}
    ${how}
    <div class="filters">${chips}${S.ctx ? '' : '<span class="muted" style="font-size:12.5px">Loading past seasons…</span>'}</div>
    <div class="panel tbl-wrap"><table class="matrix"><thead><tr><th class="rh"></th>${famList.map(f => `<th class="ch"><button type="button" class="ch-btn" data-member="${f.key}" title="Open ${esc(f.short)}'s card">${avatar(f)}<span class="ch-name">${esc(f.short)}</span></button></th>`).join('')}</tr></thead>
    <tbody>${famList.map(a => `<tr><th class="rh">${who(a)}</th>${famList.map(b => cell(a, b)).join('')}</tr>`).join('')}
    ${showShadow ? `<tr class="shadow-row"><th class="rh">${who(sh.f, 'Shadow', `<small>since W${sh.since} · unofficial</small>`)}</th>${famList.map(b => cell(sh.f, b)).join('')}</tr>` : ''}</tbody></table></div>
    ${yr === 'all' && missing.length ? `<p class="note">${missing.map(f => esc(f.short)).join(', ')} ${missing.length > 1 ? "weren't" : "wasn't"} in every past season, so ${missing.length > 1 ? 'those' : 'that'} all-time record${missing.length > 1 ? 's cover' : ' covers'} fewer seasons.</p>` : ''}
    ${title(`This week's biggest swing games`, 'Games where the family is split, weighted by confidence on each side')}
    <div id="swing">${swingGames()}</div>`;
  $$('td.cell').forEach(td => td.onclick = () => openH2H(td.dataset.a, td.dataset.b));
  $$('[data-member]', $('.matrix')).forEach(b => b.onclick = () => openMember(b.dataset.member));
  $$('[data-h2hyr]').forEach(b => b.onclick = () => { S.h2hYr = b.dataset.h2hyr; viewH2H(); });
  bindGames();
}
function swingGames() {
  const list = S.week.games.map(g => { const on = allEntriesForGame(g); const a = on.fav.reduce((s, p) => s + p.conf, 0), b = on.dog.reduce((s, p) => s + p.conf, 0);
    return { g, on, swing: Math.min(a, b) ? a + b : 0, a, b }; }).filter(x => x.swing).sort((x, y) => y.swing - x.swing);
  if (!list.length) return `<div class="panel empty">No family splits yet. When more picks are loaded, the games where you're on opposite sides show up here.</div>`;
  return list.map(x => gameRow(x.g)).join('');
}

// ------------------------------------------------------------ PICK LAB
// "This week's race": simulated odds + what-ifs that move them.
function raceSection() {
  const sim = S.sim;
  if (!sim) return S.simPending
    ? `${title("This week's race", 'Running 5,000 simulated weeks with live lines and scores')}<div class="panel insight"><p class="calculating">Calculating…</p></div>`
    : `<div class="panel insight"><p>The race appears once picks are loaded.</p></div>`;
  const rows = sim.entries.filter(e => e.picked && e.group !== 'league').sort((a, b) => (b.official - a.official) || (b.pWin ?? -1) - (a.pWin ?? -1) || b.mean - a.mean);
  const official = rows.filter(r => r.official).length;
  const bar = (p, color) => `<div class="race-bar"><i style="width:${Math.max(2, p * 100)}%;background:${color}"></i></div>`;
  const body = rows.map(r => { const f = fam(r.key);
    const odds = r.pWin != null ? `<b>${pct(r.pWin)}</b><small>to win week</small>` : r.official && sim.h2h[r.key]?.tarun != null ? `<b>${pct(sim.h2h[r.key].tarun)}</b><small>to beat shadow</small>` : `<b class="muted">–</b><small>unofficial</small>`;
    const p = r.pWin ?? (r.official ? sim.h2h[r.key]?.tarun : null);
    return `<div class="race-row clickable ${r.official ? '' : 'race-ghost'}" data-member="${r.key}">
      ${avatar(f)}<div class="race-main"><div class="race-name">${esc(r.official ? f.short : "Tarun's shadow card")}</div>${p != null ? bar(p, f.color) : ''}
      <div class="race-sub">Expected ${fmt1(r.mean)} · likely ${r.p10}–${r.p90}</div></div><div class="race-odds">${odds}</div></div>`; }).join('');
  const ifs = (sim.whatifs || []).slice(0, 4).map(w => describeWhatIf(w, S.week, simLabel)).filter(Boolean);
  const note = official < 2 ? '<p class="note">Family win odds appear once two or more family cards are loaded. Until then it\'s head to head against the shadow card.</p>' : '';
  return `${title("This week's race", `${sim.n.toLocaleString()} simulated weeks using live lines and scores · ${sim.openGames} games still to decide`)}
    <div class="grid two"><div class="panel insight">${body}${note}</div>
      <div class="panel insight"><h3>🔀 What-ifs that matter most</h3>${ifs.length ? ifs.map(x => `<div class="whatif clickable" data-game="${x.favNo}">${esc(x.text)}</div>`).join('') : '<p>Nothing left that changes the race.</p>'}
      <p class="note">Recomputed every refresh. As games finish, these shift, and the Commentator may chime in with the big ones.</p></div></div>`;
}
// "Versus the league": each of us, and the family as a whole, against all league entries this week.
function leagueSection() {
  const sim = S.sim, fvl = sim?.familyVsLeague; if (!fvl) return '';
  const n = sim.leagueSize, T = leagueTable();
  const lgPicks = sim.entries.filter(e => e.group === 'league' && e.picked).length;
  const rows = sim.entries.filter(e => e.league).map(e => { const f = fam(e.key); const now = T.rows.find(r => r.f === f); const L = e.league;
    return `<div class="lg-row clickable ${e.group === 'shadow' ? 'race-ghost' : ''}" data-member="${e.key}">${avatar(f)}<div>
      <div class="race-name">${esc(e.group === 'shadow' ? "Tarun's shadow card" : f.short)}</div>
      <div class="race-sub">This week: about #${L.weekRank} of ${n} · top-10 week ${pct(L.pTop10)} · top quarter ${pct(L.pTopQ)}</div>
      <div class="race-sub">${e.group === 'shadow' ? 'Unofficial: ranked as if it were an entry' : `Season: ${now?.rankLabel ?? '–'} now → about #${L.seasonRank} after this week · season top-10 ${pct(L.pSeasonTop10)}`}</div></div></div>`; }).join('');
  const proj = fvl.projectedMembers.map(k => fam(k)?.short).filter(Boolean);
  const partialNames = (fvl.partialMembers || []).map(k => fam(k)?.short).filter(Boolean);
  const ifs = (sim.leagueWhatifs || []).slice(0, 3).map(w => describeWhatIf(w, S.week, simLabel)).filter(Boolean);
  return `${title('Versus the league', `${n} entries · ${lgPicks ? `${lgPicks} with picks loaded, the rest` : 'other entries'} simulated at the league average`)}
    <div class="grid two">
      <div class="panel insight"><h3>🏟️ The family vs the league</h3>
        <div class="kv"><div><b>${fmt1(fvl.famAvg)}</b><span>Family average this week (projected)</span></div><div><b>${fmt1(fvl.lgAvg)}</b><span>Everyone else's average</span></div>
          <div><b>${pct(fvl.pFamAhead)}</b><span>Family beats the league average</span></div><div><b>${pct(fvl.pFamTop10)}</b><span>Someone in the family has a top-10 week</span></div></div>
        ${proj.length ? `<p class="note">${esc(proj.join(', '))}: picks not in yet, so they're simulated at the league average (past scores don't predict the next week here). This sharpens as sheets are uploaded.</p>` : ''}
        ${partialNames.length ? `<p class="note">${esc(partialNames.join(', '))}: only part of the card is in, so the missing picks are simulated at the league average too.</p>` : ''}
        ${ifs.length ? `<h4 class="lg-h">What-ifs</h4>${ifs.map(x => `<div class="whatif clickable" data-game="${x.favNo}">${esc(x.text)}</div>`).join('')}` : ''}</div>
      <div class="panel insight"><h3>📈 Each of us vs the league</h3>${rows || '<p class="muted">Appears once picks are loaded.</p>'}</div>
    </div>`;
}
// Standings: how the family has actually done against the league, week by week.
function familyVsLeagueHistory(T) {
  const fams = T.rows.filter(r => r.f), rest = T.rows.filter(r => !r.f);
  if (!fams.length || !T.weeks) return '';
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  let beat = 0;
  const weeks = Array.from({ length: T.weeks }, (_, w) => {
    const fv = fams.map(r => r.weeks[w]).filter(v => v != null), lv = rest.map(r => r.weeks[w]).filter(v => v != null);
    const fa = avg(fv), la = avg(lv); if (fa > la) beat++;
    const best = fams.filter(r => r.weeks[w] != null).sort((a, b) => b.weeks[w] - a.weeks[w])[0];
    return `<tr><td class="l">Week ${w + 1}</td><td class="num">${fmt1(fa)}</td><td class="num">${fmt1(la)}</td>
      <td class="num ${fa >= la ? 'delta up' : 'delta dn'}">${fa >= la ? '+' : ''}${fmt1(fa - la)}</td>
      <td class="l">${best ? `${avatar(best.f)} ${esc(best.f.short)} ${best.weeks[w]} <span class="muted">(#${best.wrank[w]})</span>` : '–'}</td></tr>`; }).join('');
  const famTot = avg(fams.map(r => r.total)), lgTot = avg(rest.map(r => r.total));
  const pctiles = fams.map(r => pctile(r.rank, T.n));
  // "Team Smelley" best ball: the family's best score each week, as if it were one entry.
  const bb = Array.from({ length: T.weeks }, (_, w) => Math.max(...fams.map(r => r.weeks[w] ?? 0))).reduce((a, b) => a + b, 0);
  const bbRank = (T.rows.some(r => r.total === bb) ? 'T-' : '#') + (1 + T.rows.filter(r => r.total > bb).length);
  return `<div class="panel chart"><h3>Family vs the league</h3><div class="cap">The family's weekly average against everyone else's, from the official scores</div>
    <div class="kv" style="margin:6px 0 10px"><div><b>${beat} of ${T.weeks}</b><span>Weeks the family beat the league average</span></div>
      <div><b>${fmt1(famTot)} <span class="muted" style="font-size:13px">vs ${fmt1(lgTot)}</span></b><span>Average season total</span></div>
      <div><b>${Math.round(avg(pctiles))}</b><span>Average family percentile</span></div>
      <div><b>${bb} <span class="muted" style="font-size:13px">${bbRank}</span></b><span>"Team Smelley" best-ball (best family score each week) would rank</span></div></div>
    <div class="tbl-wrap"><table><thead><tr><th class="l">Week</th><th>Family</th><th>League</th><th>Diff</th><th class="l">Family best</th></tr></thead><tbody>${weeks}</tbody></table></div></div>`;
}
// ---------- pick style: this week vs each person's usual ----------
// Style is what carries over in this pool (season to season 2023-25: underdog share correlates 0.85-0.87,
// NFL 0.80-0.89, home 0.81-0.82), while results don't (cover rate 0.04-0.09). So "this week vs their usual" means something
// even from 10 picks, and a big departure is a real storyline. Home counts only games with a home team.
const STYLE = [
  { k: 'dog', label: 'Underdogs', phrase: 'underdogs', hit: r => r.side === 'dog' },
  { k: 'home', label: 'Home teams', phrase: 'home teams', hit: r => r.g.home === r.side, base: r => r.g.home != null },
  { k: 'nfl', label: 'NFL games', phrase: 'NFL games', hit: r => r.g.league === 'NFL' },
  { k: 'bigFav', label: 'Big favorites (10+)', phrase: 'big favorites (10+)', hit: r => r.side === 'fav' && r.g.spread >= 10 },
];
function weekStyle(e) {
  const rows = e.grade.rows.filter(r => r.g);
  return Object.fromEntries(STYLE.map(s => { const b = rows.filter(s.base || (() => true)); return [s.k, { n: b.filter(s.hit).length, of: b.length }]; }));
}
function usual(f) {   // pooled past-season pick metrics for a family member, or null
  if (!S.ctx || !f?.pool) return null;
  S.usualCache ??= new Map();
  if (!S.usualCache.has(f.pool)) S.usualCache.set(f.pool, scoutingReport(S.ctx, f.pool).career?.metrics || null);
  return S.usualCache.get(f.pool);
}
const OFF_SCRIPT = 0.3;   // about 2 standard errors for a 10-pick week
function styleCard(e) {
  const w = weekStyle(e), m = usual(e.f), Z = S.ctx?.career.spread, lbl = S.ctx?.career.label;
  const rows = e.grade.rows.filter(r => r.g);
  const res = rows.map(r => S.week.research?.[r.side === 'fav' ? r.g.fav_no : r.g.dog_no]).filter(x => x && !x.noMarket);
  const bars = STYLE.map(s => { const x = w[s.k], p = x.of ? x.n / x.of : 0, u = m?.[s.k].share, lg = Z?.[s.k]?.mu;
    const off = u != null && x.of >= 8 && Math.abs(p - u) >= OFF_SCRIPT;
    return `<div class="sr-row"><div class="sr-l">${s.label}${off ? `<span class="offscript">${p > u ? 'more' : 'fewer'} than usual</span>` : ''}</div>
      <div class="sr-bar"><i style="width:${p * 100}%"></i>${u != null ? `<b style="left:${u * 100}%" title="Usually ${pct(u)}"></b>` : ''}</div>
      <div class="sr-v">${x.n} of ${x.of}<small>${u != null ? `usually ${pct(u)}` : lg != null ? `league ${pct(lg)}` : ''}</small></div></div>`; }).join('');
  return `<div class="panel insight clickable style-card" data-member="${e.f.key}"><h3>${avatar(e.f)} ${esc(e.f.short)}'s pick style${e.f.shadow ? ' <span class="shadow-tag">shadow</span>' : ''}</h3>
    ${bars}
    <p class="note" style="margin:4px 0 8px">${m ? `Bar = this week · gold tick = usual over ${lbl} (${m.n} picks)` : e.f.shadow ? 'Bar = this week · no past seasons for the shadow card' : S.ctx ? 'Bar = this week · no past seasons on file' : 'Bar = this week · loading past seasons…'}</p>
    <div class="stat-row"><span>Average spread taken</span><span class="num">${fmt1(mean(rows.map(r => r.g.spread)))}</span></div>
    <div class="stat-row"><span>Confidence on underdogs</span><span class="num">${rows.filter(r => r.side === 'dog').reduce((s, r) => s + r.conf, 0)} of 55</span></div>
    <div class="stat-row"><span>Avg cover chance at the latest lines <small class="muted">(${res.length} picks)</small></span><span class="num">${res.length ? pct(mean(res.map(r => r.p))) : '–'}</span></div></div>`;
}

function viewLab() {
  const E = entries().filter(e => e.picks);
  if (!S.ctx) ensureHistory().then(() => { if (S.tab === 'lab' && !$('.modal')) render(); }).catch(() => {});
  const how = howTo('lab', 'ℹ️ How to read the Pick Lab', [
    `Everything here is an <b>estimate</b>, not the pool's scoring. Cover chances come from betting lines and live scores; win odds come from playing out the rest of the week 5,000 times.`,
    `A 30% chance happens about 1 time in 3, so the favorite to win the week often doesn't.`,
    `<b>Usual</b> means that person's habits over past seasons. How someone picks carries over from year to year; how they scored doesn't, so past results are trivia, not a forecast.`,
  ], 'lab');
  $('#main').innerHTML = `${title('Pick Lab', `Week ${S.week.week}: what everyone's betting on, and how the numbers see it`)}
    ${how}
    ${raceSection()}
    ${leagueSection()}
    ${title('Storylines')}<div class="grid two">${insights(E)}</div>
    ${labBowls()}
    ${title('Pick styles', 'This week against each person\'s usual. Style is the one thing that carries over from season to season here')}<div class="grid two">${E.map(styleCard).join('') || '<div class="panel empty">No picks loaded yet.</div>'}</div>
    ${title('Consensus board', 'Every game with at least one family pick')}
    <div class="panel tbl-wrap">${consensusTable()}</div>
    ${S.week.shadow ? `${title('The shadow card', esc(S.week.shadow.label || 'Tarun’s shadow card') + '. Unofficial')}<div class="panel" style="padding:8px 14px">${shadowList()}</div>` : ''}`;
  $$('[data-member]').forEach(el => el.onclick = () => openMember(el.dataset.member));
  $$('[data-game]').forEach(el => el.onclick = () => openGame(+el.dataset.game));
  bindBowls();
}
function insights(E) {
  const all = E.filter(e => !e.f.shadow).flatMap(e => e.grade.rows.filter(r => r.g).map(r => ({ ...r, e })));
  const out = [];
  const card = (icon, h, p, game) => `<div class="panel insight ${game ? 'clickable' : ''}" ${game ? `data-game="${game}"` : ''}><h3>${icon} ${h}</h3><p>${p}</p></div>`;
  if (!all.length) return card('🏈', 'Waiting on picks', 'Once everyone\'s sheets are loaded, this fills with the week\'s storylines.');
  const top = [...all].sort((a, b) => b.conf - a.conf || b.g.spread - a.g.spread)[0];
  const biggestDog = all.filter(r => r.side === 'dog').sort((a, b) => b.conf * b.g.spread - a.conf * a.g.spread)[0];
  const counts = {}; for (const r of all) { const k = `${r.g.fav_no}|${r.side}`; (counts[k] ??= []).push(r); }
  const popular = Object.values(counts).sort((a, b) => b.length - a.length || b.reduce((s, r) => s + r.conf, 0) - a.reduce((s, r) => s + r.conf, 0))[0];
  const lonely = all.filter(r => counts[`${r.g.fav_no}|${r.side}`].length === 1 && E.filter(e => !e.f.shadow).length > 1).sort((a, b) => b.conf - a.conf)[0];
  const withModel = all.map(r => ({ ...r, m: S.week.research?.[r.side === 'fav' ? r.g.fav_no : r.g.dog_no] })).filter(r => r.m && !r.m.noMarket);
  const modelFav = [...withModel].sort((a, b) => b.m.p - a.m.p)[0], modelHate = [...withModel].sort((a, b) => a.m.p - b.m.p)[0];
  const early = all.filter(r => new Date(r.g.espn.kickoff) < new Date(S.week.games.find(g => g.day === 'Saturday')?.espn?.kickoff || 0)).sort((a, b) => b.conf - a.conf)[0];
  // Everyone with the same top pick shares the card (otherwise the first one listed wins the tie).
  const topNames = all.filter(r => r.conf === top.conf && r.g.fav_no === top.g.fav_no && r.side === top.side).map(r => esc(r.e.f.short));
  const topWho = topNames.length > 2 ? `${topNames.slice(0, -1).join(', ')} and ${topNames.at(-1)}` : topNames.join(' and ');
  out.push(card('🎯', 'Boldest confidence', `${topWho} ${topNames.length > 1 ? 'each ' : ''}put <b>${top.conf}</b> on ${esc(sideName(top.g, top.side))} ${sideSpread(top.g, top.side)}${top.st.state !== 'pre' ? `: currently <b>${top.status}</b>` : ''}.`, top.g.fav_no));
  if (biggestDog) out.push(card('🐕', 'Boldest underdog pick', `${esc(biggestDog.e.f.short)} is taking ${esc(sideName(biggestDog.g, 'dog'))} +${fmtHalf(biggestDog.g.spread)} for ${biggestDog.conf} points.`, biggestDog.g.fav_no));
  if (popular && popular.length > 1) out.push(card('🤝', 'Family consensus', `${popular.map(r => esc(r.e.f.short)).join(', ')} all have ${esc(sideName(popular[0].g, popular[0].side))} ${sideSpread(popular[0].g, popular[0].side)}.`, popular[0].g.fav_no));
  if (lonely) out.push(card('🏝️', 'Loneliest pick', `Only ${esc(lonely.e.f.short)} is on ${esc(sideName(lonely.g, lonely.side))} (${lonely.conf} pts).`, lonely.g.fav_no));
  if (early) out.push(card('⏱️', 'Early sweat', `${esc(early.e.f.short)}'s ${early.conf} on ${esc(sideName(early.g, early.side))} goes before Saturday. ${early.st.state === 'post' ? (early.status === 'won' ? 'Already banked.' : 'Already gone. No lead is safe.') : early.st.state === 'in' ? `Live: ${esc(early.st.detail)}.` : ''}`, early.g.fav_no));
  if (modelFav) out.push(card('📈', 'The market\'s favorite family pick', `${esc(modelFav.e.f.short)}'s ${esc(sideName(modelFav.g, modelFav.side))} ${sideSpread(modelFav.g, modelFav.side)}: <b>${pct(modelFav.m.p)}</b> to cover at the latest line.`, modelFav.g.fav_no));
  if (modelHate && modelHate !== modelFav) out.push(card('📉', 'The market disagrees', `${esc(modelHate.e.f.short)}'s ${esc(sideName(modelHate.g, modelHate.side))} ${sideSpread(modelHate.g, modelHate.side)}: only <b>${pct(modelHate.m.p)}</b> at the latest line. Prove it wrong.`, modelHate.g.fav_no));
  out.push(...historyStorylines(E));
  return out.join('');
}
// Storylines from past seasons and from the rest of the league's cards this week. Past results are
// trivia (they don't predict here); styles and the crowd are facts about this week.
function historyStorylines(E) {
  const out = [], fam = E.filter(e => !e.f.shadow && e.f.pool);
  const card = (icon, h, p, game) => `<div class="panel insight ${game ? 'clickable' : ''}" ${game ? `data-game="${game}"` : ''}><h3>${icon} ${h}</h3><p>${p}</p></div>`;
  const lbl = S.ctx?.career.label;
  // Off-script: the biggest departure from someone's usual style.
  let off = null;
  for (const e of fam) { const w = weekStyle(e), m = usual(e.f); if (!m) continue;
    for (const s of STYLE) { const x = w[s.k]; if (x.of < 8) continue; const d = x.n / x.of - m[s.k].share;
      if (Math.abs(d) >= OFF_SCRIPT && (!off || Math.abs(d) > Math.abs(off.d))) off = { e, s, x, d, u: m[s.k].share }; } }
  if (off) out.push(card('🔀', 'Off-script', `${esc(off.e.f.short)} usually puts ${pct(off.u)} of picks on ${off.s.phrase}. This week: <b>${off.x.n} of ${off.x.of}</b>. Pick style barely changes from year to year in this pool, so this is a real change of approach.`));
  // For the record: the most unusual 10s history among this week's 10s.
  const tens = fam.map(e => ({ e, m: usual(e.f), r: e.grade.rows.find(r => r.conf === 10 && r.g) })).filter(x => x.m?.tens.n >= 10 && x.r)
    .sort((a, b) => Math.abs(b.m.tens.cover - 0.5) - Math.abs(a.m.tens.cover - 0.5));
  const t = tens[0];
  if (t) out.push(card('🗂️', 'For the record', `${esc(t.e.f.short)}'s 10s have covered <b>${pct(t.m.tens.cover)}</b> over ${t.m.tens.n} weeks (${lbl}). This week's 10: ${esc(sideName(t.r.g, t.r.side))} ${sideSpread(t.r.g, t.r.side)}. Past 10s haven't predicted the next one here, so it's trivia, not a jinx.`, t.r.g.fav_no));
  // Against the crowd: a family pick most of the league's loaded cards went the other way on.
  const famNames = new Set(FAMILY.map(f => f.pool).filter(Boolean));
  const league = Object.entries(S.week.picks || {}).filter(([n]) => !famNames.has(n)).map(([, p]) => Object.values(p.conf));
  if (league.length >= 20) {
    const lone = fam.flatMap(e => e.grade.rows.filter(r => r.g).map(r => {
      const mine = r.side === 'fav' ? r.g.fav_no : r.g.dog_no, other = r.side === 'fav' ? r.g.dog_no : r.g.fav_no;
      const withMe = league.filter(c => c.includes(mine)).length, against = league.filter(c => c.includes(other)).length;
      return { e, r, withMe, n: withMe + against };
    })).filter(x => x.n >= 10 && x.withMe / x.n < 0.35).sort((a, b) => b.r.conf - a.r.conf || a.withMe / a.n - b.withMe / b.n)[0];
    if (lone) {
      const past = S.ctx ? Object.entries(S.ctx.seasons).sort((a, b) => b[0] - a[0]).map(([y, s]) => { const c = s.rows.filter(r => r.nGame >= 5 && r.pop < 0.35); return c.length ? `${pct(c.filter(r => r.covered).length / c.length)} in ${y}` : null; }).filter(Boolean) : [];
      out.push(card('🧭', 'Against the crowd', `${esc(lone.e.f.short)}'s ${lone.r.conf} on ${esc(sideName(lone.r.g, lone.r.side))} ${sideSpread(lone.r.g, lone.r.side)}: only <b>${lone.withMe} of ${lone.n}</b> league cards on this game agree.${past.length ? ` League-wide, picks like that covered ${past.join(' and ')}: no edge either way.` : ''}`, lone.r.g.fav_no));
    }
  }
  return out;
}
function consensusTable() {
  const games = S.week.games.map(g => ({ g, on: allEntriesForGame(g) })).filter(x => x.on.fav.length || x.on.dog.length)
    .sort((a, b) => (b.on.fav.length + b.on.dog.length) - (a.on.fav.length + a.on.dog.length) || new Date(a.g.espn.kickoff) - new Date(b.g.espn.kickoff));
  if (!games.length) return `<div class="empty">No picks loaded yet.</div>`;
  const r = S.week.research || {};
  return `<table class="stack"><thead><tr><th class="l">Game</th><th class="l">On the favorite</th><th class="l">On the underdog</th><th>Market now</th><th>Status</th></tr></thead><tbody>
    ${games.map(({ g, on }) => { const st = gameState(g, S.live, S.week.research); const m = r[g.fav_no];
      return `<tr class="row" data-game="${g.fav_no}"><td class="l st-head">${esc(g.fav)} −${fmtHalf(g.spread)} v ${esc(g.dog)}</td>
      <td class="l" data-label="${esc(g.fav)}">${on.fav.map(p => pickChip(p, g, 'fav')).join(' ') || '<span class="muted">–</span>'}</td>
      <td class="l" data-label="${esc(g.dog)}">${on.dog.map(p => pickChip(p, g, 'dog')).join(' ') || '<span class="muted">–</span>'}</td>
      <td class="num" data-label="Market now">${(() => { const mk = marketNow(g); return mk ? `${esc(g.fav)} ${mk.line}<br><small class="muted">${esc(mk.move)} · favorite ${pct(mk.p)} to cover</small>` : `<span class="muted">${st.state === 'pre' ? 'no line yet' : '–'}</span>`; })()}</td><td data-label="Status">${st.state === 'pre' ? etTime(g.espn.kickoff) : `${st.favScore}–${st.dogScore} ${esc(st.detail)}`}</td></tr>`; }).join('')}</tbody></table>`;
}
function shadowList() {
  const sh = S.week.shadow; const G = GB();
  return Object.entries(sh.conf).sort((a, b) => b[0] - a[0]).map(([c, no]) => { const { g, side } = G.get(no); const n = sh.notes?.[no] || {};
    const row = gradeEntry(sh, S.week, S.live).rows.find(r => r.conf === +c);
    return `<div class="pickrow clickable" data-game="${g.fav_no}"><span class="cf ${row?.status}">${c}</span><div class="grow"><b>${esc(sideName(g, side))} ${sideSpread(g, side)}</b> <span class="muted">v ${esc(sideName(g, side === 'fav' ? 'dog' : 'fav'))}</span>
      <small>${esc(n.rationale || '')}</small></div><div class="rt">${n.p_low ? `${pct(n.p_low)}–${pct(n.p_high)}` : n.p ? pct(n.p) : ''}<br><span class="muted">${n.risk ? `${esc(n.risk)} risk` : n.p ? 'when picked' : ''}</span></div></div>`; }).join('');
}

// ============================================================ BOWL POOL
// A separate contest from mid-December to the title game (js/bowls.js has the rules and the grading).
// Its own tab while it runs, plus a strip on Game Day, Bowls/Season columns in Standings, a Pick Lab
// section, and a cross-reference on any game that's in both pools.
const BOWL_FAM = () => FAMILY.filter(f => !f.shadow && f.pool);
// Family bowl entries are keyed by the family member's pool name, whatever case or spelling the
// entry form used ("JANE DOE"); everything else (cards, ranks, odds, alerts) looks them up by it.
const famBowlKey = name => BOWL_FAM().find(f => f.pool === name || samePerson(f.pool, name))?.pool || null;
function canonBowls(b) {
  if (!b?.picks) return b;
  for (const k of Object.keys(b.picks)) {
    const p = famBowlKey(k); if (!p || p === k) continue;
    const [a, z] = [b.picks[p], b.picks[k]].filter(Boolean).sort((x, y) => String(x.updated || '').localeCompare(String(y.updated || '')));
    b.picks[p] = z ? { picks: { ...a.picks, ...z.picks }, tiebreaker: z.tiebreaker ?? a.tiebreaker, updated: z.updated || a.updated } : a;
    delete b.picks[k];
  }
  return b;
}
const bowlOn = () => bowlsActive(S.bowls);
function showBowlsTab() { $('#bowlsTab')?.classList.toggle('hidden', !bowlOn()); S.tabEdges?.(); }
const bowlEntryOf = f => (f?.pool ? S.bowls?.picks?.[f.pool] : null) || null;
const bowlGrade = e => gradeBowl(e, S.bowls, S.bowlLive, S.bowlResearch);
const bowlState = g => bowlGameState(g, S.bowls, S.bowlLive, S.bowlResearch);
const etFull = iso => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(':00', '');
const etShort = iso => new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
const ptsBadge = g => `<b class="pts">${g.points} PT${g.points === 1 ? '' : 'S'}</b>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Scores: every bowl once (and again every 30 minutes, for the market lines), then only the games that are
// on or about to start. Finished games are kept.
let bowlFullAt = 0, bowlOddsCache = null;
async function refreshBowlLive() {
  if (!bowlOn()) return;
  const now = Date.now(), full = now - bowlFullAt > 30 * 60e3;
  const games = S.bowls.games.filter(g => g.lined && g.espn && (full || (S.bowlLive.get(g.espn.id)?.state !== 'post' && Date.parse(g.espn.kickoff) - now < 20 * 60e3)));
  if (games.length) { const got = await fetchLive({ games }); for (const [k, v] of got) S.bowlLive.set(k, v); }
  if (full) bowlFullAt = now;
  S.bowlResearch = buildModel(bowlWeek(S.bowls), S.bowlLive); bowlOddsCache = null;
}
// Win and top-10 odds for the bowl pool (1,000 simulated finishes). Only once more than the family is in.
function bowlOdds() {
  const n = Object.keys(S.bowls?.picks || {}).length;
  if (n < 2) return null;
  return bowlOddsCache ??= simulateBowls(S.bowls, S.bowlLive, S.bowlResearch);
}
function bowlRankInfo() { const R = bowlRanks(S.bowls, S.bowlLive, S.bowlResearch); return { R, n: R.length, of: name => R.find(r => r.name === name) }; }
// Bowl points for a league member: the commissioner's (totals workbook) first, else graded from their picks.
function bowlPointsFor(name) {
  const off = S.league?.members?.find(m => m.name === name)?.bowls;
  if (off != null) return { pts: off, official: true };
  const e = S.bowls?.picks?.[name]; return e ? { pts: bowlGrade(e).banked, official: false } : null;
}
// Family picks on one bowl game: { fav: [{ f, gr row }], dog: [...] }.
function bowlFamOn(g) {
  const out = { fav: [], dog: [] };
  for (const f of BOWL_FAM()) { const e = bowlEntryOf(f), t = e?.picks?.[g.no], side = t ? teamSide(g, t) : null; if (side) out[side].push({ f, status: bowlGrade(e).rows.find(r => r.g.no === g.no)?.status }); }
  return out;
}
function leagueBowlSplit(g) {
  const fams = new Set(BOWL_FAM().map(f => f.pool)); let fav = 0, dog = 0;
  for (const [n, e] of Object.entries(S.bowls?.picks || {})) { if (fams.has(n)) continue; const s = teamSide(g, e.picks?.[g.no]); if (s === 'fav') fav++; else if (s === 'dog') dog++; }
  return { fav, dog, n: fav + dog };
}
const bowlChip = ({ f, status }) => `<span class="pk ${status === 'won' ? 'won' : status === 'lost' ? 'lost' : ''}" title="${esc(f.short)}">${avatar(f)}</span>`;
const sameGameBowl = g => g?.espn?.id ? S.bowls?.games.find(b => b.espn?.id === g.espn.id) : null;
const sameGameWeek = b => b?.espn?.id ? S.week?.games.find(g => g.espn?.id === b.espn.id) : null;

function viewBowls() {
  if (!bowlOn()) return go('gameday');
  if (!S.hist) ensureHistory().then(() => { if (S.tab === 'bowls' && !$('.modal')) render(); }).catch(() => {});
  const B = S.bowls, total = bowlTotal(B), now = Date.now();
  const first = B.games.map(g => g.kickoff).filter(Boolean).sort()[0], last = B.games.map(g => g.kickoff).filter(Boolean).sort().at(-1);
  const decided = B.games.filter(g => bowlState(g).state === 'post').reduce((s, g) => s + g.points, 0);
  const tbG = B.games.find(g => g.no === B.tiebreakerGame);
  const odds = bowlOdds(), RI = bowlRankInfo();
  const nEntries = RI.n, leagueIn = nEntries > BOWL_FAM().filter(f => bowlEntryOf(f)).length;

  // ---- picks due
  const stageState = s => Date.parse(s.due) < now ? 'done' : s === nextDeadline(B, now) ? 'open' : 'wait';
  const stages = (B.stages || []).map((s, i) => `<div class="stage ${stageState(s)}"><i>${stageState(s) === 'done' ? '✓' : i + 1}</i><div><b>${s.from === s.to ? `Game #${s.from}` : `Games ${s.from}–${s.to}`}${s.tiebreaker ? ' + tiebreaker' : ''}</b><br>
    <span class="muted">${stageState(s) === 'done' ? 'Deadline passed' : `Due ${etFull(s.due)} ET${s.linesBy && Date.parse(s.linesBy) > now - 864e5 ? ` · lines out by ${etShort(s.linesBy + 'T17:00Z')}` : ''}`}</span></div></div>`).join('');
  const famStatus = BOWL_FAM().map(f => {
    const e = bowlEntryOf(f), gr = bowlGrade(e), lined = B.games.filter(g => g.lined), nLined = lined.filter(g => e?.picks?.[g.no]).length, lock = nextLock(e, B, S.bowlLive, now);
    const tb = e?.tiebreaker != null ? ` · TB ${e.tiebreaker}` : '';
    const txt = !e ? `<b class="bad">Not in</b>${gr.missed ? ` · already lost ${gr.missed} pts (#${gr.rows.filter(r => r.status === 'missed').map(r => r.g.no).join(', #')})` : lock ? ` · first game locks ${etFull(lock.kickoff)}` : ''}`
      : nLined === lined.length ? `<b class="ok">${nLined} of ${lined.length} ✓</b>${tb}${gr.missed ? ` · lost ${gr.missed} pts unpicked` : ''}`
      : `<b class="warn">${nLined} of ${lined.length}</b>${tb}${lock ? ` · next lock: #${lock.no} ${etFull(lock.kickoff)}` : ''}${gr.missed ? ` · lost ${gr.missed} pts unpicked` : ''}`;
    return `<div class="dl-fam clickable" data-bmember="${f.key}">${avatar(f)}<span>${esc(f.short)}</span><span class="muted">${txt}</span></div>`; }).join('');
  const lockNote = `A pick has to be in before that game's scheduled kickoff, or the game counts as a loss.`;

  // ---- family cards
  const cards = BOWL_FAM().map(f => {
    const e = bowlEntryOf(f);
    if (!e) { const gr = bowlGrade(null);
      return `<div class="panel fcard" style="--c:${f.color}"><div class="who">${avatar(f)}<div>${esc(f.short)}<br><small>${esc(f.pool)}</small></div></div><div class="none">Bowl picks not in yet</div>
        ${gr.missed ? `<div class="rankline bad">Already lost ${gr.missed} pts to games played without a pick.</div>` : ''}</div>`; }
    const gr = bowlGrade(e), r = RI.of(f.pool), o = odds?.[f.pool];
    const strip = gr.rows.map(x => `<i class="${x.status}" style="flex:${x.g.points}"></i>`).join('');
    return `<div class="panel fcard clickable" tabindex="0" style="--c:${f.color}" data-bmember="${f.key}"><div class="who">${avatar(f)}<div>${esc(f.short)}<br><small>${gr.w}–${gr.l} against the spread</small></div></div>
      <div class="big">${gr.banked}<span> pts banked</span></div>
      <div class="meta">${gr.liveNow ? `<span>Live +${gr.liveNow}</span>` : ''}<span>Lost ${gr.lost + gr.missed}</span><span>Max ${gr.maxPossible.toLocaleString()}</span><span>Exp ${Math.round(gr.expected)}</span></div>
      ${leagueIn && r ? `<div class="meta race"><span>🏟️ Bowl pool #${r.rank} of ${nEntries}${o ? ` · win <b>${pct(o.pWin)}</b> · top-10 ${pct(o.pTop10)}` : ''}</span></div>` : o && !leagueIn ? `<div class="meta race"><span>🏆 Beat the family: <b>${pct(o.pWin)}</b></span></div>` : ''}
      <div class="mini" aria-hidden="true">${strip}</div>
      ${gr.openNeed ? `<div class="rankline warn">${plural(gr.openNeed, 'game')} still to pick${nextLock(e, B, S.bowlLive) ? `; next locks ${etFull(nextLock(e, B, S.bowlLive).kickoff)}` : ''}</div>` : ''}</div>`;
  }).join('');

  // ---- the ladder: every game, width = points
  const cum = n => B.games.filter(g => g.no <= n).reduce((s, g) => s + g.points, 0);
  const segs = []; for (const g of B.games) { const key = g.round && g.round !== 'First round' ? g.round : 'Bowls'; if (segs.at(-1)?.key !== key) segs.push({ key, pts: 0, from: g.no, to: g.no }); segs.at(-1).pts += g.points; segs.at(-1).to = g.no; }
  const segLabel = s => s.key === 'Bowls' ? `#${s.from}–${s.to} · ${s.pts} pts` : `${s.key === 'Quarterfinal' ? 'QF' : s.key === 'Semifinal' ? 'SF' : s.key === 'Championship' ? 'Final' : s.key} · ${s.pts}`;
  const meKey = S.user?.key;
  const ladRows = BOWL_FAM().map(f => { const e = bowlEntryOf(f), gr = bowlGrade(e), mine = f.key === meKey;
    return `<div class="lad-row${mine ? ' me' : ''}" style="--c:${f.color}"><div class="lad-who" title="${esc(f.short)}">${avatar(f, 'sm')}<span>${esc(f.short)}${mine ? ' <small>(you)</small>' : ''}</span></div><div class="lad-cells">${gr.rows.map((x, i) => `<i class="${x.status} ${i && segs.some(s => s.from === x.g.no) ? 'gap' : ''}" style="flex:${x.g.points}" data-bowl="${x.g.no}" title="#${x.g.no} ${esc(x.g.bowl)} (${x.g.points} pts): ${x.side ? esc(bowlSide(x.g, x.side)) : 'no pick'}"></i>`).join('')}</div></div>`; }).join('');
  const playoffPts = B.games.filter(g => g.round && g.round !== 'First round').reduce((s, g) => s + g.points, 0);
  const ladder = `<div class="panel insight"><h3>🪜 The ladder</h3>
    <p><b>Everyone's bowl card, one row per person</b>${BOWL_FAM().some(f => f.key === meKey) ? ' (yours is outlined)' : ''}. Each block is one game, in order; <b>the wider the block, the more it's worth</b>, and its colour shows how that person's pick is doing. The first 20 games together are worth ${cum(20)} points; the ${B.games.filter(g => g.round && g.round !== 'First round').length} playoff games after the first round are worth ${playoffPts}.</p>
    <div class="lad-axis">${segs.map(s => `<span style="flex:${s.pts}">${segLabel(s)}</span>`).join('')}</div>${ladRows}
    <div class="legend"><span><i class="k won"></i>Covered</span><span><i class="k lost"></i>Lost</span><span><i class="k winning"></i>Live, covering</span><span><i class="k losing"></i>Live, not covering</span><span><i class="k pending"></i>To play</span><span><i class="k open"></i>Not picked yet</span><span><i class="k tbd"></i>Line to come</span><span><i class="k missed"></i>No pick in time</span></div>
    <p class="note">${decided.toLocaleString()} of ${total.toLocaleString()} points decided so far (${Math.round(100 * decided / total)}%). Tap a block for that game.</p></div>`;

  $('#main').innerHTML = `${title(`Bowl pool ${B.season}–${String(B.season + 1).slice(2)}`, `${B.games.length} games · ${first ? etShort(first) : ''} – ${last ? etShort(last) : ''} · ${total.toLocaleString()} points in all`)}
    ${howTo('bowls', '🏈 How the bowl pool works', [
      `Pick a side in every bowl game against the commissioner's bowl spread. <b>Each game is worth its number in points</b>: game #1 is worth 1, game #${B.games.length} is worth ${B.games.length}. Nothing gets ranked. ${tbG ? `The tiebreaker is total points in #${tbG.no}, the ${esc(tbG.bowl)}${tbG.lined ? ` (${esc(tbG.fav)} v ${esc(tbG.dog)})` : ''}.` : ''}`,
      `${lockNote} Lines for the later playoff games come out as the playoff goes on.`,
      `<b>The ladder</b> below is everyone's bowl card, one row per person: the wider the block, the more that game is worth.`,
      leagueTable().bowlFull ? "Bowl points are added to weekly points for the league's season (Guru Season) standings, shown in the Season column on Standings."
        : "Bowl points are added to weekly points for the league's season (Guru Season) standings. Until the commissioner's bowl results are loaded, the family's bowl points are <b>provisional</b> and don't change anyone's Standings rank.",
    ], 'bowls')}
    ${B.stages?.length ? `<div class="panel insight" style="margin-top:12px"><h3>⏰ Picks due</h3><div class="stages">${stages}</div><div class="dl-grid">${famStatus}</div><p class="note">${lockNote}</p></div>` : ''}
    ${title('Family bowl scoreboard', leagueIn ? `Ranks among the ${nEntries} bowl entries loaded · tap anyone for all ${B.games.length} picks` : `Tap anyone for all ${B.games.length} picks`)}
    <div class="grid fam">${cards}</div>
    <div style="height:12px"></div>${ladder}
    ${title('Bowl Watch', 'Live and next bowls with family picks')}<div class="leadwatch">${bowlWatch()}</div>
    ${title('The bowl slate', "Graded against the bowl sheet's spreads")}
    <div class="filters" id="bowlFilters">${[['upnext', 'Up next'], ['live', 'Live'], ['final', 'Final'], ['splits', 'Family splits'], ['playoff', 'Playoff'], ['mine', 'Mine'], ['all', `All ${B.games.length}`]]
      .map(([k, l]) => `<button class="chip ${S.bowlFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div id="bowlSlate">${bowlSlate()}</div>
    ${B.games.some(g => g.round) ? `<div style="height:12px"></div>${bowlBracket()}` : ''}
    <div style="height:12px"></div>${bowlSeasonPanel()}`;
  $$('#bowlFilters button').forEach(b => b.onclick = () => { S.bowlFilter = b.dataset.f; $$('#bowlFilters button').forEach(x => x.classList.toggle('on', x === b)); $('#bowlSlate').innerHTML = bowlSlate(); bindBowls(); });
  bindBowls();
}
function bindBowls(root = document) {
  $$('[data-bowl]', root).forEach(el => { el.onclick = ev => { ev.stopPropagation(); openBowl(+el.dataset.bowl); }; el.onkeydown = e => e.key === 'Enter' && el.click(); });
  $$('[data-bmember]', root).forEach(el => { el.onclick = () => openBowlMember(el.dataset.bmember); el.onkeydown = e => e.key === 'Enter' && el.click(); });
}
function bowlWatch() {
  const withFam = g => { const on = bowlFamOn(g); return on.fav.length + on.dog.length; };
  const lw = S.bowls.games.filter(g => g.lined && ['in'].includes(bowlState(g).state));
  const recent = S.bowls.games.filter(g => g.lined && bowlState(g).state === 'post' && Date.now() - Date.parse(g.kickoff) < 12 * 3600e3);
  const next = S.bowls.games.filter(g => g.lined && bowlState(g).state === 'pre').sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  const list = [...lw, ...recent.filter(withFam), ...next.filter(withFam).slice(0, Math.max(2, 4 - lw.length))];
  if (!list.length) list.push(...next.slice(0, 3));
  if (!list.length) return `<div class="panel empty" style="flex:1">No bowl games left to play.</div>`;
  return list.map(g => {
    const st = bowlState(g), on = bowlFamOn(g), played = st.state === 'in' || st.state === 'post';
    const cush = played && st.margin != null ? st.margin - g.spread : null;
    const head = st.state === 'post' ? `Final: ${esc(st.favCovers ? g.fav : g.dog)} covered${cush != null ? ` by ${fmtHalf(Math.abs(cush))}` : ''}` : st.state === 'in' && cush != null ? `${esc(cush > 0 ? g.fav : g.dog)} covering by ${fmtHalf(Math.abs(cush))}` : '';
    const lines = [...on.fav.map(p => ({ ...p, s: 'fav' })), ...on.dog.map(p => ({ ...p, s: 'dog' }))].map(p => {
      if (!played || (cush == null && st.state !== 'post')) return `<div class="verdict">${avatar(p.f)} ${esc(p.f.short)}: ${esc(bowlSide(g, p.s))}</div>`;
      const c = cush != null ? (p.s === 'fav' ? cush : -cush) : (p.s === 'fav') === st.favCovers ? 1 : -1;
      const [txt, cls] = st.state === 'post' ? [c > 0 ? `banked ${g.points}` : `lost ${g.points}`, c > 0 ? 'safe' : 'gone'] : c > 0 ? [c < 8 ? `up ${fmtHalf(c)}. Not safe` : `up ${fmtHalf(c)}`, c < 8 ? 'danger' : 'safe'] : [`needs ${fmtHalf(-c)}`, 'gone'];
      return `<div class="verdict ${cls}">${avatar(p.f)} ${esc(p.f.short)} (${esc(p.s === 'fav' ? g.fav : g.dog)}): ${txt}</div>`; }).join('');
    return `<div class="panel lw clickable" data-bowl="${g.no}"><div class="hd"><span>${ptsBadge(g)} ${esc(g.bowl)}</span><span>${st.state === 'pre' ? etTime(g.kickoff) : esc(st.detail || '')}</span></div>
      <div class="sc"><span style="font-size:14px">${esc(g.fav)} −${fmtHalf(g.spread)}</span>${played && st.favScore != null ? `<span>${st.favScore}</span>` : ''}</div>
      <div class="sc"><span style="font-size:14px">${esc(g.dog)} +${fmtHalf(g.spread)}</span>${played && st.dogScore != null ? `<span>${st.dogScore}</span>` : ''}</div>
      ${head ? `<div class="muted" style="font-size:12px;margin-bottom:4px">${head}</div>` : ''}${lines || '<div class="muted" style="font-size:12px">No family picks on this one.</div>'}</div>`;
  }).join('');
}
function bowlSlate() {
  const f = S.bowlFilter, me = fam(S.user?.key);
  const games = S.bowls.games.filter(g => {
    const st = bowlState(g), on = bowlFamOn(g);
    if (f === 'upnext') return !['post', 'void'].includes(st.state);
    if (f === 'live') return st.state === 'in'; if (f === 'final') return st.state === 'post';
    if (f === 'splits') return on.fav.length && on.dog.length; if (f === 'playoff') return !!g.round;
    if (f === 'mine') return !!bowlEntryOf(me)?.picks?.[g.no]; return true;
  }).sort((a, b) => (Date.parse(a.kickoff) || 0) - (Date.parse(b.kickoff) || 0) || a.no - b.no);
  if (!games.length) return `<div class="panel empty">${f === 'mine' ? 'None of your bowl picks are loaded yet.' : 'Nothing here right now.'}</div>`;
  let out = '', day = '';
  for (const g of games) { const d = g.kickoff ? etDay(g.kickoff) : 'Date to come'; if (d !== day) { out += `<div class="day-hd">${esc(d.toUpperCase())}</div>`; day = d; } out += bowlRow(g); }
  return out;
}
function bowlRow(g) {
  const st = bowlState(g), on = bowlFamOn(g), played = st.state === 'in' || st.state === 'post';
  const favCov = played && st.favCovers, dogCov = played && !st.favCovers;
  const team = side => {
    const nm = side === 'fav' ? g.fav : g.dog, logo = side === 'fav' ? g.espn?.favLogo : g.espn?.dogLogo, no = side === 'fav' ? g.fav_no : g.dog_no;
    if (!g.lined) return `<div class="team"><span class="nm ${side === 'fav' && g.seed ? '' : 'muted'}">${esc(side === 'fav' && g.seed ? g.seed : 'TBD')}</span><span class="pn">#${no}</span></div>`;
    return `<div class="team ${(side === 'fav' ? favCov : dogCov) ? 'cover' : ''}">${logo ? `<img src="${logo}" alt="" loading="lazy">` : ''}<span class="nm">${esc(nm)}</span><span class="sp">${side === 'fav' ? '−' : '+'}${fmtHalf(g.spread)}</span><span class="pn">#${no}</span></div>`;
  };
  const mk = S.bowlResearch?.[g.fav_no], mkTxt = mk && !mk.noMarket && Number.isFinite(mk.line) ? `Market now: ${esc(mk.line > 0 ? g.fav : g.dog)} −${fmtHalf(Math.abs(mk.line))}` : '';
  const mid = !g.lined ? `<div class="score" style="font-size:13px">${g.kickoff ? etTime(g.kickoff) : ''}</div><div class="st">Line to come</div>`
    : st.state === 'void' ? `<div class="score void-tag">${esc(String(st.detail).toUpperCase())}</div>`
    : st.state === 'pre' ? `<div class="score" style="font-size:14px">${etTime(g.kickoff)}</div><div class="st">${mkTxt || (S.bowlLive.get(g.espn?.id)?.broadcast ? esc(S.bowlLive.get(g.espn.id).broadcast) : '')}</div>`
    : `<div class="score">${st.favScore ?? ''}${st.favScore != null ? '–' : ''}${st.dogScore ?? ''}</div><div class="st ${st.state === 'in' ? 'in' : ''}">${esc(st.detail || 'Final')}${st.official ? ' · official' : ''}</div>${st.state === 'in' ? `<div class="coverbar"><i style="left:0;width:${(st.pFav ?? 0.5) * 100}%"></i></div>` : ''}`;
  const split = on.fav.length && on.dog.length, wk = sameGameWeek(g);
  return `<div class="bowl-row"><div class="bowl-hd">${ptsBadge(g)}<span>#${g.no} · ${esc(g.bowl)}</span>${g.round ? `<span class="cfp">CFP ${esc(g.round.toLowerCase())}</span>` : ''}${g.no === S.bowls.tiebreakerGame ? '<span class="cfp">Tiebreaker</span>' : ''}${split ? '<span class="split">Family split</span>' : ''}${wk ? `<span class="cfp">Also week ${S.week.week} #${wk.fav_no}</span>` : ''}</div>
    <div class="panel game clickable" tabindex="0" data-bowl="${g.no}"><div class="side">${team('fav')}<div class="picks">${on.fav.map(bowlChip).join('')}</div></div><div class="mid">${mid}</div><div class="side r">${team('dog')}<div class="picks">${on.dog.map(bowlChip).join('')}</div></div></div></div>`;
}
function bowlBracket() {
  const G = S.bowls.games.filter(g => g.round), cols = ['First round', 'Quarterfinal', 'Semifinal', 'Championship'];
  const winner = g => { const st = bowlState(g); if (st.state !== 'post' || st.margin == null) return null; return st.margin > 0 ? g.fav : g.dog; };
  const node = g => { const st = bowlState(g), w = winner(g);
    const t = (nm, sp) => `<div class="bt ${w && nm === w ? 'win' : ''}">${esc(nm)}${sp ? ` <span class="muted">${sp}</span>` : ''}</div>`;
    return `<div class="bnode clickable" data-bowl="${g.no}"><div class="bhd">${ptsBadge(g)} ${esc(g.bowl.replace(/^CFP /, ''))}</div>
      ${g.lined ? t(g.fav, `−${fmtHalf(g.spread)}${st.state !== 'pre' && st.favScore != null ? ' · ' + st.favScore : ''}`) + t(g.dog, `+${fmtHalf(g.spread)}${st.state !== 'pre' && st.dogScore != null ? ' · ' + st.dogScore : ''}`) : t(g.seed || 'TBD', g.seed ? '(seed)' : '') + t('TBD', '')}
      <div class="bwhen">${g.kickoff ? etShort(g.kickoff) : ''}${st.state === 'in' ? ' · <b class="warn">live</b>' : ''}</div></div>`; };
  const pts = G.reduce((s, g) => s + g.points, 0);
  return `<div class="panel insight"><h3>🏆 Playoff path</h3><p>The College Football Playoff games are worth ${pts.toLocaleString()} of the ${bowlTotal(S.bowls).toLocaleString()} points. Lines for the later rounds come by email; when the amended sheet is uploaded, the teams and lines fill in here.</p>
    <div class="bracket">${cols.filter(c => G.some(g => g.round === c)).map(c => `<div class="bcol"><div class="bct">${c === 'Championship' ? 'Final' : c + 's'}${(() => { const d = G.filter(g => g.round === c && g.kickoff).map(g => g.kickoff).sort(); return d.length ? ' · ' + etShort(d[0]) + (etShort(d.at(-1)) !== etShort(d[0]) ? '–' + etShort(d.at(-1)) : '') : ''; })()}</div>${G.filter(g => g.round === c).map(node).join('')}</div>`).join('')}</div></div>`;
}
// Weeks + bowls: the league's season (Guru Season) total.
function bowlSeasonPanel() {
  const T = leagueTable(); if (!T.rows.length) return '';
  const withB = T.rows.map(r => ({ r, b: bowlPointsFor(r.name) }));
  const known = T.bowlKnown, full = T.bowlFull;
  const tot = x => x.r.total + (x.b?.pts || 0);
  const rk = ranks(withB.map(tot));
  const famRows = withB.map((x, i) => ({ ...x, srank: rk[i] })).filter(x => x.r.f);
  const hist = (() => { try { const h = S.hist?.[Math.max(...Object.keys(S.hist || {}).map(Number))]; return h?.bowls ? { max: h.bowls.maxPoints, top: Math.max(...h.entries.map(e => e.total || 0)), yr: h.season } : null; } catch { return null; } })();
  return `<div class="panel insight"><h3>➕ Weeks + bowls = the season</h3>
    <p>The league's season standings (Guru Season) add bowl points to weekly points, and the bowl pool is worth ${bowlTotal(S.bowls).toLocaleString()} points: about as much as a whole regular season.${hist ? ` In ${hist.yr} it was worth ${hist.max.toLocaleString()}; the best weekly total was ${hist.top}.` : ''}</p>
    <div class="tbl-wrap"><table class="mt"><thead><tr><th class="l">Name</th><th>Weeks 1–${T.weeks}</th><th>Bowls${full ? '' : '*'}</th><th>Season${full ? '' : '*'}</th><th>${full ? 'Rank' : ''}</th></tr></thead><tbody>
    ${famRows.sort((a, b) => tot(b) - tot(a)).map(x => `<tr class="clickable" data-bmember="${x.r.f.key}"><td class="l">${avatar(x.r.f, 'sm')} ${esc(x.r.f.short)}</td><td class="num">${x.r.total}</td><td class="num">${x.b ? x.b.pts + (x.b.official ? '' : '<span class="muted">*</span>') : '<span class="muted">–</span>'}</td><td class="num"><b>${tot(x)}</b></td>
      <td class="num">${full ? `#${x.srank} <span class="${x.srank < x.r.rank ? 'up' : x.srank > x.r.rank ? 'dn' : 'muted'}">${x.srank < x.r.rank ? '▲' + (x.r.rank - x.srank) : x.srank > x.r.rank ? '▼' + (x.srank - x.r.rank) : '–'}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">*Graded here from the bowl picks; the commissioner's totals replace these. ${full ? 'Arrows compare with the weeks-only rank.' : `Provisional: only ${known} of ${T.rows.length} league entries have bowl points loaded, so this compares the family only. League season ranks show once the commissioner's bowl results (or most of the league's bowl picks) are loaded.`}${full ? ' Standings has the same Bowls and Season columns.' : ''}</p></div>`;
}

// ---------- bowl cards ----------
function openBowl(no) {
  const g = S.bowls?.games.find(x => x.no === no); if (!g) return;
  const draw = () => {
    const st = bowlState(g), on = bowlFamOn(g), live = S.bowlLive.get(g.espn?.id), wk = sameGameWeek(g);
    const kicker = `#${g.no} · ${g.bowl}${g.round ? '' : ''} · ${g.kickoff ? etFull(g.kickoff) : 'date to come'}`;
    if (!g.lined) return `${modalHead(kicker, `${esc(g.seed || 'TBD')} <span class="muted">v</span> TBD`)}<div class="mb">
      <p>${ptsBadge(g)} This ${g.round ? `playoff ${esc(g.round.toLowerCase())}` : 'game'} doesn't have a line yet. The commissioner emails it later${(() => { const s = S.bowls.stages?.find(s => g.no >= s.from && g.no <= s.to); return s ? `${s.linesBy ? ` (by ${etShort(s.linesBy + 'T17:00Z')})` : ''}; picks are due ${etFull(s.due)} ET` : ''; })()}.</p>
      ${famPickList(g, on)}</div>`;
    const cushion = st.margin == null ? null : st.margin - g.spread, pos = cushion == null ? 50 : Math.max(3, Math.min(97, 50 + cushion / 21 * 47));
    const mk = S.bowlResearch?.[g.fav_no], lg = leagueBowlSplit(g);
    const espnUrl = g.espn ? `https://www.espn.com/college-football/game/_/gameId/${g.espn.id}` : null;
    return `${modalHead(kicker, `${esc(g.fav)} −${fmtHalf(g.spread)} <span class="muted">v</span> ${esc(g.dog)}`)}
      <div class="mb">
        ${st.state === 'pre' || st.state === 'void' ? '' : st.favScore == null ? `<div class="kv"><div><b>${esc(st.favCovers ? g.fav : g.dog)} covered</b><span>Official result from the commissioner's matrix</span></div></div>` : `<div class="kv"><div><b>${st.favScore}–${st.dogScore}</b><span>${esc(g.fav)}–${esc(g.dog)}${st.official ? ' (official)' : ''}</span></div>
          ${cushion != null ? `<div><b>${esc(cushion > 0 ? g.fav : g.dog)}</b><span>${st.state === 'post' ? 'covered' : 'covering'} by ${fmtHalf(Math.abs(cushion))}</span></div>` : ''}
          ${st.state === 'in' ? `<div><b>${pct(st.pFav)}</b><span>${esc(g.fav)} cover chance (live)</span></div>` : ''}</div>
          ${cushion != null ? `<div class="gauge"><div class="zero"></div><div class="needle" style="left:${pos}%"></div></div><div class="gauge-l"><span>◀ ${esc(g.dog)} covering</span><span>on the number</span><span>${esc(g.fav)} covering ▶</span></div>` : ''}
          ${live?.situation?.last ? `<p class="note">Last play: ${esc(live.situation.last)}</p>` : ''}`}
        ${g.espn?.id && !db.LOCAL ? `<p class="nf-follow"><button class="btn ghost small" data-follow>${S.follows?.has(g.espn.id) ? '🔔 Following this game' : '🔕 Follow this game'}</button> <span class="muted">${S.follows?.has(g.espn.id) ? 'tap to stop' : 'get its updates on your phone'}</span></p>` : ''}
        <h4>The numbers</h4>
        <div class="kv"><div><b>${g.points}</b><span>Points this game is worth</span></div>
          <div><b>${esc(g.fav)} −${fmtHalf(g.spread)}</b><span>Bowl sheet line (fixed)</span></div>
          ${mk && !mk.noMarket && Number.isFinite(mk.line) ? `<div><b>${esc(mk.line > 0 ? g.fav : g.dog)} −${fmtHalf(Math.abs(mk.line))}</b><span>Market line now${mk.line === g.spread ? ' (same as the sheet)' : ''}</span></div>
            <div><b>${pct(mk.p)} / ${pct(1 - mk.p)}</b><span>Cover chance at the sheet's line, favorite / underdog</span></div>` : `<div><b>No line yet</b><span>No DraftKings line on ESPN</span></div>`}
          ${lg.n ? `<div><b>${lg.fav} / ${lg.dog}</b><span>Rest of the league on ${esc(g.fav)} / ${esc(g.dog)}</span></div>` : ''}
          ${g.no === S.bowls.tiebreakerGame ? `<div><b>Tiebreaker</b><span>Total points in this game</span></div>` : ''}</div>
        ${wk ? weeklyCrossRef(g, wk) : ''}
        ${famPickList(g, on)}
        ${espnUrl ? `<p class="note"><a href="${espnUrl}" target="_blank" rel="noopener">Open ESPN gamecast ↗</a>${g.espn.venue ? ' · ' + esc(g.espn.venue) : ''}</p>` : ''}
      </div>`;
  };
  const mount = m => { bindBowls(m); $$('[data-game]', m).forEach(el => el.onclick = () => openGame(+el.dataset.game));
    const fb = $('[data-follow]', m); if (fb) fb.onclick = async () => { const on = !S.follows?.has(g.espn.id); fb.disabled = true;
      try { await db.setFollow(g.espn.id, null, on); S.follows ??= new Set(); on ? S.follows.add(g.espn.id) : S.follows.delete(g.espn.id); } catch { /* keep the old state */ }
      m.innerHTML = draw(); mount(m); }; };
  openModal(draw(), { onMount: mount });
  modalRefresher = () => { const m = $('.modal'); if (m) { m.innerHTML = draw(); mount(m); } };
}
function famPickList(g, on) {
  const row = (p, side) => `<div class="pickrow clickable" data-bmember="${p.f.key}"><span class="cf ${p.status}">${g.points}</span><div class="grow">${avatar(p.f)} <b>${esc(p.f.short)}</b></div><div class="rt">${p.status === 'won' ? `+${g.points}` : p.status || ''}</div></div>`;
  const none = BOWL_FAM().filter(f => !on.fav.some(p => p.f === f) && !on.dog.some(p => p.f === f));
  return `<h4>${g.lined ? `${esc(g.fav)} −${fmtHalf(g.spread)}` : esc(g.seed || 'Favorite')} backers</h4>${on.fav.map(p => row(p, 'fav')).join('') || '<div class="muted" style="font-size:13px">Nobody in the family.</div>'}
    <h4>${g.lined ? `${esc(g.dog)} +${fmtHalf(g.spread)}` : 'Underdog'} backers</h4>${on.dog.map(p => row(p, 'dog')).join('') || '<div class="muted" style="font-size:13px">Nobody in the family.</div>'}
    ${none.length ? `<p class="note">No pick yet: ${none.map(f => esc(f.short)).join(', ')}.${bowlStarted(g, S.bowlLive) || bowlState(g).state === 'post' ? ' This game has started, so it counts as a loss for them.' : ''}</p>` : ''}`;
}
// The same game on this week's sheet: two lines, two results.
function weeklyCrossRef(b, g) {
  const wkOn = allEntriesForGame(g), bOn = bowlFamOn(b);
  const flip = b.fav !== g.fav && (b.fav === g.dog || teamKey(b.fav) === teamKey(g.dog));
  const diff = flip || b.spread !== g.spread;
  return `<h4>In both pools</h4><div class="two-pools">
    <div class="pool clickable" data-game="${g.fav_no}"><div class="ptag wk">Week ${S.week.week} sheet · #${g.fav_no}</div><div class="pl"><b>${esc(g.fav)} −${fmtHalf(g.spread)}</b> v ${esc(g.dog)}</div>
      ${[...wkOn.fav.map(p => ({ ...p, s: 'fav' })), ...wkOn.dog.map(p => ({ ...p, s: 'dog' }))].map(p => `<div class="verdict">${avatar(p.e.f)} ${esc(p.e.f.short)}: ${p.conf} on ${esc(p.s === 'fav' ? g.fav : g.dog)}</div>`).join('') || '<div class="muted" style="font-size:12.5px">No family picks</div>'}</div>
    <div class="pool"><div class="ptag bw">Bowl pool #${b.no} · ${b.points} pts</div><div class="pl"><b>${esc(b.fav)} −${fmtHalf(b.spread)}</b> v ${esc(b.dog)}</div>
      ${[...bOn.fav.map(p => ({ ...p, s: 'fav' })), ...bOn.dog.map(p => ({ ...p, s: 'dog' }))].map(p => `<div class="verdict">${avatar(p.f)} ${esc(p.f.short)}: ${esc(bowlSide(b, p.s))}</div>`).join('') || '<div class="muted" style="font-size:12.5px">No family picks</div>'}</div></div>
    ${diff ? `<p class="note">⚠️ The two sheets ${flip ? '<b>disagree on the favorite</b>' : 'have different spreads'}. One final score, graded against each sheet's own line, so a pick can win in one pool and lose in the other.</p>` : ''}`;
}
const teamKey = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
function openBowlMember(key) {
  const f = fam(key); if (!f) return;
  const draw = () => {
    const e = bowlEntryOf(f), gr = bowlGrade(e), RI = bowlRankInfo(), r = RI.of(f.pool), o = bowlOdds()?.[f.pool];
    const leagueIn = RI.n > BOWL_FAM().filter(x => bowlEntryOf(x)).length;
    const rows = gr.rows.map(x => { const g = x.g, st = x.st;
      const what = x.side ? `<b>${esc(bowlSide(g, x.side))}</b> <span class="muted">v ${esc(x.side === 'fav' ? g.dog : g.fav)}</span>` : g.lined ? `<span class="muted">No pick${x.status === 'missed' ? ' (counts as a loss)' : ' yet'}: ${esc(g.fav)} v ${esc(g.dog)}</span>` : `<span class="muted">${x.team ? `Team #${x.team}` : 'No pick yet'} · line to come</span>`;
      const where = !g.lined ? '' : st.state === 'pre' ? etTime(g.kickoff) : st.state === 'void' ? esc(st.detail) : st.favScore == null ? 'Final (official)' : `${st.favScore}–${st.dogScore} ${esc(st.detail || 'Final')}${x.cushion != null && st.state !== 'pre' ? ` · ${x.cushion > 0 ? 'covering' : 'short'} by ${fmtHalf(Math.abs(x.cushion))}` : ''}`;
      const rt = x.status === 'won' ? `+${g.points}` : x.status === 'lost' || x.status === 'missed' ? '0' : x.side && g.lined && st.state !== 'post' ? pct(x.pSide) : '';
      return `<div class="pickrow clickable" data-bowl="${g.no}"><span class="cf ${x.status === 'missed' ? 'lost' : x.status}">${g.points}</span><div class="grow">${what}<small>#${g.no} ${esc(g.bowl)}${where ? ' · ' + where : ''}</small></div><div class="rt">${rt}<br><span class="muted">${x.status === 'pending' && g.lined ? 'to cover' : x.status === 'open' ? 'to pick' : x.status === 'tbd' ? 'line to come' : x.status === 'missed' ? 'no pick' : x.status}</span></div></div>`; }).join('');
    return `${modalHead(`Bowl pool ${S.bowls.season}–${String(S.bowls.season + 1).slice(2)}${leagueIn && r ? ` · #${r.rank} of ${RI.n}` : ''}`, `${esc(f.short)} <span class="muted" style="font-size:14px">${esc(f.pool)}</span>`, avatar(f, 'lg'))}
      <div class="mb">${!e ? `<p>No bowl picks loaded for ${esc(f.short)} yet.${gr.missed ? ` Games already played without a pick count as losses: ${gr.missed} points so far.` : ''}</p>` : ''}
        <div class="kv"><div><b>${gr.banked}</b><span>Points banked</span></div><div><b>${gr.maxPossible.toLocaleString()}</b><span>Max possible</span></div><div><b>${Math.round(gr.expected)}</b><span>Expected</span></div>
          <div><b>${gr.w}–${gr.l}</b><span>Against the spread</span></div>${o ? `<div><b>${pct(o.pWin)}</b><span>Chance to win the ${leagueIn ? 'bowl pool' : 'family'}</span></div>` : ''}${o && leagueIn ? `<div><b>${pct(o.pTop10)}</b><span>Top-10 finish</span></div>` : ''}
          <div><b>${gr.tiebreaker ?? '–'}</b><span>Tiebreaker (total points in #${S.bowls.tiebreakerGame})</span></div></div>
        <h4>All ${S.bowls.games.length} games</h4>${rows}</div>`;
  };
  const mount = m => bindBowls(m);
  openModal(draw(), { onMount: mount });
  modalRefresher = () => { const m = $('.modal'); if (m) { m.innerHTML = draw(); mount(m); } };
}

// ---------- Game Day strip, the weekly card's cross-reference, the Lab section ----------
function bowlStrip() {
  if (!bowlOn()) return '';
  const now = Date.now(), G = S.bowls.games.filter(g => g.lined && g.kickoff);
  const live = G.filter(g => bowlState(g).state === 'in');
  const soon = G.filter(g => bowlState(g).state === 'pre').sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  const me = fam(S.user?.key), e = bowlEntryOf(me), gr = e ? bowlGrade(e) : null, RI = bowlRankInfo(), r = me ? RI.of(me.pool) : null;
  const leagueIn = RI.n > BOWL_FAM().filter(x => bowlEntryOf(x)).length;
  if (!live.length && !soon.length && !gr) return '';
  const nearSoon = soon.filter(g => Date.parse(g.kickoff) - now < 36 * 3600e3);
  const pickTxt = g => { const t = e?.picks?.[g.no], s = t ? teamSide(g, t) : null; return s ? `you have ${esc(bowlSide(g, s))}` : e ? 'no pick from you yet' : ''; };
  const lines = [...live.map(g => { const st = bowlState(g); return `#${g.no} ${esc(g.bowl)} (${g.points} pts) is live: ${esc(g.fav)} ${st.favScore}, ${esc(g.dog)} ${st.dogScore}${pickTxt(g) ? ' · ' + pickTxt(g) : ''}`; }),
    ...(nearSoon.length ? nearSoon : soon).slice(0, live.length ? 1 : 2).map(g => `Next: #${g.no} ${esc(g.bowl)} (${g.points} pts), ${etTime(g.kickoff)}${pickTxt(g) ? ' · ' + pickTxt(g) : ''}`)];
  return `<div class="panel bowl-banner clickable" id="bowlStrip"><div><b>🏈 Bowl pool</b>${gr ? ` · you have ${gr.banked} pts${leagueIn && r ? ` (#${r.rank} of ${RI.n})` : ''}${gr.openNeed ? ` · <span class="warn">${plural(gr.openNeed, 'game')} still to pick</span>` : ''}` : ''}</div>
    ${lines.length ? `<div class="muted">${lines.join('<br>')}</div>` : ''}<a>Open Bowls ›</a></div>`;
}
function bowlCrossRefOnWeekly(g) {
  const b = sameGameBowl(g); if (!b || !b.lined) return '';
  return weeklyCrossRef(b, g).replace('<h4>In both pools</h4>', `<h4>Also in the bowl pool <a href="#" data-bowl="${b.no}" style="font-size:12px;font-weight:600">open #${b.no} ›</a></h4>`);
}
function labBowls() {
  if (!bowlOn()) return '';
  const B = S.bowls, R = S.bowlResearch || {}, now = Date.now();
  const famChips = g => { const on = bowlFamOn(g); return { fav: on.fav.map(bowlChip).join(''), dog: on.dog.map(bowlChip).join('') }; };
  // Sheet vs market: the cover chance at the bowl sheet's own line, for games still to play.
  const val = B.games.filter(g => g.lined && bowlState(g).state === 'pre' && R[g.fav_no] && !R[g.fav_no].noMarket)
    .map(g => ({ g, p: R[g.fav_no].p, line: R[g.fav_no].line })).sort((a, b) => Math.abs(b.p - 0.5) - Math.abs(a.p - 0.5)).slice(0, 12);
  const valRows = val.map(({ g, p, line }) => { const side = p >= 0.5 ? 'fav' : 'dog', ch = famChips(g), d = line - g.spread;
    const move = line < 0 ? `Favorite flipped to ${esc(g.dog)}` : d === 0 ? 'Same as the sheet' : `${fmtHalf(Math.abs(d))} toward ${esc(d > 0 ? g.fav : g.dog)}`;
    return `<tr class="row" data-bowl="${g.no}"><td class="num">${ptsBadge(g)}</td><td class="l">${esc(g.fav)} −${fmtHalf(g.spread)} v ${esc(g.dog)}<br><small class="muted">#${g.no} ${esc(g.bowl)} · ${etTime(g.kickoff)}</small></td>
      <td class="l">${esc(line > 0 ? g.fav : g.dog)} −${fmtHalf(Math.abs(line))}<br><small class="muted">${move}</small></td><td class="l"><b>${esc(bowlSide(g, side))}</b><br><small class="muted">${pct(side === 'fav' ? p : 1 - p)} to cover</small></td>
      <td class="l">${side === 'fav' ? ch.fav : ch.dog}${(side === 'fav' ? ch.dog : ch.fav) ? ` <span class="muted">against:</span> ${side === 'fav' ? ch.dog : ch.fav}` : ''}</td></tr>`; }).join('');
  // Family splits, by points.
  const splits = B.games.filter(g => { const on = bowlFamOn(g); return on.fav.length && on.dog.length; }).sort((a, b) => b.points - a.points).slice(0, 8);
  // Against the crowd: family picks most of the league's loaded bowl cards went the other way on.
  const lgN = Object.keys(B.picks || {}).length - BOWL_FAM().filter(f => bowlEntryOf(f)).length;
  const lonely = lgN >= 20 ? BOWL_FAM().flatMap(f => { const e = bowlEntryOf(f); return e ? Object.entries(e.picks).map(([no, t]) => { const g = B.games.find(x => x.no === +no); const sp = g && leagueBowlSplit(g), side = g && teamSide(g, t);
    return sp?.n >= 10 ? { f, g, side, share: (side === 'fav' ? sp.fav : sp.dog) / sp.n } : null; }).filter(x => x && x.share < 0.35) : []; }).sort((a, b) => b.g.points - a.g.points).slice(0, 6) : [];
  return `${title('Bowl pool', 'Where the bowl sheet and the market disagree, and where the family does')}
    <div class="grid two">
      <div class="panel insight" style="grid-column:1/-1"><h3>📈 Sheet vs market</h3><p>The bowl sheet's lines were set in early December. Since then opt-outs, coaching changes and money have moved the market. These are the games still to play where the market most favors one side <b>at the sheet's line</b>.</p>
        ${valRows ? `<div class="tbl-wrap"><table class="mt"><thead><tr><th>Pts</th><th class="l">Sheet</th><th class="l">Market now</th><th class="l">Better side</th><th class="l">Family on it</th></tr></thead><tbody>${valRows}</tbody></table></div>` : '<p class="muted">No market lines on ESPN yet.</p>'}
        <p class="note">From DraftKings' lines on ESPN; even the best edges are only a few points above 50%.</p></div>
      <div class="panel insight"><h3>⚔️ Family splits</h3>${splits.length ? splits.map(g => { const ch = famChips(g); return `<div class="stat-row clickable" data-bowl="${g.no}"><span>${ptsBadge(g)} ${esc(g.fav)} v ${esc(g.dog)}</span><span>${ch.fav} <span class="muted">v</span> ${ch.dog}</span></div>`; }).join('') : '<p>No splits yet: the family agrees on every bowl picked so far (or only one card is in).</p>'}</div>
      ${lgN >= 20 ? `<div class="panel insight"><h3>🧭 Against the crowd</h3>${lonely.length ? lonely.map(x => `<div class="stat-row clickable" data-bowl="${x.g.no}"><span>${avatar(x.f, 'sm')} ${esc(x.f.short)}: ${esc(bowlSide(x.g, x.side))}</span><span class="num">${ptsBadge(x.g)} only ${pct(x.share)} agree</span></div>`).join('') : '<p>No family bowl pick goes against most of the league.</p>'}</div>` : ''}
    </div>`;
}

// ---------- Upload: the bowl odds sheet (and amended sheets), entry forms, the bowl matrix ----------
function bowlUploadCard() {
  return `<div class="panel insight" style="margin-top:12px"><h3>🏈 Bowl pool files</h3><p>Drop any bowl file here; the app tells them apart. Nothing is saved until you confirm.</p>
    <ul class="tight"><li><b>Bowl odds sheet (.doc)</b>: sets up every bowl and matches it to ESPN. An amended sheet later (the playoff lines) fills in those games and never touches anyone's picks.</li>
    <li><b>Entry forms (.xls)</b>: one person's bowl picks. Partial forms are fine; a later form adds the new games and keeps the earlier picks.</li>
    <li><b>The commissioner's bowl matrix (.xls)</b>: everyone's picks, for league ranks and odds, plus the official winners if it has them.</li></ul>
    <div class="drop" id="dropBowls" style="margin-top:10px">Drop bowl files here or <label style="text-decoration:underline;cursor:pointer">browse<input type="file" id="fileBowls" accept=".doc,.xls,.xlsx" multiple hidden></label></div>
    <div id="bowlsOut" class="note"></div></div>`;
}
async function uploadBowls(files) {
  const out = $('#bowlsOut');
  const docs = files.filter(f => /\.doc$/i.test(f.name)), sheets = files.filter(f => /\.xlsx?$/i.test(f.name)), other = files.filter(f => !docs.includes(f) && !sheets.includes(f));
  if (other.length) { out.innerHTML = `<span class="err">${other.map(f => esc(f.name)).join(', ')}: bowl files are .doc (odds sheets) or .xls (picks).</span>`; return; }
  if (docs.length > 1) { out.innerHTML = 'Drop one bowl odds sheet at a time.'; return; }
  if (docs.length) return bowlSheetPreview(docs[0]);
  return bowlPicksPreview(sheets);
}
async function bowlSheetPreview(file) {
  const out = $('#bowlsOut'); out.innerHTML = 'Reading…';
  if (!file.size || file.size > MAX_ODDS_BYTES) { out.innerHTML = `<span class="err">${esc(file.name)}: ${file.size ? 'too big for an odds sheet' : 'file is empty'}.</span>`; return; }
  let sheet;
  try { sheet = parseBowlSheet(docText((await loadXLSX()).CFB, await file.arrayBuffer())); } catch (err) { out.innerHTML = `<span class="err">Couldn't read ${esc(file.name)}: ${esc(err.message)}</span>`; return; }
  if (!sheet.games.length) { out.innerHTML = `<span class="err">No bowl games found in ${esc(file.name)}. Is it the bowl odds sheet? (Weekly odds sheets go in the box above.)</span>`; return; }
  const existing = await db.loadDataset('bowls');
  const same = existing && existing.season === sheet.season;
  let games, m = null;
  if (same) { m = mergeBowlSheet(existing, sheet); games = m.games; } else games = sheet.games;
  out.innerHTML = `<p class="muted">${sheet.games.length} bowl games in ${esc(file.name)}. Matching to ESPN…</p>`;
  let unmatched;
  try { const toMatch = games.filter(g => g.lined && !g.espn); ({ unmatched } = await matchBowls(toMatch, await aliasesJson())); }
  catch (err) { out.innerHTML = `<span class="err">ESPN lookup failed: ${esc(err.message)}. Try again in a minute.</span>`; return; }
  const lined = games.filter(g => g.lined), tbd = games.filter(g => !g.lined);
  const list = (h, xs, cls = '') => xs.length ? `<h4 style="margin:10px 0 4px">${h}</h4><div class="${cls}">${xs.map(esc).join('<br>')}</div>` : '';
  const stages = (sheet.stages || []).map(s => `${s.from === s.to ? `Game ${s.from}` : `Games ${s.from}–${s.to}`}${s.tiebreaker ? ' + tiebreaker' : ''}: due ${etFull(s.due)} ET${s.linesBy ? ` (lines by ${s.linesBy})` : ''}`);
  const tb = games.find(g => g.no === sheet.tiebreakerGame);
  const flagged = unmatched.length || sheet.problems.length || (m && m.changed.length) || (existing && !same);
  out.innerHTML = `<div class="upl-sum">${pill('new', `${sheet.season}–${String(sheet.season + 1).slice(2)}: ${games.length} games`)} ${pill('same', `${lined.length} with lines`)} ${tbd.length ? pill('changed', `${tbd.length} lines to come`) : ''} ${pill(unmatched.length ? 'bad' : 'same', `${lined.length - unmatched.length}/${lined.length} found on ESPN`)}</div>
    ${same ? `<p><b>Updating the saved bowl pool.</b> ${m.newlyLined.length ? `Newly lined: ${m.newlyLined.map(n => '#' + n).join(', ')}.` : 'No new lines.'} Picks stay as they are.</p>` : existing ? `<p class="err">A ${existing.season} bowl pool is saved. Publishing replaces it (its picks too).</p>` : ''}
    <p>Tiebreaker: ${tb ? `#${tb.no} ${esc(tb.bowl)}${tb.lined ? ` (${esc(tb.fav)} v ${esc(tb.dog)})` : ''}` : '<span class="err">not found on the sheet</span>'}.</p>
    ${list('Deadlines', stages)}
    ${list('Not found on ESPN (these show without live scores)', unmatched.map(g => `#${g.no} ${g.fav} v ${g.dog} (${g.bowl})`), 'err')}
    ${list('Lines to come', tbd.map(g => `#${g.no} ${g.bowl}${g.seed ? ` (${g.seed} v TBD)` : ''}`))}
    ${list('Changed lines (check these: picks on them are kept as team numbers)', m?.changed || [], 'err')}
    ${list('Sheet oddities', sheet.problems)}
    ${flagged ? `<label style="display:flex;gap:8px;margin-top:8px"><input type="checkbox" id="bowlAck"> I've checked the flagged items above</label>` : ''}
    <button class="btn gold" id="bowlGo" style="margin-top:10px">${same ? 'Save the update' : 'Publish the bowl pool'}</button> <button class="btn ghost" id="bowlNo" style="margin-top:10px">Cancel</button>`;
  $('#bowlNo').onclick = () => { out.innerHTML = 'Cancelled. Nothing was saved.'; };
  $('#bowlGo').onclick = async () => {
    if ($('#bowlAck') && !$('#bowlAck').checked) { alert('Please tick the box to confirm the flagged items.'); return; }
    $('#bowlGo').disabled = true;
    try {
      const fresh = await db.loadDataset('bowls');
      const val = same && fresh?.season === sheet.season
        ? { ...fresh, games: mergeBowlSheet(fresh, { games }).games.map(g => ({ ...g, espn: games.find(x => x.no === g.no)?.espn ?? g.espn })), stages: sheet.stages?.length ? sheet.stages : fresh.stages, tiebreakerGame: sheet.tiebreakerGame ?? fresh.tiebreakerGame, updated: new Date().toISOString(), source: String(file.name).slice(0, 80) }
        : { season: sheet.season, built: new Date().toISOString(), source: String(file.name).slice(0, 80), games, tiebreakerGame: sheet.tiebreakerGame, stages: sheet.stages, picks: {}, official: null };
      await db.saveDataset('bowls', val); S.bowls = val; bowlFullAt = 0; await refreshBowlLive().catch(() => {}); showBowlsTab();
      out.innerHTML = `✅ ${same ? 'Updated' : 'Published'} the bowl pool (${val.games.length} games, ${val.games.filter(g => g.lined).length} with lines). The Bowls tab shows for everyone on their next refresh.`;
    } catch (err) { out.innerHTML = `<span class="err">Save failed: ${esc(err.message)}</span>`; }
  };
}
async function bowlPicksPreview(files) {
  const out = $('#bowlsOut'); out.innerHTML = 'Reading…';
  const probs = fileProblems(files); if (probs.length) { out.innerHTML = probs.map(esc).join('<br>'); return; }
  const latest = canonBowls(await db.loadDataset('bowls'));
  if (!latest) { out.innerHTML = `<span class="err">Upload the bowl odds sheet (.doc) first, so the picks have games to go with.</span>`; return; }
  try {
    const all = [], fileErrors = []; let winners = null, winFile = null;
    for (const file of files) { const r = parseBowlRows(await sheetRows(file), latest, file.name, cleanName); r.entries.forEach(e => e.file = file.name); all.push(...r.entries); fileErrors.push(...r.fileErrors); if (r.winners) { winners = r.winners; winFile = file.name; } }
    const byLower = new Map(Object.keys(latest.picks || {}).map(n => [n.toLowerCase(), n]));
    const rows = all.map(e => { const name = famBowlKey(e.name) || byLower.get(e.name.toLowerCase()) || e.name; e.name = name;
      return { e, d: e.errors.length ? { status: 'rejected', changes: [], late: [] } : diffBowlEntry(latest.picks?.[name], e, latest) }; });
    const nLined = latest.games.length;
    const toSave = rows.filter(r => r.d.status === 'new' || r.d.status === 'changed');
    const newWin = winners ? Object.entries(winners).filter(([k, v]) => latest.official?.winners?.[k] !== v) : [];
    const count = s => rows.filter(r => r.d.status === s).length;
    const label = { new: ['new', 'new'], changed: ['changed', 'changed'], unchanged: ['same', 'already loaded'], rejected: ['bad', 'rejected'] };
    out.innerHTML = `${fileErrors.map(x => `<div class="err">${esc(x)}</div>`).join('')}
      <div class="upl-sum">${pill('new', count('new') + ' new')} ${pill('changed', count('changed') + ' changed')} ${pill('same', count('unchanged') + ' already loaded')} ${pill('bad', count('rejected') + ' rejected')} ${newWin.length ? pill('changed', `${newWin.length} official results`) : ''}</div>
      ${rows.length ? `<div class="tbl-wrap"><table class="upl"><thead><tr><th class="l">Entry</th><th class="l">Status</th><th class="l">Details</th></tr></thead><tbody>
      ${rows.slice(0, 200).map(({ e, d }) => `<tr><td class="l">${esc(e.name)}${famByPool(e.name) ? ' ' + avatar(famByPool(e.name), 'sm') : ''}<br><small class="muted">${esc(e.file)}</small></td><td class="l">${pill(...label[d.status])}</td>
        <td class="l">${[...e.errors.map(x => `<span class="err">✗ ${esc(x)}</span>`), d.merged ? `${Object.keys(d.merged).length} of ${nLined} games picked${d.tiebreaker != null ? `, tiebreaker ${d.tiebreaker}` : ', <span class="warn">no tiebreaker</span>'}` : '',
          ...(d.changes || []).map(x => `↻ ${esc(x)}`), d.late?.length ? `<span class="warn">⚠ #${d.late.join(', #')} had already kicked off when this was uploaded. The commissioner counts a pick made after kickoff as a loss; it's graded normally here, so check the email's time.</span>` : '',
          ...e.warnings.map(x => `<span class="muted">⚠ ${esc(x)}</span>`)].filter(Boolean).join('<br>')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${newWin.length ? `<p>Official results from ${esc(winFile)}: games ${newWin.map(([k]) => '#' + k).join(', ')}. These replace ESPN's scores for grading.</p>` : ''}
      ${toSave.length || newWin.length ? `<button class="btn gold" id="bpGo" style="margin-top:10px">Save${toSave.length ? ` ${toSave.length} entr${toSave.length === 1 ? 'y' : 'ies'}` : ''}${newWin.length ? `${toSave.length ? ' and' : ''} the results` : ''}</button> <button class="btn ghost" id="bpNo" style="margin-top:10px">Cancel</button>` : '<p class="muted">Nothing new to save.</p>'}`;
    if (!toSave.length && !newWin.length) return;
    $('#bpNo').onclick = () => { out.innerHTML = 'Cancelled. Nothing was saved.'; };
    $('#bpGo').onclick = async () => {
      $('#bpGo').disabled = true;
      try {
        const fresh = canonBowls(await db.loadDataset('bowls')) || latest; fresh.picks ??= {};
        for (const { e } of toSave) { const d = diffBowlEntry(fresh.picks[e.name], e, fresh); fresh.picks[e.name] = { picks: d.merged, tiebreaker: d.tiebreaker, updated: new Date().toISOString() }; }
        if (newWin.length) fresh.official = { ...(fresh.official || {}), winners: { ...(fresh.official?.winners || {}), ...winners }, file: String(winFile).slice(0, 80), updated: new Date().toISOString() };
        fresh.picksUpdated = new Date().toISOString();
        await db.saveDataset('bowls', fresh); S.bowls = fresh; bowlOddsCache = null;
        out.innerHTML = `✅ Saved${toSave.length ? ` ${toSave.length}: ${esc(toSave.slice(0, 12).map(r => r.e.name).join(', '))}${toSave.length > 12 ? '…' : ''}` : ''}${newWin.length ? ` and ${newWin.length} official results` : ''}. Everyone sees it on their next refresh.`;
      } catch (err) { out.innerHTML = `<span class="err">Save failed: ${esc(err.message)}</span>`; }
    };
  } catch (err) { out.innerHTML = `<span class="err">Couldn't read that file: ${esc(err.message)}</span>`; }
}

// ------------------------------------------------------------ SMACK TALK
function viewTalk() {
  const opts = S.week.games.filter(g => { const o = allEntriesForGame(g); return o.fav.length || o.dog.length; })
    .map(g => `<option value="${g.fav_no}">${esc(g.fav)} v ${esc(g.dog)}</option>`).join('');
  $('#main').innerHTML = `${title('Smack Talk', 'Family only. Keep it spicy, keep it loving')}
    <div class="panel chat"><div class="feed" id="feed">${feed()}</div>
      <form class="compose" id="compose">
        <label class="gtag-pick" title="Attach a game"><span aria-hidden="true">🏈</span><select id="gtag" aria-label="Attach a game"><option value="">No game tag</option>${opts}</select></label>
        <textarea id="body" rows="1" maxlength="1000" enterkeyhint="send" placeholder="Message… (@ to mention)">${esc(S.draft || '')}</textarea>
        <button class="btn gold send" type="submit" aria-label="Send"><span class="send-txt">Send</span><span class="send-ico" aria-hidden="true">➤</span></button></form></div>`;
  fitChat();
  const f = $('#feed'); f.scrollTop = f.scrollHeight;
  const grow = () => { const b = $('#body'); b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight, 132) + 'px'; };
  grow();
  const hadFocus = S.draftFocus; $('#body').oninput = e => { S.draft = e.target.value; grow(); };
  $('#body').onfocus = () => { S.draftFocus = true; setTimeout(() => { fitChat(); const fd = $('#feed'); if (fd) fd.scrollTop = fd.scrollHeight; }, 250); }; $('#body').onblur = () => S.draftFocus = false;
  if (hadFocus) { const b = $('#body'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  if (S.gtag) $('#gtag').value = S.gtag; $('#gtag').onchange = e => S.gtag = e.target.value;
  $('#compose').onsubmit = async e => { e.preventDefault(); const body = $('#body').value.trim(); if (!body) return;
    try { await db.postMessage(S.user, { body, week: S.week.week, game: $('#gtag').value ? +$('#gtag').value : null }); $('#body').value = ''; S.draft = '';
      if (/@commentator\b/i.test(body)) botWait('queued');
      await refreshSocial(); viewTalk(); }
    catch (err) { alert(err.message); } };
  const menu = mentionMenu($('#body'));
  $('#body').onkeydown = e => { if (menu.handleKey(e)) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#compose').requestSubmit(); } };
  bindReactions($('#main'));
  $$('.gtag').forEach(el => el.onclick = () => openGame(+el.dataset.game));
  $$('[data-del]').forEach(b => b.onclick = async () => { if (confirm('Delete this message?')) { await db.deleteMessage(+b.dataset.del); await refreshSocial(); viewTalk(); } });
}
// Size the chat to the visible screen (minus the header), tracking the on-screen keyboard.
function fitChat() {
  const chat = $('.chat'); if (!chat) return;
  if (!window.matchMedia('(max-width: 640px)').matches) { chat.style.height = ''; return; }
  const vv = window.visualViewport; const h = vv ? vv.height : window.innerHeight;
  const top = $('header.top').getBoundingClientRect().height;
  chat.style.height = Math.max(260, h - top) + 'px';
}
if (!window.__fitChatBound) {
  window.__fitChatBound = true;
  const onVV = () => { if (S.tab !== 'talk') return; fitChat(); window.scrollTo(0, 0); const fd = $('#feed'); if (fd) fd.scrollTop = fd.scrollHeight; };
  window.visualViewport?.addEventListener('resize', onVV);
  window.addEventListener('resize', onVV); window.addEventListener('orientationchange', onVV);
}
// ---------- "The Commentator is typing…" ----------
// queued: you just tagged it (it checks chat every ~10 s); typing: it broadcast that it's writing.
// Cleared by its reply, its "done" signal, or after 2 minutes.
function botWait(phase) {
  S.botWait = phase ? { phase, at: S.botWait?.at && phase === 'typing' ? S.botWait.at : Date.now() } : null;
  clearInterval(S.botWaitTimer);
  if (S.botWait) S.botWaitTimer = setInterval(() => { if (Date.now() - S.botWait.at > 120e3) botWait(null); else drawTyping(); }, 5e3);
  drawTyping();
}
function botReplied() {
  const last = S.msgs.at(-1);
  if (S.botWait && last?.who === BOT.key && new Date(last.at) >= S.botWait.at - 5e3) botWait(null);
}
function typingHtml() {
  const w = S.botWait; if (!w) return '';
  const secs = (Date.now() - w.at) / 1e3;
  const txt = w.phase === 'typing' ? 'The Commentator is typing' : secs > 45 ? 'Still waiting on the Commentator. It may be offline right now' : 'The Commentator is on it';
  return `<div class="msg typing">${avatar(BOT)}<div class="bubble"><div class="body">${txt}<span class="dots"><i></i><i></i><i></i></span></div></div></div>`;
}
function drawTyping() {
  const box = $('#typing'); if (!box) return;
  const fd = $('#feed'); const atBottom = fd && fd.scrollHeight - fd.scrollTop - fd.clientHeight < 60;
  box.innerHTML = typingHtml();
  if (atBottom) fd.scrollTop = fd.scrollHeight;
}

function feed() {
  return feedMsgs() + `<div id="typing">${typingHtml()}</div>`;
}
function feedMsgs() {
  if (!S.msgs.length) return `<div class="empty">No trash talk yet. Somebody has to start it.</div>`;
  const G = new Map(S.week.games.map(g => [g.fav_no, g]));
  return S.msgs.map(m => { const f = fam(m.who); const mine = m.who === S.user.key; const g = m.game && G.get(m.game);
    return `<div class="msg ${mine ? 'me' : ''}">${avatar(f)}<div class="bubble"><div class="by">${esc(f?.short || m.who)} · ${ago(m.at)}${m.week ? ` · W${m.week}` : ''}${mine ? ` · <a href="javascript:void 0" data-del="${m.id}">delete</a>` : ''}</div>
      ${g ? `<div class="gtag" data-game="${g.fav_no}">🏈 ${esc(g.fav)} v ${esc(g.dog)}</div>` : ''}<div class="body">${withMentions(m.body)}</div>${reactBar(`msg:${m.id}`)}</div></div>`; }).join('');
}
// ---------- @mentions ----------
const handle = f => f.bot ? 'Commentator' : f.short;
// @all reaches everyone in the family and the Commentator.
const ALL = { key: 'all', short: 'all', initial: '👪', color: '#1d2b4a', everyone: true };
const mentionables = () => [ALL, BOT, ...FAMILY];
function withMentions(body) {
  const names = new Map(mentionables().map(f => [handle(f).toLowerCase(), f]));
  return esc(body).replace(/(^|\s)@(\w+)/g, (all, pre, name) => { const f = names.get(name.toLowerCase());
    return f ? `${pre}<span class="mention ${f.key === S.user.key || f.everyone ? 'me' : ''}" style="--c:${f.color}">@${esc(handle(f))}</span>` : all; });
}
function mentionMenu(ta) {
  const box = document.createElement('div'); box.className = 'mention-pop hidden'; box.setAttribute('role', 'listbox');
  ta.parentElement.appendChild(box);
  let items = [], idx = 0, start = -1, open = false;
  const close = () => { open = false; box.classList.add('hidden'); };
  const draw = () => { box.innerHTML = items.map((f, i) => `<button type="button" role="option" aria-selected="${i === idx}" class="${i === idx ? 'on' : ''}" data-i="${i}">${avatar(f)}<span>${esc(handle(f))}</span>${f.bot ? '<small>bot</small>' : f.everyone ? '<small>everyone + Commentator</small>' : ''}</button>`).join('');
    box.classList.remove('hidden'); open = true; };
  const query = () => {
    const pos = ta.selectionStart, m = ta.value.slice(0, pos).match(/(^|\s)@(\w*)$/);
    if (!m) return close();
    start = pos - m[2].length - 1; const q = m[2].toLowerCase();
    items = mentionables().filter(f => f.key !== S.user.key && (handle(f).toLowerCase().startsWith(q) || f.key.startsWith(q)));
    if (!items.length) return close();
    idx = Math.min(idx, items.length - 1); draw();
  };
  const pick = i => { const f = items[i]; if (!f) return; const pos = ta.selectionStart; const ins = '@' + handle(f) + ' ';
    ta.value = ta.value.slice(0, start) + ins + ta.value.slice(pos); const c = start + ins.length; ta.setSelectionRange(c, c);
    S.draft = ta.value; close(); ta.focus(); };
  ta.addEventListener('input', () => { idx = 0; query(); });
  ta.addEventListener('click', query);
  ta.addEventListener('blur', () => setTimeout(close, 150));
  box.addEventListener('mousedown', e => { e.preventDefault(); const b = e.target.closest('button'); if (b) pick(+b.dataset.i); });
  return { handleKey(e) {
    if (!open) return false;
    if (e.key === 'ArrowDown') { idx = (idx + 1) % items.length; draw(); }
    else if (e.key === 'ArrowUp') { idx = (idx - 1 + items.length) % items.length; draw(); }
    else if (e.key === 'Enter' || e.key === 'Tab') pick(idx);
    else if (e.key === 'Escape') close();
    else return false;
    e.preventDefault(); return true;
  } };
}
function reactBar(target) {
  const here = S.reacts.filter(r => r.target === target); const by = {};
  for (const r of here) (by[r.emoji] ??= []).push(r.who);
  const chips = Object.entries(by).map(([e, who]) => `<button class="react ${who.includes(S.user.key) ? 'mine' : ''}" data-t="${esc(target)}" data-e="${e}" title="${who.map(k => fam(k)?.short || k).join(', ')}">${e} ${who.length}</button>`).join('');
  return `<div class="reacts">${chips}<button class="react add" data-t="${esc(target)}" data-add="1" title="React">＋🙂</button></div>`;
}
function bindReactions(root, after) {
  $$('.react', root).forEach(b => b.onclick = async ev => {
    ev.stopPropagation();
    if (b.dataset.add) return emojiPop(b, after);
    const mine = S.reacts.some(r => r.target === b.dataset.t && r.emoji === b.dataset.e && r.who === S.user.key);
    await db.toggleReaction(S.user, b.dataset.t, b.dataset.e, mine); await refreshSocial(); after ? after() : render();
  });
}
function emojiPop(btn, after) {
  $$('.emoji-pop').forEach(p => p.remove());
  const r = btn.getBoundingClientRect(); const pop = document.createElement('div'); pop.className = 'emoji-pop';
  pop.style.left = `${Math.min(window.innerWidth - 300, r.left + window.scrollX)}px`; pop.style.top = `${r.bottom + window.scrollY + 4}px`;
  pop.innerHTML = REACTIONS.map(e => `<button>${e}</button>`).join(''); document.body.appendChild(pop);
  pop.onclick = async ev => { const e = ev.target.closest('button')?.textContent; pop.remove(); if (!e) return;
    const mine = S.reacts.some(x => x.target === btn.dataset.t && x.emoji === e && x.who === S.user.key);
    await db.toggleReaction(S.user, btn.dataset.t, e, mine); await refreshSocial(); after ? after() : render(); };
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('click', off); } }), 0);
}

// ============================================================ CARDS
function gameWhatIf(g) {
  const ws = [S.sim?.whatifs?.find(x => x.favNo === g.fav_no), ...(S.sim?.leagueWhatifs || []).filter(x => x.favNo === g.fav_no)].filter(Boolean);
  const ds = ws.map(w => describeWhatIf(w, S.week, simLabel)).filter(Boolean);
  if (!ds.length) return '';
  return `<h4>What it means for the race</h4>${ds.map(d => `<div class="whatif">${esc(d.text)}</div>`).join('')}`;
}
function openGame(favNo) {
  const g = S.week.games.find(x => x.fav_no === favNo); if (!g) return;
  const draw = () => {
    const st = gameState(g, S.live, S.week.research); const on = allEntriesForGame(g); const live = S.live.get(g.espn?.id);
    const res = S.week.research || {}; const rf = res[g.fav_no], rd = res[g.dog_no];
    const stake = [...on.fav, ...on.dog].reduce((s, p) => s + p.conf, 0);
    const cushion = st.margin == null ? null : st.margin - g.spread;
    const pos = cushion == null ? 50 : Math.max(3, Math.min(97, 50 + cushion / 21 * 47));
    const rows = side => (side === 'fav' ? on.fav : on.dog).map(p => { const r = p.e.grade.rows.find(x => x.conf === p.conf);
      return `<div class="pickrow"><span class="cf ${r?.status}">${p.conf}</span><div class="grow">${avatar(p.e.f)} <b>${esc(p.e.f.short)}</b>${p.e.f.shadow ? ' <span class="shadow-tag">shadow</span>' : ''}</div>
        <div class="rt">${r?.status || ''}</div>${reactBar(`pick:${S.week.week}:${p.e.f.key}:${p.conf}`)}</div>`; }).join('') || '<div class="muted" style="font-size:13px">Nobody in the family.</div>';
    const lead = cushion > 0 ? esc(g.fav) : esc(g.dog);
    const safe = st.state === 'in' && cushion != null ? (Math.abs(cushion) < 8 ? `<b>${lead}'s cover is not safe.</b> ${Math.abs(cushion) <= 3.5 ? 'One score flips it.' : 'One possession from trouble.'}` : Math.abs(cushion) < 14 ? `${lead} is comfortable-ish. No lead is truly safe.` : `${lead}'s cover looks safe… (famous last words)`) : '';
    const espnUrl = g.espn ? `https://www.espn.com/${g.espn.sport === 'nfl' ? 'nfl' : 'college-football'}/game/_/gameId/${g.espn.id}` : null;
    return `${modalHead(`Week ${S.week.week} · ${leagueName(g)} · ${st.state === 'pre' ? etTime(g.espn?.kickoff) : st.detail}`, `${esc(g.fav)} −${fmtHalf(g.spread)} <span class="muted">v</span> ${esc(g.dog)}`)}
      <div class="mb">
        ${st.state === 'pre' ? '' : st.state === 'void' ? `<p><b class="void-tag">${esc(st.detail.toUpperCase())}.</b> This game was called off. The league lets anyone with a pick on it <b>swap in another game</b>: send the commissioner the replacement. Until a swap is loaded, the pick shows here with no points.</p>` : `<div class="kv"><div><b>${st.favScore}–${st.dogScore}</b><span>${esc(g.fav)}–${esc(g.dog)}</span></div>
          <div><b>${cushion > 0 ? esc(g.fav) : esc(g.dog)}</b><span>covering by ${fmtHalf(Math.abs(cushion))}</span></div>
          <div><b>${pct(st.pFav)}</b><span>${esc(g.fav)} cover chance${st.state === 'in' ? ' (live)' : ''}</span></div></div>
          <div class="gauge"><div class="zero"></div><div class="needle" style="left:${pos}%"></div></div>
          <div class="gauge-l"><span>◀ ${esc(g.dog)} covering</span><span>on the number</span><span>${esc(g.fav)} covering ▶</span></div>
          ${safe ? `<p style="margin:8px 0 0">${safe}</p>` : ''}${live?.situation?.last ? `<p class="note">Last play: ${esc(live.situation.last)}</p>` : ''}`}
        ${g.espn?.id && !db.LOCAL ? `<p class="nf-follow"><button class="btn ghost small" data-follow>${S.follows?.has(g.espn.id) ? '🔔 Following this game' : '🔕 Follow this game'}</button> <span class="muted">${S.follows?.has(g.espn.id) ? 'tap to stop' : 'get its updates on your phone'}</span></p>` : ''}
        <h4>The numbers</h4>
        <div class="kv"><div><b>${esc(g.fav)} −${fmtHalf(g.spread)}</b><span>Pool line (fixed)</span></div>
          <div><b>${esc(live?.odds || '–')}</b><span>ESPN / DraftKings now</span></div>
          ${(() => { const mk = marketNow(g); return mk ? `<div><b>${esc(g.fav)} ${mk.line}</b><span>Market line now (${esc(mk.move)})</span></div><div><b>${pct(rf.p)} / ${pct(rd.p)}</b><span>Cover chance at the latest line, favorite / underdog</span></div>` : st.state === 'pre' ? `<div><b>No line yet</b><span>No DraftKings line on ESPN, so cover chances show 50/50</span></div>` : ''; })()}
          <div><b>${stake}</b><span>Family points riding</span></div>
          <div><b>${g.home === 'fav' ? esc(g.fav) : g.home === 'dog' ? esc(g.dog) : '–'}</b><span>Home team${g.espn?.neutral ? ' (neutral site)' : ''}</span></div></div>
        ${gameWhatIf(g)}
        ${bowlCrossRefOnWeekly(g)}
        <h4>News &amp; injuries</h4><div id="gnews">${newsHtml(g)}</div>
        <h4>${esc(g.fav)} −${fmtHalf(g.spread)} backers</h4>${rows('fav')}
        <h4>${esc(g.dog)} +${fmtHalf(g.spread)} backers</h4>${rows('dog')}
        <h4>Game reactions</h4>${reactBar(`game:${S.week.week}:${g.fav_no}`)}
        ${espnUrl ? `<p class="note"><a href="${espnUrl}" target="_blank" rel="noopener">Open ESPN gamecast ↗</a> · ${esc(g.espn.venue || '')}</p>` : ''}
      </div>`;
  };
  const mount = m => { bindReactions(m, () => { m.innerHTML = draw(); mount(m); }); bindBowls(m);
    const fb = $('[data-follow]', m); if (fb) fb.onclick = async () => { const on = !S.follows?.has(g.espn.id); fb.disabled = true;
      try { await db.setFollow(g.espn.id, S.week.week, on); S.follows ??= new Set(); on ? S.follows.add(g.espn.id) : S.follows.delete(g.espn.id); } catch { /* keep the old state */ }
      m.innerHTML = draw(); mount(m); }; };
  openModal(draw(), { onMount: mount });
  loadNews(g);
  modalRefresher = () => { const m = $('.modal'); if (m) { m.innerHTML = draw(); mount(m); } };
}

// ---------- game news (ESPN headlines, NFL injuries, line movement) ----------
S.news = new Map();   // espn id -> news, fetched when a game card opens (js/news.js caches 15 min)
function loadNews(g) {
  if (!g.espn?.id) return;
  fetchGameNews(g, S.live).then(n => { S.news.set(g.espn.id, n); const box = $('#gnews'); if (box && $('.modal')) box.innerHTML = newsHtml(g); })
    .catch(() => { const box = $('#gnews'); if (box) box.innerHTML = '<p class="muted" style="font-size:13px">News is unavailable right now.</p>'; });
}
function newsHtml(g) {
  const n = S.news.get(g.espn?.id); if (!n) return '<p class="muted" style="font-size:13px">Loading news…</p>';
  const mv = lineMoveText(g, lineMove(g, S.live));
  const ago = iso => { const h = (Date.now() - Date.parse(iso)) / 36e5; return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`; };
  const inj = side => n.injuries.filter(i => i.side === side).slice(0, 5).map(i => `<li><b>${esc(i.name)}</b> <span class="muted">${esc(i.pos)}</span> · ${esc(i.status)}${i.detail ? ` <span class="muted">(${esc(i.detail)})</span>` : ''}</li>`).join('');
  const injF = inj('fav'), injD = inj('dog');
  const heads = n.articles.slice(0, 6).map(a => `<li>${a.video ? '🎥 ' : ''}${String(a.url || '').startsWith('https://') ? `<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.headline)}</a>` : esc(a.headline)} <span class="muted">· ${esc(a.side === 'fav' ? g.fav : g.dog)} · ${ago(a.published)}</span></li>`).join('');
  return `${mv ? `<p class="news-line">📉 ${esc(mv)}</p>` : ''}
    ${injF || injD ? `<div class="grid two news-inj">${injF ? `<div><div class="news-h">${esc(g.fav)} injuries</div><ul class="sr-list">${injF}</ul></div>` : ''}${injD ? `<div><div class="news-h">${esc(g.dog)} injuries</div><ul class="sr-list">${injD}</ul></div>` : ''}</div>` : ''}
    ${heads ? `<ul class="sr-list news-list">${heads}</ul>` : '<p class="muted" style="font-size:13px">No recent headlines for these teams.</p>'}
    ${g.league === 'NFL' ? '' : `<p class="news-line">🩹 <a href="${injurySearchUrl(g)}" target="_blank" rel="noopener noreferrer">Injury news for this game ↗</a> <span class="muted">(the schools' own availability reports, where published)</span></p>`}
    <p class="note">From ESPN${g.league === 'NFL' ? '' : '. ESPN has no college injury lists, so the link above searches the news instead'}; the Commentator sees the ESPN items too.</p>`;
}
// College injuries aren't in ESPN's data, and injury-list sites run days behind, so link a news search
// that surfaces the schools' own weekly availability reports.
function injurySearchUrl(g) {
  const name = s => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\bSt\.$/, 'State').replace(/^N\. /, 'North ').replace(/^S\. /, 'South ').replace(/^W\. /, 'Western ').replace(/^E\. /, 'Eastern ').replace(/^C\. /, 'Central ');
  const q = `"${name(g.fav)}" "${name(g.dog)}" football injury OR "availability report"`;
  return `https://news.google.com/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
}

function openMember(key) {
  const f = fam(key); const e = entries().find(x => x.f.key === key); const T = leagueTable();
  const row = T.rows.find(r => r.f === f); const sh = f.shadow ? shadowRow() : null;
  const weeks = f.shadow ? sh.weeks : row?.weeks || [];
  const leagueAvg = Array.from({ length: T.weeks }, (_, w) => Math.round(mean(T.rows.map(r => r.weeks[w]).filter(v => v != null))));
  const played = weeks.filter(v => v != null);
  const draw = () => {
    const grade = e.picks ? gradeEntry(e.picks, S.week, S.live) : null;
    const picks = grade ? grade.rows.map(r => r.g ? `<div class="pickrow clickable" data-game="${r.g.fav_no}"><span class="cf ${r.status}">${r.conf}</span>
      <div class="grow"><b>${esc(sideName(r.g, r.side))} ${sideSpread(r.g, r.side)}</b> <span class="muted">v ${esc(sideName(r.g, r.side === 'fav' ? 'dog' : 'fav'))}</span>
      <small>${r.g.league} · ${r.st.state === 'void' ? `<b class="void-tag">${esc(r.st.detail)}</b>` : r.st.state === 'pre' ? etTime(r.g.espn.kickoff) : `${r.st.favScore}–${r.st.dogScore} ${esc(r.st.detail)}`}${r.cushion != null && r.st.state !== 'pre' ? ` · ${r.cushion > 0 ? 'covering' : 'short'} by ${fmtHalf(Math.abs(r.cushion))}` : ''}</small></div>
      <div class="rt">${r.st.state === 'void' ? '–' : r.st.state === 'post' ? (r.status === 'won' ? `+${r.conf}` : '0') : pct(r.pSide)}<br><span class="muted">${r.st.state === 'void' ? 'swap it' : r.st.state === 'post' ? r.status : 'to cover'}</span></div>
      ${reactBar(`pick:${S.week.week}:${key}:${r.conf}`)}</div>` : `<div class="pickrow"><span class="cf">${r.conf}</span><div class="grow">Pool #${r.no} isn't on this week's sheet</div></div>`).join('')
      + (grade.partial ? `<p class="muted" style="margin:8px 0 0">Still to come: ${grade.missingConf.join(', ')}. Only part of this card is in so far; the rest counts as a coin flip in Expected and in the win odds until it arrives.</p>` : '') : `<div class="muted">No picks loaded for week ${S.week.week} yet.</div>`;
    return `${modalHead(f.shadow ? 'Shadow card · unofficial' : `League ${row?.rankLabel ?? '–'} of ${T.n}`, `${esc(f.short)}${f.pool ? ` <span class="muted" style="font-size:14px">${esc(f.pool)}</span>` : ''}`, avatar(f, 'lg'))}
      <div class="mb">
        ${f.shadow ? `<p class="note" style="margin-top:0">${esc(f.note)}</p>` : ''}
        <div class="kv">${grade ? `<div><b>${grade.banked}</b><span>Week ${S.week.week} banked</span></div><div><b>${grade.maxPossible}</b><span>Max possible</span></div><div><b>${fmt1(grade.expected)}</b><span>Expected</span></div>` : ''}
          <div><b>${f.shadow ? sh.total : row?.total ?? '–'}</b><span>${f.shadow ? `Since week ${sh.since}` : 'Season total'}</span></div>
          <div><b>${played.length ? fmt1(mean(played)) : '–'}</b><span>Avg per week (league ${fmt1(mean(leagueAvg))})</span></div>
          <div><b>${played.length ? Math.max(...played) : '–'}</b><span>Best week</span></div>
          ${row ? `<div><b>${pctile(row.rank, T.n)}</b><span>League percentile</span></div>` : ''}</div>
        ${T.weeks ? `<h4>Weekly scores vs league average</h4><div class="chart" style="padding:0">${lineChart({ labels: Array.from({ length: T.weeks }, (_, i) => `W${i + 1}`), yMin: 0, yMax: 55, height: 150,
          series: [{ label: 'League avg', color: 'var(--ink-3)', values: leagueAvg, dash: '4 4' }, { label: f.short, color: f.color, values: weeks, width: 3 }] })}</div>
          ${row?.wrank ? `<div class="note">Weekly league ranks: ${row.wrank.map((r, i) => `W${i + 1} #${r}`).join(' · ')}</div>` : ''}` : ''}
        ${f.pool ? `<p style="margin:12px 0 0"><a href="#" class="plink" data-profile="${esc(f.pool)}">📈 Scouting report: how ${esc(f.short)} picks, history and the neighborhood →</a></p>` : ''}
        <h4>Week ${S.week.week} card</h4>${picks}
      </div>`;
  };
  const mount = m => { $$('[data-game]', m).forEach(el => el.onclick = ev => { if (ev.target.closest('.react')) return; openGame(+el.dataset.game); }); bindProfileLinks(m); bindReactions(m, () => { m.innerHTML = draw(); mount(m); }); };
  openModal(draw(), { onMount: mount });
  modalRefresher = () => { const m = $('.modal'); if (m) { m.innerHTML = draw(); mount(m); } };
}

function openLeagueMember(name) {
  const f = famByPool(name); if (f) return openMember(f.key);
  const T = leagueTable(); const r = T.rows.find(x => x.name === name); if (!r) return;
  const fams = T.rows.filter(x => x.f);
  openModal(`${modalHead(`League ${r.rankLabel} of ${T.n}`, esc(name))}<div class="mb">
    <div class="kv"><div><b>${r.total}</b><span>Season total</span></div><div><b>${fmt1(mean(r.weeks.filter(v => v != null)))}</b><span>Avg per week</span></div><div><b>${pctile(r.rank, T.n)}</b><span>Percentile</span></div></div>
    <h4>Weekly</h4><div class="chart" style="padding:0">${lineChart({ labels: r.weeks.map((_, i) => `W${i + 1}`), yMin: 0, yMax: 55, height: 140, series: [{ label: name, color: 'var(--slate)', values: r.weeks, width: 3 }] })}</div>
    <h4>Versus the family</h4>${fams.map(x => `<div class="stat-row"><span>${avatar(x.f)} ${esc(x.f.short)}</span><span class="num">${x.total > r.total ? `${esc(x.f.short)} leads by ${x.total - r.total}` : x.total < r.total ? `trails by ${r.total - x.total}` : 'tied'}</span></div>`).join('')}
  </div>`);
  modalRefresher = null;
}

// The rivalry card: this week's odds and the games that decide it, the all-time record, how they
// pick differently, and the running gap this season.
function openH2H(aKey, bKey) {
  // Past seasons load in the background; redraw this card when they arrive (if it's still open).
  if (!S.ctx) ensureHistory().then(() => { if ($(`.modal [data-rivalry="${aKey}-${bKey}"]`)) openH2H(aKey, bKey); }).catch(() => {});
  const T = leagueTable(); const sh = shadowRow();
  const fa = fam(aKey), fb = fam(bKey); if (!fa || !fb) return;
  const rowOf = f => f.shadow ? { name: 'Shadow card', f, weeks: sh.weeks, total: sh.total } : T.rows.find(r => r.f === f);
  const a = rowOf(fa), b = rowOf(fb); if (!a || !b) return;
  const nA = esc(fa.shadow ? 'Shadow card' : fa.short), nB = esc(fb.shadow ? 'Shadow card' : fb.short);
  const ea = entries().find(e => e.f === fa), eb = entries().find(e => e.f === fb);
  const ga = ea?.picks ? gradeEntry(ea.picks, S.week, S.live) : null, gb = eb?.picks ? gradeEntry(eb.picks, S.week, S.live) : null;
  const pWin = S.sim?.h2h?.[fa.key]?.[fb.key];

  // What decides this week: games where their picks differ, with the net swing either way.
  const confOn = (e, no) => { for (const [c, n] of Object.entries(e?.picks?.conf || {})) if (n === no) return +c; return 0; };
  const deciders = ga && gb ? S.week.games.map(g => {
    const aF = confOn(ea, g.fav_no), aD = confOn(ea, g.dog_no), bF = confOn(eb, g.fav_no), bD = confOn(eb, g.dog_no);
    const ifFav = aF - bF, ifDog = aD - bD; if (ifFav === ifDog) return null;   // same result either way
    const st = gameState(g, S.live, S.week.research); if (st.state === 'void') return null;   // called off: decides nothing
    return { g, ifFav, ifDog, stake: Math.abs(ifFav - ifDog), st };
  }).filter(Boolean).sort((x, y) => (x.st.state === 'post') - (y.st.state === 'post') || y.stake - x.stake) : [];
  const swingTxt = n => (n > 0 ? `<b>${nA} +${n}</b>` : n < 0 ? `<b>${nB} +${-n}</b>` : '<span class="muted">even</span>');
  // Finished games collapse to one line: who banked what from the games that split them.
  const done = deciders.filter(d => d.st.state === 'post').map(d => (d.st.margin - d.g.spread > 0 ? d.ifFav : d.ifDog));
  const gotA = done.filter(n => n > 0).reduce((t, n) => t + n, 0), gotB = -done.filter(n => n < 0).reduce((t, n) => t + n, 0);
  const doneLine = done.length ? `<p class="note">Already decided (${done.length} game${done.length > 1 ? 's' : ''}): ${nA} +${gotA}, ${nB} +${gotB}${gotA !== gotB ? `, so ${gotA > gotB ? nA : nB} is up ${Math.abs(gotA - gotB)} from the games that split them` : ''}.</p>` : '';
  const decRows = deciders.filter(d => d.st.state !== 'post').map(d => { const g = d.g; const done = d.st.state === 'post'; const favWon = done ? d.st.margin - g.spread > 0 : null;
    return `<div class="pickrow clickable" data-game="${g.fav_no}"><div class="grow"><div>${esc(g.fav)} −${fmtHalf(g.spread)} covers → ${swingTxt(d.ifFav)}${done && favWon ? ' ✓' : ''}</div>
      <div>${esc(g.dog)} +${fmtHalf(g.spread)} covers → ${swingTxt(d.ifDog)}${done && !favWon ? ' ✓' : ''}</div></div>
      <div class="rt">${done ? 'Final' : d.st.state === 'in' ? esc(d.st.detail) : etTime(g.espn?.kickoff)}<br><span class="muted">${d.stake} pt swing</span></div></div>`; }).join('');

  // All-time record, per season, and the biggest single-week win each way.
  const at = fa.shadow || fb.shadow ? null : h2hAllTime(fa, fb, T);
  let bigA = null, bigB = null;
  if (at) for (const y of [...Object.keys(S.ctx?.seasons || {}), 'now']) {
    const wa = h2hWeeks(fa, y, T), wb = h2hWeeks(fb, y, T); if (!wa || !wb) continue;
    wa.forEach((v, i) => { const u = wb[i]; if (v == null || u == null) return; const d = v - u; const lab = y === 'now' ? `week ${i + 1} this season` : `${y} week ${i + 1}`;
      if (d > 0 && (!bigA || d > bigA.d)) bigA = { d, v, u, lab }; if (d < 0 && (!bigB || -d > bigB.d)) bigB = { d: -d, v: u, u: v, lab }; });
  }
  const leader = at && (at.tot.w > at.tot.l ? `${nA} leads` : at.tot.w < at.tot.l ? `${nB} leads` : 'Dead even');

  // How they pick: two-season usual for each (style carries over; results don't).
  const ma = usual(fa), mb = usual(fb);
  const styleRows = ma && mb ? STYLE.map(st => `<div class="stat-row"><span>${st.label}</span><span class="num">${pct(ma[st.k].share)} <span class="muted">vs</span> ${pct(mb[st.k].share)}</span></div>`).join('')
    + `<div class="stat-row"><span>Their 10s covered</span><span class="num">${pct(ma.tens.cover)} <span class="muted">vs</span> ${pct(mb.tens.cover)}</span></div>` : '';

  // Running gap this season.
  let run = 0; const gap = a.weeks.map((v, i) => { const u = b.weeks[i]; if (v == null || u == null) return null; run += v - u; return run; });
  const weekRows = a.weeks.map((v, i) => { const u = b.weeks[i]; if (v == null && u == null) return ''; const w = v != null && u != null ? (v > u ? nA : v < u ? nB : 'Tie') : '–';
    return `<div class="stat-row"><span>Week ${i + 1}</span><span class="num">${v ?? '–'} – ${u ?? '–'} <span class="muted">· ${w}</span></span></div>`; }).join('');

  openModal(`${modalHead('Rivalry', `${avatar(fa)} ${nA} <span class="muted">vs</span> ${avatar(fb)} ${nB}`)}<div class="mb" data-rivalry="${aKey}-${bKey}">
    <div class="kv"><div><b>${a.total} – ${b.total}</b><span>${fa.shadow || fb.shadow ? 'Totals (shadow era only for shadow)' : 'Season totals'}</span></div>
      ${recTxt(h2hRecord(a.weeks, b.weeks)) !== '–' ? `<div><b>${recTxt(h2hRecord(a.weeks, b.weeks))}</b><span>This season, weekly (${nA} first)</span></div>` : ''}
      ${at?.per.length > 1 ? `<div><b>${recTxt(at.tot)}</b><span>All-time · ${leader}</span></div>` : ''}
      ${pWin != null ? `<div><b>${pct(pWin)}</b><span>${nA} outscores ${nB} this week</span></div>` : ''}
      ${ga && gb ? `<div><b>${ga.banked} – ${gb.banked}</b><span>Week ${S.week.week} so far</span></div>` : ''}</div>
    ${ga && gb ? `<h4>What decides it this week</h4>${decRows || (deciders.length ? '<p class="muted" style="font-size:13px">Every game that splits them is over.</p>' : '<p class="muted" style="font-size:13px">Identical cards this week: whatever happens, they score the same.</p>')}${doneLine}
      <p class="note">Only games where their picks differ can change who wins the week. The swing is how many points it moves between them.</p>`
      : `<p class="note">This week's comparison appears once both pick sheets are loaded.</p>`}
    ${at?.per.length ? `<h4>All-time</h4>${at.per.map(x => `<div class="stat-row"><span>${x.y === 'now' ? 'This season' : x.y}${partialOf(S.ctx, x.y) ? ` <span class="muted">(through week ${partialOf(S.ctx, x.y).throughWeek})</span>` : ''}</span><span class="num">${recTxt(x.r)}</span></div>`).join('')}
      ${bigA || bigB ? `<p class="note">Biggest wins: ${bigA ? `${nA} ${bigA.v}–${bigA.u} (${bigA.lab})` : ''}${bigA && bigB ? ' · ' : ''}${bigB ? `${nB} ${bigB.v}–${bigB.u} (${bigB.lab})` : ''}.</p>` : ''}` : ''}
    ${styleRows ? `<h4>How they pick <span class="muted" style="text-transform:none;letter-spacing:0">(${nA} vs ${nB}, past seasons)</span></h4>${styleRows}
      <p class="note">Pick style carries over from year to year in this pool; past results don't, so these are habits, not a forecast.</p>` : ''}
    ${gap.filter(v => v != null).length >= 2 ? `<h4>The gap this season</h4><div class="chart" style="padding:0">${lineChart({ labels: gap.map((_, i) => `W${i + 1}`), height: 140,
      series: [{ label: 'Even', color: 'var(--ink-3)', values: gap.map(() => 0), dash: '4 4' }, { label: `${fa.short} minus ${fb.short}`, color: fa.color, values: gap, width: 3 }] })}</div>
      <p class="note">Above the line: ${nA} ahead on season points. Below: ${nB}.</p>` : ''}
    <h4>Week by week</h4>${weekRows}
  </div>`, { onMount: m => { $$('[data-game]', m).forEach(el => el.onclick = () => openGame(+el.dataset.game)); } });
  modalRefresher = null;
}

function openWeekSpread(T) {
  const fams = T.rows.filter(r => r.f);
  const rowsHtml = Array.from({ length: T.weeks }, (_, w) => { const col = T.rows.map(r => r.weeks[w]).filter(v => v != null);
    return `<div class="stat-row"><span>Week ${w + 1}</span><span class="num">avg ${fmt1(mean(col))} · median ${median(col)} · top 25% ≥ ${Math.round(quantile(col, .75))} · high ${Math.max(...col)}</span></div>`; }).join('');
  openModal(`${modalHead('League pulse', 'How hard was each week?')}<div class="mb">${rowsHtml}
    <h4>Family weekly ranks</h4>${fams.map(r => `<div class="stat-row"><span>${avatar(r.f)} ${esc(r.f.short)}</span><span class="num">${r.wrank.map((x, i) => `W${i + 1} #${x}`).join(' · ')}</span></div>`).join('')}
    <p class="note">A 6–4 week can still score in the 20s if the misses carry the big confidence numbers.</p></div>`);
  modalRefresher = null;
}

function openMotto() {
  openModal(`${modalHead('Family motto', 'Nullum praesidium securum est')}<div class="mb motto-card">
    <img src="assets/crest-640.webp" alt="Smelley family crest">
    <div class="la">${MOTTO}</div><p><b>"${MOTTO_EN}."</b></p>
    <p style="text-align:left">It's the oldest truth in baseball and football, and it's this family's creed. A 10 run lead at the top of the 9th? Not safe. A 17-point lead in the fourth quarter? Not safe. Covering by 10 with two minutes left? Not safe. Lead Watch on the Game Day tab tracks exactly that: every family pick that's ahead but still within reach.</p>
    <p class="note" style="text-align:left">The crest: the peach and crossed bats for Georgia, the bison (because Lets go Buffalo!), the state itself, and the golden locomotive because Tarun likes trains (also Lula?). Tap around the dashboard; almost everything opens a card with more info.</p></div>`);
  modalRefresher = null;
}

// ------------------------------------------------------------ HELP
function viewHelp() {
  const groups = HELP.filter(g => !g.admin || S.user.admin);
  $('#main').innerHTML = `${title('Help', 'How everything works, and what to do when something doesn’t')}
    <input class="search help-search" id="hq" placeholder="Search help, e.g. password, hook, reactions…" value="${esc(S.helpQ || '')}">
    <div class="help-toc" id="htoc">${groups.map(g => `<a href="#" data-g="${esc(g.group)}">${esc(g.group)}</a>`).join('')}</div>
    <div id="hbody"></div>
    <p class="note">Still stuck? Post in Smack Talk or text Tarun.</p>
    <p class="note app-info">App info: ${esc(appInfo())}</p>`;
  const draw = () => {
    const q = (S.helpQ || '').trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const match = t => !words.length || words.every(w => (t.title + ' ' + t.keys + ' ' + t.body.replace(/<[^>]+>/g, ' ')).toLowerCase().includes(w));
    const html = groups.map(g => { const ts = g.topics.filter(match); if (!ts.length) return '';
      return `<section class="help-group" data-group="${esc(g.group)}"><h3 class="help-gh">${esc(g.group)}</h3>${ts.map(t =>
        `<details class="panel help-item" id="help-${t.id}" data-hid="${t.id}" ${words.length || S.helpOpen?.has(t.id) ? 'open' : ''}><summary>${esc(t.title)}</summary><div class="help-body">${t.body}</div></details>`).join('')}</section>`; }).join('');
    $('#hbody').innerHTML = html || '<div class="panel empty">No help topics match that. Try another word, or ask in Smack Talk.</div>';
    S.helpOpen ??= new Set();
    $$('#hbody details').forEach(d => d.addEventListener('toggle', () => { d.open ? S.helpOpen.add(d.dataset.hid) : S.helpOpen.delete(d.dataset.hid); }));
  };
  draw();
  $('#hq').oninput = e => { S.helpQ = e.target.value; draw(); };
  $$('#htoc a').forEach(a => a.onclick = e => { e.preventDefault(); S.helpQ = ''; $('#hq').value = ''; draw();
    document.querySelector(`[data-group="${CSS.escape(a.dataset.g)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}

// ------------------------------------------------------------ HISTORY + SCOUTING REPORTS
// Past seasons load on demand (~450 KB each), then every name can open a scouting report.
async function ensureHistory() {
  if (S.ctx) return S.ctx;
  if (!S.histLoading) S.histLoading = (async () => {
    const got = await Promise.all(HISTORY_SEASONS.map(y => db.loadDataset(`history${y}`).catch(() => null)));
    S.hist = Object.fromEntries(HISTORY_SEASONS.map((y, i) => [y, got[i]]).filter(([, a]) => a));
    S.ctx = buildContext({ archives: S.hist, league: S.league });
    return S.ctx;
  })();
  return S.histLoading;
}
const pctS = x => (x == null ? '–' : `${Math.round(x * 100)}%`);
const famOf = name => FAMILY.find(f => f.pool && (f.pool === name || samePerson(f.pool, name)));
const nameLink = (name, extra = '') => `<a href="#" class="plink" data-profile="${esc(name)}">${esc(name)}</a>${extra}`;
function bindProfileLinks(root = document) {
  $$('[data-profile]', root).forEach(el => el.onclick = e => { e.preventDefault(); e.stopPropagation(); openProfile(el.dataset.profile); });
}

async function openProfile(name) {
  openModal(`${modalHead('Scouting report', esc(name))}<div class="mb"><div class="empty">Crunching the numbers…</div></div>`);
  modalRefresher = null;
  const ctx = await ensureHistory();
  const rep = scoutingReport(ctx, name);
  const T = leagueTable(); const now = T.rows.find(r => r.name === name || samePerson(r.name, name));
  const f = famOf(name);
  // Headline numbers from the latest season; tendencies from every season pooled.
  const last = rep.seasons[0]; const m = rep.career?.metrics; const P = ctx.career.pooled, Z = ctx.career.spread; const cl = rep.career?.label || '';
  const pY = S.profYr?.name === name ? S.profYr.yr : null; const chartYr = pY && rep.seasons.some(s => s.season === pY && s.entry) ? pY : last?.season;
  const cs = rep.seasons.find(s => s.season === chartYr);
  const bar = (label, mine, typical, cover) => `<div class="sr-row"><div class="sr-l">${label}</div>
      <div class="sr-bar"><i style="width:${Math.min(100, mine * 100)}%"></i><b style="left:${Math.min(100, typical * 100)}%" title="League typical ${pctS(typical)}"></b></div>
      <div class="sr-v">${pctS(mine)}<small>${cover != null ? ` · covered ${pctS(cover)}` : ''}</small></div></div>`;
  const tier = (label, s, base) => `<div class="stat-row"><span>${label}</span><span class="num">${s?.cover != null ? `${pctS(s.cover)} <span class="muted">of ${s.n} · league ${pctS(base)}</span>` : '–'}</span></div>`;
  const nb = rep.neighborhood;
  const nbRow = x => `<tr class="${x.name === nb.me.name ? 'me-row' : ''}"><td class="num">${x.tied ? 'T-' : ''}${x.rank}</td><td class="l">${x.name === nb.me.name ? `<b>${esc(x.name)}</b>` : nameLink(x.name)}</td>
      <td class="num">${x.total}</td><td class="num muted">${x.name === nb.me.name ? '' : x.gap > 0 ? '+' + x.gap : x.gap === 0 ? 'tied' : x.gap}</td>
      ${(x.past || []).map((p, i, a) => `<td class="num ${i < a.length - 1 ? 'opt' : ''}">${p?.rank ?? '–'}</td>`).join('')}<td class="num">${pctS(x.metrics?.cover)}</td><td class="num">${pctS(x.metrics?.dog.share)}</td><td class="num opt">${x.metrics ? (x.metrics.orderEdgePerWeek >= 0 ? '+' : '') + x.metrics.orderEdgePerWeek.toFixed(1) : '–'}</td></tr>`;
  const weekly = cs?.entry?.weeks || [];
  const lgAvgW = cs ? ctx.seasons[cs.season].archive.entries[0].weeks.map((_, w) => { const v = ctx.seasons[cs.season].archive.entries.map(e => e.weeks[w]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }) : [];
  const withEntry = rep.seasons.filter(s => s.entry);
  const seasonRows = withEntry.length > 1 ? `<h4>Season by season</h4><div class="tbl-wrap"><table><thead><tr><th class="l">Season</th><th>Finish</th><th>Wk avg</th><th>Best</th><th>Top-4s</th><th>Bowls</th><th>Cover</th><th>10s</th></tr></thead><tbody>${withEntry.map(s =>
    `<tr><td class="l">${s.season}${finishMark(ctx, s.season)}</td><td class="num">#${s.entry.seasonRank ?? s.entry.guruRank} <span class="muted">of ${s.entries}</span></td><td class="num">${s.weekly.mean?.toFixed(1) ?? '–'}</td><td class="num">${s.weekly.best ?? '–'}</td><td class="num">${s.top4.length}</td><td class="num">${s.bowls ? '#' + s.bowls.rank : '–'}</td><td class="num">${pctS(s.metrics?.cover)}</td><td class="num">${pctS(s.metrics?.tens.cover)}</td></tr>`).join('')}</tbody></table>${withEntry.some(s => partialOf(ctx, s.season)) ? `<p class="note">* Incomplete season: rank through week ${partialOf(ctx, withEntry.find(s => partialOf(ctx, s.season)).season).throughWeek}, not a final finish.</p>` : ''}</div>` : '';
  const thisWeek = S.week.picks?.[name] || (f && S.week.picks?.[f.pool]);
  const lessonsLg = lessonVerdicts(ctx).filter(l => l.verdict === 'held').slice(0, 3);   // only patterns that held every season
  const html = `${modalHead(f ? `Scouting report · family` : 'Scouting report', `${f ? avatar(f) + ' ' : ''}${esc(name)}`)}<div class="mb">
    <div class="kv">
      <div><b>${now ? `${now.rankLabel}` : '–'}</b><span>This season (${now ? now.total + ' pts' : 'not ranked'})</span></div>
      ${last?.entry ? `<div><b>#${last.entry.seasonRank ?? last.entry.guruRank}</b><span>${last.season} finish (of ${last.entries})</span></div>
      <div><b>${last.weekly.mean.toFixed(1)}</b><span>${last.season} weekly avg (league ${last.weekly.leagueAvg.toFixed(1)})</span></div>` : ''}
      ${m ? `<div><b>${pctS(m.cover)}</b><span>Picks covered, ${cl} (${m.n.toLocaleString()})</span></div>
      <div><b>${m.orderEdgePerWeek >= 0 ? '+' : ''}${m.orderEdgePerWeek.toFixed(1)}</b><span>Points a week from confidence ordering</span></div>` : ''}
      ${last?.bowls ? `<div><b>#${last.bowls.rank}</b><span>${last.season} bowl pool (${last.bowls.points} pts)</span></div>` : ''}
    </div>
    ${seasonRows}
    ${rep.quirks.length ? `<h4>What stands out <span class="muted" style="text-transform:none;letter-spacing:0">(${cl})</span></h4><ul class="sr-list">${rep.quirks.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
    ${m ? `<h4>How they pick, ${cl} <span class="muted" style="text-transform:none;letter-spacing:0">(bar = share of picks · tick = league typical)</span></h4>
      ${bar('Underdogs', m.dog.share, Z.dog.mu, m.dog.cover)}${bar('Home teams', m.home.share, Z.home.mu, m.home.cover)}${bar('NFL games', m.nfl.share, Z.nfl.mu, m.nfl.cover)}
      ${bar('Big favorites (10+)', m.bigFav.share, Z.bigFav.mu, m.bigFav.cover)}${bar('Big underdogs (10+)', m.bigDog.share, Z.bigDog.mu, m.bigDog.cover)}${bar('Contrarian picks', m.contrarian.share, Z.contrarian.mu, m.contrarian.cover)}
      <h4>By confidence</h4>${tier('High (8–10)', m.top, P.top.cover)}${tier('Middle (4–7)', m.mid, P.mid.cover)}${tier('Low (1–3)', m.low, P.low.cover)}${tier('Their 10s', m.tens, P.tens.cover)}` : ''}
    ${weekly.some(v => v != null) ? `<h4>${chartYr} week by week</h4>${withEntry.length > 1 ? `<div class="filters">${withEntry.map(s => `<button class="chip ${s.season === chartYr ? 'on' : ''}" data-pyr="${s.season}">${s.season}</button>`).join('')}</div>` : ''}<div class="chart" style="padding:0">${lineChart({ labels: weekly.map((_, i) => `W${i + 1}`), yMin: 0, yMax: 55, height: 150,
      series: [{ label: 'League avg', color: 'var(--ink-3)', values: lgAvgW, dash: '4 4' }, { label: name, color: f?.color || 'var(--gold)', values: weekly, width: 3 }] })}</div>
      ${cs.top4.length ? `<div class="note">Weekly top-4 finishes: ${cs.top4.map(t => `Week ${t.week} (#${t.place})`).join(', ')}</div>` : ''}` : ''}
    ${nb ? `<h4>The neighborhood (this season's standings)</h4><div class="tbl-wrap"><table class="nb"><thead><tr><th>#</th><th class="l">Name</th><th>Pts</th><th>Gap</th>${(nb.seasons || []).map((y, i, a) => `<th class="${i < a.length - 1 ? 'opt' : ''}">'${String(y).slice(2)}</th>`).join('')}<th>Cover</th><th>Underdogs</th><th class="opt">Order</th></tr></thead>
      <tbody>${[...nb.above, nb.me, ...nb.below].map(nbRow).join('')}</tbody></table></div>
      ${rep.lessons.length ? `<h4>What separates them</h4><ul class="sr-list">${rep.lessons.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}` : ''}
    ${lessonsLg.length ? `<h4>What held up league-wide, ${ctx.career.label}</h4><ul class="sr-list">${lessonsLg.map(l => `<li>${esc(l.text)}</li>`).join('')}</ul>` : ''}
    ${thisWeek ? `<h4>This week's card</h4><div class="picks" style="gap:6px">${Object.entries(thisWeek.conf).sort((a, b) => b[0] - a[0]).map(([c, no]) => { const h = GB().get(no); return h ? `<span class="pk">${c} · ${esc(sideName(h.g, h.side))} ${sideSpread(h.g, h.side)}</span>` : ''; }).join('')}</div>` : ''}
    <p class="note">${esc(rep.caveat)}</p>
  </div>`;
  const mEl = $('.modal'); if (!mEl) return;
  mEl.innerHTML = html; bindProfileLinks(mEl); mEl.querySelector('[data-x]').onclick = closeModal;
  mEl.querySelectorAll('[data-pyr]').forEach(b => b.onclick = () => { S.profYr = { name, yr: +b.dataset.pyr }; openProfile(name); });
}

// ---- History tab
// Seasons rebuilt from incomplete files carry archive.partial (tools/build-history.mjs): say so plainly.
const partialOf = (ctx, y) => ctx?.seasons?.[y]?.archive?.partial || null;
const finishMark = (ctx, y) => (partialOf(ctx, y) ? '*' : '');
function partialBanner(A, yr) {
  const P = A.partial; if (!P) return '';
  const weeksTxt = a => (a.length > 1 ? `weeks ${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : `week ${a[0]}`);
  const noSheet = P.officialWeeks.filter(w => !P.rebuiltWeeks.includes(w) && !A.weeks.find(x => x.week === w)?.picks);
  const checks = P.stretchChecks, pctOk = checks && checks.ok + checks.differ ? Math.round(100 * checks.ok / (checks.ok + checks.differ)) : null;
  const games = A.bowls ? Object.keys(A.bowls.winners).length : 0, recorded = games - (P.bowlsUnofficial || 0) - (P.bowlsUnknown || 0);
  return `<div class="panel partial-note"><h3>⚠️ ${yr} is incomplete</h3><ul class="sr-list">
    <li><b>Standings run through week ${P.throughWeek}.</b> ${P.missingWeeks.length ? `${weeksTxt(P.missingWeeks)[0].toUpperCase() + weeksTxt(P.missingWeeks).slice(1)} ${P.missingWeeks.length > 1 ? 'are' : 'is'} missing, so the final ${yr} result isn't known.` : ''}</li>
    <li><b>Official weekly scores</b> for ${weeksTxt(P.officialWeeks)}${noSheet.length ? ` (${weeksTxt(noSheet)}: scores only, no pick sheet)` : ''}.</li>
    <li><b>${weeksTxt(P.rebuiltWeeks)[0].toUpperCase() + weeksTxt(P.rebuiltWeeks).slice(1)} are rebuilt</b> from the pick sheets and ESPN final scores, then checked against the official season totals${pctOk != null ? ` (${pctOk}% of those checks match exactly)` : ''}.</li>
    ${A.bowls ? `<li><b>Bowl pool:</b> ${recorded} of ${games} results recorded by the commissioner, ${P.bowlsUnofficial} filled in from ESPN final scores (unofficial)${P.bowlsUnknown ? `, ${P.bowlsUnknown} unknown` : ''}. There's no official bowl total to check against.</li>` : ''}
    <li>No weekly-winners list for ${yr}: each week's top 4 is worked out from the scores.</li></ul>
    <p class="note">If the missing files turn up, ${yr} gets rebuilt and these notes go away.</p></div>`;
}
// Top of the standings when there's no champions list (incomplete seasons).
const leadersOf = A => [...A.entries].sort((a, b) => (b.total ?? 0) - (a.total ?? 0)).slice(0, 4);

async function viewHistory() {
  $('#main').innerHTML = `${title('History', 'Past seasons, rebuilt pick by pick from the commissioner’s files')}<div class="empty">Loading the archive…</div>`;
  const ctx = await ensureHistory();
  const yrs = Object.keys(ctx.seasons).sort();
  if (!yrs.length) { $('#main').innerHTML = `${title('History')}<div class="panel empty">No past seasons loaded yet.</div>`; return; }
  const yr = S.histYr === 'all' || ctx.seasons[S.histYr] ? S.histYr : yrs[yrs.length - 1];
  const yrChips = yrs.length > 1 ? `<div class="filters">${[...yrs].reverse().map(y => `<button class="chip ${y === yr ? 'on' : ''}" data-hyr="${y}">${y}</button>`).join('')}<button class="chip ${yr === 'all' ? 'on' : ''}" data-hyr="all">All seasons</button></div>` : '';
  const bindChips = () => $$('[data-hyr]').forEach(b => b.onclick = () => { S.histYr = b.dataset.hyr; viewHistory(); });
  if (yr === 'all') { viewHistoryAll(ctx, yrs, yrChips); bindChips(); return; }
  const A = ctx.seasons[yr].archive; const n = A.entries.length;
  const fam = FAMILY.filter(f => !f.shadow).map(f => ({ f, e: A.entries.find(e => f.pool && (e.name === f.pool || samePerson(e.name, f.pool))), rep: f.pool ? scoutingReport(ctx, f.pool) : null })).filter(x => x.e);
  const aw = A.winners?.awards || {};
  const champ = (k, label) => aw[k] ? `<div class="champ"><span class="muted">${label}</span><b>${nameLink(aw[k][0])}</b><small>${aw[k].slice(1, 4).map(x => esc(x)).join(' · ')}</small></div>` : '';
  const famRows = fam.sort((a, b) => (a.e.seasonRank ?? a.e.guruRank ?? 999) - (b.e.seasonRank ?? b.e.guruRank ?? 999)).map(({ f, e, rep }) => { const s = rep.seasons.find(x => x.season === +yr);
    return `<tr class="row" data-profile="${esc(e.name)}"><td class="l">${avatar(f)} ${esc(f.short)}</td><td class="num">#${e.seasonRank ?? e.guruRank ?? '–'}${A.partial ? '*' : ''}</td><td class="num">${e.total}</td><td class="num">${s?.weekly.mean?.toFixed(1) ?? '–'}</td><td class="num">${s?.weekly.best ?? '–'}</td><td class="num">${s?.top4.length || 0}</td><td class="num">${s?.bowls ? '#' + s.bowls.rank : '–'}</td><td class="num">${pctS(s?.metrics?.cover)}</td></tr>`; }).join('');
  const weeksN = 19; const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const famNames = new Set(fam.map(x => x.e.name));
  const famAvg = Array.from({ length: weeksN }, (_, w) => avg(fam.map(x => x.e.weeks[w]).filter(v => v != null)));
  const lgAvg = Array.from({ length: weeksN }, (_, w) => avg(A.entries.filter(e => !famNames.has(e.name)).map(e => e.weeks[w]).filter(v => v != null)));
  const beat = famAvg.filter((v, w) => v != null && lgAvg[w] != null && v > lgAvg[w]).length;
  const bb = Array.from({ length: weeksN }, (_, w) => Math.max(...fam.map(x => x.e.weeks[w] ?? 0))).reduce((a, b) => a + b, 0);
  const bbRank = 1 + A.entries.filter(e => (e.total ?? 0) > bb).length;
  const lessons = leagueLessons(ctx, yr);
  const noData = w => A.entries.every(e => e.weeks[w - 1] == null);
  const weekOpts = A.weeks.map(w => `<option value="${w.week}">Week ${w.week}${noData(w.week) ? ' (no data)' : w.picks ? (A.partial && !A.partial.officialWeeks.includes(w.week) ? ' (rebuilt)' : '') : ' (no pick sheet)'}</option>`).join('');
  $('#main').innerHTML = `${title(`${yr} season`, `${n} entries · every pick graded against ESPN final scores · tap any name for a scouting report`)}
    ${yrChips}
    ${partialBanner(A, yr)}
    <div class="grid two">
      ${A.partial && !A.winners ? `<div class="panel insight"><h3>🏆 Leaders after week ${A.partial.throughWeek}</h3><div class="champs">${leadersOf(A).map((e, i) => `<div class="champ"><span class="muted">#${i + 1}</span><b>${nameLink(e.name)}</b><small>${e.total} pts${i ? ` · ${leadersOf(A)[0].total - e.total} back` : ''}</small></div>`).join('')}</div><p class="note">Final result unknown: week ${A.partial.missingWeeks.join(', ')} ${A.partial.missingWeeks.length > 1 ? 'are' : 'is'} missing.</p></div>` : `<div class="panel insight"><h3>🏆 Champions</h3><div class="champs">${champ('Guru Season', 'Season')}${champ('Guru Weeks 1-19', 'Weeks 1–19')}${champ('Bowls', 'Bowl pool')}</div></div>`}
      <div class="panel insight"><h3>🏟️ The family vs the league</h3>
        <div class="kv"><div><b>${beat} of ${famAvg.filter(v => v != null).length}</b><span>Weeks the family beat the league average</span></div>
          <div><b>${bb} <span class="muted" style="font-size:13px">#${bbRank}</span></b><span>"Team Smelley" best-ball would have ranked</span></div></div>
        <div class="chart" style="padding:0;margin-top:8px">${lineChart({ labels: famAvg.map((_, i) => `W${i + 1}`), yMin: 0, yMax: 50, height: 140, series: [{ label: 'League', color: 'var(--ink-3)', values: lgAvg, dash: '4 4' }, { label: 'Family', color: 'var(--gold)', values: famAvg, width: 3 }] })}</div>
        <div class="legend"><span><i style="background:var(--gold)"></i>Family average</span><span><i style="background:var(--ink-3)"></i>Rest of the league</span></div></div>
    </div>
    ${title('The family in ' + yr)}
    <div class="panel tbl-wrap"><table><thead><tr><th class="l">Name</th><th>Finish</th><th>Wk pts</th><th>Avg</th><th>Best</th><th>Top-4s</th><th>Bowls</th><th>Cover</th></tr></thead><tbody>${famRows}</tbody></table>${A.partial ? `<p class="note">* Rank through week ${A.partial.throughWeek}, not a final finish.${A.bowls?.unofficialWinners?.length ? ' Bowl ranks include unofficial results.' : ''}</p>` : ''}</div>
    ${title('What worked league-wide', `${yr}, all ${A.weeks.reduce((s, w) => s + (w.picks ? Object.keys(w.picks).length : 0), 0).toLocaleString()} cards · ★ = a real pattern, not noise`)}
    <div class="panel insight">${lessons.map(l => `<div class="stat-row"><span>${l.significant ? '★ ' : ''}${esc(l.text)}</span></div>`).join('')}</div>
    ${title('Week by week')}
    <div class="filters"><select id="hWeek" class="search">${weekOpts}</select></div><div id="hWeekBody"></div>`;
  const drawWeek = w => {
    const W = A.weeks.find(x => x.week === w); const box = $('#hWeekBody');
    const scores = A.entries.map(e => ({ name: e.name, s: e.weeks[w - 1] })).filter(x => x.s != null).sort((a, b) => b.s - a.s);
    const rankOf = s => 1 + scores.filter(x => x.s > s).length;
    const famLine = fam.map(({ f, e }) => { const s = e.weeks[w - 1]; return `<div class="stat-row"><span>${avatar(f)} ${nameLink(e.name)}</span><span class="num">${s ?? '–'} <span class="muted">${s != null ? '#' + rankOf(s) + ' of ' + scores.length : ''}</span></span></div>`; }).join('');
    // No winners list (incomplete seasons): the top 4 comes from the scores.
    const topNames = A.winners?.weeks?.[w] || scores.slice(0, 4).map(x => x.name);
    const top = topNames.slice(0, 4).map((x, i) => `${['🥇', '🥈', '🥉', '4th'][i]} ${nameLink(x)}`).join(' &nbsp; ');
    const srcNote = !A.partial ? '' : noData(w) ? 'No scores or pick sheet on file for this week.' : A.partial.officialWeeks.includes(w) ? 'Official scores this week.' : 'Scores this week are rebuilt from the pick sheet (no official weekly score on file).';
    const famPicks = W.picks ? fam.map(({ f, e }) => ({ f, p: W.picks[e.name] })).filter(x => x.p) : [];
    const games = W.games.filter(g => famPicks.some(x => Object.values(x.p.conf).some(no => no === g.fav_no || no === g.dog_no)));
    const gRow = g => { const on = s => famPicks.filter(x => Object.entries(x.p.conf).some(([, no]) => no === (s === 'fav' ? g.fav_no : g.dog_no))).map(x => { const c = Object.entries(x.p.conf).find(([, no]) => no === (s === 'fav' ? g.fav_no : g.dog_no))[0]; const won = g.favCovers != null && (s === 'fav') === g.favCovers; return `<span class="pk ${won ? 'won' : 'lost'}">${avatar(x.f)}${c}</span>`; }).join('');
      return `<div class="panel game"><div class="side"><div class="team ${g.favCovers ? 'cover' : ''}"><span class="nm">${esc(g.fav)}</span><span class="sp">−${fmtHalf(g.spread)}</span></div><div class="picks">${on('fav')}</div></div>
        <div class="mid"><div class="score">${g.final ? `${g.final.fav}–${g.final.dog}` : '–'}</div><div class="st">${esc(leagueName(g))} · ${g.favCovers == null ? 'no result' : g.favCovers ? 'favorite covered' : 'underdog covered'}</div></div>
        <div class="side r"><div class="team ${g.favCovers === false ? 'cover' : ''}"><span class="nm">${esc(g.dog)}</span><span class="sp">+${fmtHalf(g.spread)}</span></div><div class="picks">${on('dog')}</div></div></div>`; };
    box.innerHTML = `<div class="grid two"><div class="panel insight"><h3>Family that week</h3>${famLine}</div><div class="panel insight"><h3>League's top 4</h3><p>${top || '–'}</p>
        <p class="note">${W.games.length} games on the sheet; ${W.games.filter(g => g.favCovers === false).length} underdogs covered.${A.winners || noData(w) ? '' : ' Top 4 worked out from the scores.'}${srcNote ? ' ' + srcNote : ''}</p></div></div>
      ${W.picks ? `<h4 class="lg-h">Games with family picks</h4>${games.map(gRow).join('')}` : `<div class="panel empty">${noData(w) ? 'No pick sheet or scores on file for this week.' : 'No pick sheet for this week, only scores.'}</div>`}`;
    bindProfileLinks(box);
  };
  S.histWeek ??= {};
  const startWeek = A.weeks.some(x => x.week === S.histWeek[yr]) ? S.histWeek[yr] : A.weeks[0].week;
  $('#hWeek').value = String(startWeek);
  $('#hWeek').onchange = e => { S.histWeek[yr] = +e.target.value; drawWeek(+e.target.value); }; drawWeek(startWeek);
  bindProfileLinks($('#main')); bindChips();
}

// Every season side by side: family careers, champions, and whether league-wide lessons held up
// from one year to the next (most "patterns" don't).
function viewHistoryAll(ctx, yrs, yrChips) {
  const C = ctx.career; const short = y => `'${String(y).slice(2)}`;
  const fam = FAMILY.filter(f => !f.shadow && f.pool).map(f => ({ f, rep: scoutingReport(ctx, f.pool) })).filter(x => x.rep.career || x.rep.seasons.length);
  const finOf = (rep, y) => rep.seasons.find(s => s.season === +y)?.entry;
  const avgFin = rep => { const v = yrs.map(y => { const e = finOf(rep, y); return e?.seasonRank ?? e?.guruRank; }).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 999; };
  const famRows = fam.sort((a, b) => avgFin(a.rep) - avgFin(b.rep)).map(({ f, rep }) => { const m = rep.career?.metrics;
    return `<tr class="row" data-profile="${esc(f.pool)}"><td class="l">${avatar(f)} ${esc(f.short)}</td>${yrs.map(y => { const e = finOf(rep, y); return `<td class="num">${e ? '#' + (e.seasonRank ?? e.guruRank) + finishMark(ctx, y) : '–'}</td>`; }).join('')}
      <td class="num">${pctS(m?.cover)}</td><td class="num">${pctS(m?.tens.cover)}</td><td class="num">${pctS(m?.dog.share)}</td><td class="num">${m ? (m.orderEdgePerWeek >= 0 ? '+' : '') + m.orderEdgePerWeek.toFixed(1) : '–'}</td></tr>`; }).join('');
  const champs = [...yrs].reverse().map(y => { const A = ctx.seasons[y].archive; if (A.partial && !A.winners) { const L = leadersOf(A)[0]; return `<div class="stat-row"><span><b>${y}</b>*</span><span>Leader after week ${A.partial.throughWeek}: ${nameLink(L.name)} <span class="muted">(final unknown)</span></span></div>`; }
    const aw = A.winners?.awards || {}; const c = k => aw[k]?.[0] ? nameLink(aw[k][0]) : '–';
    return `<div class="stat-row"><span><b>${y}</b></span><span>Season ${c('Guru Season')}${aw['Guru Weeks 1-19'] ? ` · Weeks 1–19 ${c('Guru Weeks 1-19')}` : ''} · Bowls ${c('Bowls')}</span></div>`; }).join('');
  // year-over-year check of each league-wide lesson
  const VERDICT = { held: '★ Held up', flipped: '↔ Flipped', 'one-year': '½ One year only', noise: '· Noise' };
  const zf = z => z == null ? '–' : (z > 0 ? '+' : '') + z.toFixed(1);
  const yoy = lessonVerdicts(ctx).map(l => `<tr><td class="l">${esc(l.text)}</td>${yrs.map(y => `<td class="num">${zf(l.zs[y])}</td>`).join('')}<td class="num">${zf(l.z)}</td><td class="l"><b>${VERDICT[l.verdict]}</b></td></tr>`).join('');
  const cards = yrs.reduce((s, y) => s + ctx.seasons[y].archive.weeks.reduce((t, w) => t + (w.picks ? Object.keys(w.picks).length : 0), 0), 0);
  $('#main').innerHTML = `${title(`All seasons, ${C.label}`, `${yrs.length} seasons · ${cards.toLocaleString()} cards · ${C.rows.length.toLocaleString()} graded picks · tap any name for a scouting report`)}
    ${yrChips}
    <div class="grid two">
      <div class="panel insight"><h3>🏆 Champions</h3>${champs}</div>
      <div class="panel insight"><h3>📈 Did the lessons hold up?</h3><p class="note" style="margin-top:0">A lesson that's real should point the same way every year. The number is a z-score: positive means the first group covered more, and beyond ±2 is more than luck. <b>Held up</b>: same direction every year. <b>Flipped</b>: clearly one way one year and the other way the next. <b>One year only</b>: real in one season, missing in the other. Going against the crowd and taking home teams both worked in 2023 and 2025, then ran the opposite way in 2024: nothing has held up every season yet.</p></div>
    </div>
    ${title('The family, season by season')}
    <div class="panel tbl-wrap"><table><thead><tr><th class="l">Name</th>${yrs.map(y => `<th>${y} fin.</th>`).join('')}<th>Cover</th><th>10s</th><th>Underdogs</th><th>Order</th></tr></thead><tbody>${famRows}</tbody></table>
      <p class="note">${yrs.some(y => partialOf(ctx, y)) ? `* ${yrs.filter(y => partialOf(ctx, y)).join(', ')} is incomplete: rank through week ${partialOf(ctx, yrs.find(y => partialOf(ctx, y))).throughWeek}, not a final finish. ` : ''}Cover, 10s, underdogs and order pool every graded pick from ${C.label}. Order = points a week gained from confidence placement.</p></div>
    ${title('League lessons, year over year', 'z-score per season and combined')}
    <div class="panel tbl-wrap"><table class="yoy"><thead><tr><th class="l">Pattern (combined)</th>${yrs.map(y => `<th>${short(y)}</th>`).join('')}<th>All</th><th class="l">Verdict</th></tr></thead><tbody>${yoy}</tbody></table></div>`;
  bindProfileLinks($('#main'));
}

// ------------------------------------------------------------ ADMIN (Tarun)
// Weekend kickoff preview: posts once per week when all family cards and ~all league picks are
// loaded (same rule as tools/commentator.mjs), or right away with the button.
function previewCard() {
  const famList = FAMILY.filter(f => !f.shadow);
  const famNames = new Set(famList.map(f => f.pool).filter(Boolean));
  const famIn = famList.filter(f => f.pool && S.week.picks?.[f.pool]).length;
  const lgIn = Object.keys(S.week.picks || {}).filter(n => !famNames.has(n)).length;
  const lgSize = Math.max(0, (S.league?.members?.length || 0) - famList.length), lgNeed = Math.ceil(lgSize * 0.9);
  const queued = S.settings?.previewWeek === S.week.week;
  const ready = famIn === famList.length && lgIn >= lgNeed;
  return `<div class="panel insight" style="margin-top:12px"><h3>📣 Weekend kickoff preview</h3>
    <p>A one-time hype post from the Commentator covering the whole weekend: the family race, each of us vs the league, the family vs the league, and the must-watch games from Thursday to Monday.</p>
    <div class="kv" style="margin:10px 0"><div><b>${famIn} / ${famList.length}</b><span>Family pick sheets loaded</span></div>
      <div><b>${lgIn} / ${lgSize}</b><span>League pick sheets loaded (needs ${lgNeed})</span></div>
      <div><b>${queued ? 'Queued' : ready ? 'Ready' : 'Waiting'}</b><span>${queued ? 'Posting shortly' : ready ? 'Posts automatically within minutes' : 'Posts automatically when both are in'}</span></div></div>
    ${queued ? '' : `<button class="btn gold" id="pvGo">Send the weekend preview now</button>`}
    <div id="pvOut" class="note">It posts once per week. It needs the Commentator running on the PC, and it waits while the Commentator is muted.</div></div>`;
}
// Weekly recap: posts automatically when the commissioner's official scores for a new week are
// uploaded (Standings totals), or on demand from here.
function recapCard() {
  const L = leagueStorylines(S.league, FAMILY);
  const queued = L && S.settings?.recapWeek === L.week;
  return `<div class="panel insight" style="margin-top:12px"><h3>📰 Weekly recap</h3>
    <p>A one-time post from the Commentator after each week's official scores are uploaded: the season lead, the week's top scores, the biggest movers, each of us, and the family vs the league (the same storylines as "Around the league" on Standings).</p>
    <div class="kv" style="margin:10px 0"><div><b>${L ? 'Week ' + L.week : '–'}</b><span>Latest week with official scores</span></div>
      <div><b>${queued ? 'Queued' : 'Automatic'}</b><span>${queued ? 'Posting shortly' : 'Posts when the next week\'s totals are uploaded'}</span></div></div>
    ${L && !queued ? `<button class="btn gold" id="rcGo">Post the week ${L.week} recap now</button>` : ''}
    <div id="rcOut" class="note">One recap per week. It needs the Commentator running on the PC, and it waits while the Commentator is muted.</div></div>`;
}
// ---------- chat clear / archive (admin) ----------
function chatAdminCard() {
  const d = new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
  return `<div class="panel insight" style="margin-top:12px"><h3>💬 Smack Talk: clear &amp; archives</h3>
    <p><b>${S.msgs.length}</b> message${S.msgs.length === 1 ? '' : 's'} in the live chat. Clearing archives them: the chat starts fresh for everyone, and the old messages stay here for you to view, download, or delete permanently.</p>
    <label class="fld">Archive name<input id="arcLabel" class="search" value="Week ${S.week.week} chat (cleared ${d})" maxlength="60"></label>
    <button class="btn gold" id="arcGo" ${S.msgs.length ? '' : 'disabled'}>Clear chat (archive it)</button>
    <div id="arcOut" class="note"></div>
    <h4 class="lg-h">Archives <span class="muted" style="text-transform:none;letter-spacing:0">(only you can see these)</span></h4>
    <div id="arcList" class="note">Loading…</div></div>`;
}
async function refreshArchiveList() {
  const box = $('#arcList'); if (!box) return;
  const list = await db.listArchives().catch(() => []);
  box.innerHTML = list.length ? list.map(a => `<div class="arc-row"><div><b>${esc(a.label)}</b><br><span class="muted">${a.count} message${a.count === 1 ? '' : 's'} · archived ${ago(a.at)}</span></div>
    <div class="arc-btns"><button class="btn ghost small" data-arc-view="${esc(a.label)}">View</button><button class="btn ghost small" data-arc-dl="${esc(a.label)}">Download</button><button class="btn ghost small danger" data-arc-del="${esc(a.label)}">Delete</button></div></div>`).join('')
    : 'No archives yet.';
  $$('[data-arc-view]', box).forEach(b => b.onclick = () => openArchive(b.dataset.arcView));
  $$('[data-arc-dl]', box).forEach(b => b.onclick = () => downloadArchive(b.dataset.arcDl));
  $$('[data-arc-del]', box).forEach(b => b.onclick = async () => {
    const label = b.dataset.arcDel;
    const typed = prompt(`Permanently delete the archive "${label}"? This can't be undone. Download it first if you might want it.\n\nType DELETE to confirm.`);
    if (typed !== 'DELETE') return;
    try { const n = await db.deleteArchive(label); $('#arcOut').textContent = `Deleted "${label}" (${n} messages) permanently.`; refreshArchiveList(); }
    catch (err) { $('#arcOut').textContent = 'Delete failed: ' + err.message; }
  });
}
function bindChatAdmin() {
  refreshArchiveList();
  $('#arcGo')?.addEventListener('click', async () => {
    const label = ($('#arcLabel').value || '').replace(/[<>]/g, '').trim().slice(0, 60) || `Week ${S.week.week} chat`;
    if (!confirm(`Clear the live chat for everyone?\n\n${S.msgs.length} messages will be archived as "${label}". You can view, download or delete the archive later.`)) return;
    $('#arcGo').disabled = true;
    try { const n = await db.archiveChat(label); await refreshSocial(); $('#arcOut').textContent = `Cleared. ${n} messages archived as "${label}".`; refreshArchiveList(); }
    catch (err) { $('#arcOut').textContent = err.message; $('#arcGo').disabled = false; }
  });
}
function archiveText(label, msgs) {
  const line = m => `[${new Date(m.at).toLocaleString('en-US', { timeZone: 'America/New_York' })}] ${fam(m.who)?.short || m.who}: ${m.body}`;
  return `${label}\n${'='.repeat(label.length)}\n\n${msgs.map(line).join('\n')}\n`;
}
async function openArchive(label) {
  const msgs = await db.loadArchive(label).catch(() => []);
  openModal(`${modalHead('Chat archive', esc(label))}<div class="mb"><div class="feed arc-feed">${msgs.map(m => { const f = fam(m.who);
      return `<div class="msg">${avatar(f)}<div class="bubble"><div class="by">${esc(f?.short || m.who)} · ${new Date(m.at).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div><div class="body">${withMentions(m.body)}</div></div></div>`; }).join('') || '<div class="empty">Empty archive.</div>'}</div>
    <p class="note">${msgs.length} messages · read-only</p></div>`);
  modalRefresher = null;
}
async function downloadArchive(label) {
  const msgs = await db.loadArchive(label).catch(() => []);
  const blob = new Blob([archiveText(label, msgs)], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `${label.replace(/[^\w\- ()]+/g, '').replace(/\s+/g, '-')}.txt`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function viewAdmin() {
  if (!S.user.admin) return go('gameday');
  setTimeout(drawVisits, 0);
  $('#main').innerHTML = `${title('Upload', 'Commissioner files go in here and everyone sees the update')}
    ${db.LOCAL ? '' : `<div class="panel insight" style="margin-bottom:14px"><h3>👀 Who's been around</h3><div id="visitsBox"><p class="muted">Loading…</p></div></div>`}
    ${db.LOCAL ? `<div class="panel insight"><p>Preview mode is read-only. Uploads need the Supabase backend.</p></div>` : ''}
    <div class="grid two">
      <div class="panel insight"><h3>📄 Weekly picks sheets (.xls)</h3><p>Drop one or more pick sheets for week ${S.week.week} (e.g. <code>2026.Week4.FirstLast.xls</code>). A sheet with many rows (the whole league) works too.</p>
        <div class="drop" id="dropPicks" style="margin-top:10px">Drop .xls files here or <label style="text-decoration:underline;cursor:pointer">browse<input type="file" id="filePicks" accept=".xls,.xlsx" multiple hidden></label></div><div id="picksOut" class="note"></div></div>
      <div class="panel insight"><h3>📊 Yearly totals (.xls)</h3><p>The commissioner's "Yearly totals through Week N" workbook. Replaces the standings.</p>
        <div class="drop" id="dropTotals" style="margin-top:10px">Drop the totals .xls here or <label style="text-decoration:underline;cursor:pointer">browse<input type="file" id="fileTotals" accept=".xls,.xlsx" hidden></label></div><div id="totalsOut" class="note"></div></div>
    </div>
    <div class="panel insight" style="margin-top:12px"><h3>🗓️ Next week's odds sheet (.doc)</h3><p>The commissioner's weekly odds sheet. Drop it here to set up the new week: every game is matched to ESPN and you get a preview before anything is saved. An existing week is never overwritten.</p>
      <div class="drop" id="dropOdds" style="margin-top:10px">Drop the odds .doc here or <label style="text-decoration:underline;cursor:pointer">browse<input type="file" id="fileOdds" accept=".doc,.txt" hidden></label></div>
      <details style="margin-top:8px"><summary class="muted" style="cursor:pointer">File won't read? Paste the sheet's text instead</summary>
        <textarea id="oddsPaste" rows="6" style="width:100%;margin-top:6px" placeholder="Open the .doc, select all, copy, and paste here"></textarea>
        <button class="btn ghost" id="oddsPasteGo" style="margin-top:6px">Read pasted text</button></details>
      <div id="oddsOut" class="note"></div></div>
    ${bowlUploadCard()}
    ${previewCard()}
    ${recapCard()}
    ${chatAdminCard()}
    <div class="panel insight" style="margin-top:12px"><h3>🎙️ The Commentator</h3>
      <p>Color commentary in Smack Talk when family picks swing, from the commentator program running on Tarun's PC. It only posts while that program is running.</p>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-weight:600"><input type="checkbox" id="commOn" ${S.settings?.commentary === false ? '' : 'checked'}> Commentary on</label>
      <div id="commOut" class="note"></div></div>
`;
  const wire = (drop, input, fn) => { const d = $(drop); d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
    d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); fn([...e.dataTransfer.files]); }; $(input).onchange = e => fn([...e.target.files]); };
  wire('#dropPicks', '#filePicks', uploadPicks); wire('#dropTotals', '#fileTotals', uploadTotals); wire('#dropOdds', '#fileOdds', uploadOdds); wire('#dropBowls', '#fileBowls', uploadBowls);
  $('#oddsPasteGo').onclick = () => { const t = $('#oddsPaste').value; if (t.trim()) oddsPreview(t, 'pasted text'); };
  bindChatAdmin();
  $('#pvGo')?.addEventListener('click', async () => { const out = $('#pvOut'); $('#pvGo').disabled = true;
    try { const latest = await db.loadDataset('settings') || S.settings; S.settings = { ...latest, previewWeek: S.week.week }; await db.saveDataset('settings', S.settings);
      out.textContent = 'Queued. The Commentator posts it within a few minutes, as long as it’s running and not muted.'; }
    catch (err) { out.textContent = 'Failed: ' + err.message; $('#pvGo').disabled = false; } });
  $('#rcGo')?.addEventListener('click', async () => { const out = $('#rcOut'); $('#rcGo').disabled = true;
    try { const L = leagueStorylines(S.league, FAMILY); const latest = await db.loadDataset('settings') || S.settings; S.settings = { ...latest, recapWeek: L.week }; await db.saveDataset('settings', S.settings);
      out.textContent = 'Queued. The Commentator posts it within a minute or so, as long as it’s running and not muted.'; }
    catch (err) { out.textContent = 'Failed: ' + err.message; $('#rcGo').disabled = false; } });
  $('#commOn').onchange = async e => { const out = $('#commOut');
    try { const latest = await db.loadDataset('settings') || S.settings; S.settings = { ...latest, commentary: e.target.checked }; await db.saveDataset('settings', S.settings);
      out.textContent = e.target.checked ? 'On. The Commentator will chime in.' : 'Muted. The Commentator stays quiet until you turn it back on.'; }
    catch (err) { out.textContent = 'Failed: ' + err.message; e.target.checked = !e.target.checked; } };
}
const loadXLSX = () => import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');
async function sheetRows(file) {
  const XLSX = await loadXLSX();
  const wb = XLSX.read(await file.arrayBuffer(), { cellFormula: false, cellHTML: false }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false, defval: '' });
}
// Upload flow: read -> validate -> preview (new / changed / unchanged / rejected) -> Confirm -> merge into
// the latest saved copy -> save. Nothing is written until Confirm.
function fileProblems(files) { return files.map(checkFile).filter(Boolean); }
const pill = (cls, t) => `<span class="upill ${cls}">${t}</span>`;

async function uploadPicks(files) {
  const out = $('#picksOut'); out.innerHTML = 'Reading…';
  const probs = fileProblems(files); if (probs.length) { out.innerHTML = probs.map(esc).join('<br>'); return; }
  try {
    const latest = await db.loadDataset(`week${S.week.week}`) || S.week;
    const all = [], fileErrors = [];
    for (const file of files) { const r = parsePickRows(await sheetRows(file), latest, file.name); all.push(...r.entries); fileErrors.push(...r.fileErrors); }
    const names = new Map();
    for (const e of all) { const k = e.name.toLowerCase(); if (k && names.has(k) && names.get(k) !== e.file) e.errors.push(`also in ${names.get(k)}`); names.set(k, e.file); }
    const rows = all.map(e => ({ e, d: e.errors.length ? { status: 'rejected', changes: [] } : diffPicks(latest.picks?.[e.name], e) }));
    const toSave = rows.filter(r => r.d.status === 'new' || r.d.status === 'changed');
    const count = s => rows.filter(r => r.d.status === s).length;
    const label = { new: ['new', 'new'], changed: ['changed', 'changed'], unchanged: ['same', 'already loaded'], rejected: ['bad', 'rejected'] };
    out.innerHTML = `${fileErrors.map(x => `<div class="err">${esc(x)}</div>`).join('')}
      <div class="upl-sum">${pill('new', count('new') + ' new')} ${pill('changed', count('changed') + ' changed')} ${pill('same', count('unchanged') + ' already loaded')} ${pill('bad', count('rejected') + ' rejected')}</div>
      ${rows.length ? `<div class="tbl-wrap"><table class="upl"><thead><tr><th class="l">Entry</th><th class="l">Status</th><th class="l">Details</th></tr></thead><tbody>
      ${rows.map(({ e, d }) => `<tr><td class="l">${esc(e.name || '(no name)')}<br><small class="muted">${esc(e.file)}</small></td>
        <td class="l">${pill(...label[d.status])}</td>
        <td class="l">${[...e.errors.map(x => `<span class="err">✗ ${esc(x)}</span>`), ...d.changes.map(x => `↻ ${esc(x)}`), ...e.warnings.map(x => `<span class="muted">⚠ ${esc(x)}</span>`)].join('<br>') || '<span class="muted">10 picks, all on this week’s sheet</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
      ${toSave.length ? `<button class="btn gold" id="picksGo" style="margin-top:10px">Save ${toSave.length} entr${toSave.length === 1 ? 'y' : 'ies'}</button> <button class="btn ghost" id="picksNo" style="margin-top:10px">Cancel</button>`
        : '<p class="muted">Nothing new to save.</p>'}`;
    if (!toSave.length) return;
    $('#picksNo').onclick = () => { out.innerHTML = 'Cancelled. Nothing was saved.'; };
    $('#picksGo').onclick = async () => {
      $('#picksGo').disabled = true; out.insertAdjacentHTML('beforeend', '<p class="muted">Saving…</p>');
      try {
        const fresh = await db.loadDataset(`week${S.week.week}`) || S.week;      // merge into the newest copy
        fresh.picks ??= {};
        for (const { e } of toSave) fresh.picks[e.name] = { conf: e.conf, tiebreaker: e.tiebreaker };
        fresh.picksUpdated = new Date().toISOString();
        await db.saveDataset(`week${S.week.week}`, fresh); S.week = fresh; recompute();
        out.innerHTML = `✅ Saved ${toSave.length}: ${esc(toSave.map(r => r.e.name).join(', '))}. Everyone sees it on their next refresh.`;
      } catch (err) { out.innerHTML = `<span class="err">Save failed: ${esc(err.message)}</span>`; }
    };
  } catch (err) { out.innerHTML = `<span class="err">Couldn't read that file: ${esc(err.message)}</span>`; }
}

// Odds sheet -> new week. Read the .doc (or pasted text) -> parse -> match to ESPN -> preview -> Publish.
// Publishing creates week N and (by default) makes it the current week. An existing week is never
// overwritten, only offered as "make it the current week".
const MAX_ODDS_BYTES = 2 * 1024 * 1024;
async function uploadOdds(files) {
  const out = $('#oddsOut');
  if (files.length !== 1) { out.innerHTML = 'Drop one odds sheet at a time.'; return; }
  const f = files[0];
  if (/\.docx$/i.test(f.name)) { out.innerHTML = `<span class="err">That's a .docx. Save it as "Word 97-2003 Document (.doc)", or paste its text below.</span>`; return; }
  if (!/\.(doc|txt)$/i.test(f.name)) { out.innerHTML = `<span class="err">${esc(f.name)}: the odds sheet should be a Word .doc.</span>`; return; }
  if (!f.size || f.size > MAX_ODDS_BYTES) { out.innerHTML = `<span class="err">${esc(f.name)}: ${f.size ? 'too big for an odds sheet' : 'file is empty'}.</span>`; return; }
  out.innerHTML = 'Reading…';
  try {
    const text = /\.txt$/i.test(f.name) ? await f.text() : docText((await loadXLSX()).CFB, await f.arrayBuffer());
    await oddsPreview(text, f.name);
  } catch (err) { out.innerHTML = `<span class="err">Couldn't read ${esc(f.name)}: ${esc(err.message)}. Try pasting the sheet's text below.</span>`; }
}
const etDate = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
// The new week's Thursday: the current week's Thursday kickoff plus 7 days per week ahead, else the coming Thursday.
function guessThursday(n) {
  const thu = (S.week?.games || []).find(g => g.day === 'Thursday' && g.espn?.kickoff);
  if (thu && S.week.week) { const d = new Date(etDate(thu.espn.kickoff) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7 * (n - S.week.week)); return d.toISOString().slice(0, 10); }
  const d = new Date(); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7)); return etDate(d);
}
let ALIASES = null;
const aliasesJson = async () => ALIASES ??= await (await fetch(new URL('./aliases.json', import.meta.url))).json();

async function oddsPreview(text, source) {
  const out = $('#oddsOut'); out.innerHTML = 'Reading…';
  const games = parseOdds(text), info = sheetInfo(text), cur = S.week?.week || CURRENT_WEEK;
  if (!games.length) { out.innerHTML = `<span class="err">No games found. Is this the week's odds sheet?</span>`; return; }
  const n = info.week || cur + 1;
  const existing = await db.loadDataset(`week${n}`);
  if (existing) {
    const settings = await db.loadDataset('settings') || S.settings || {};
    out.innerHTML = `${pill('same', 'already loaded')} Week ${n} is already set up (${existing.games?.length || 0} games, ${Object.keys(existing.picks || {}).length} pick sheets). It isn't overwritten from here.
      ${settings.currentWeek === n ? `It's the current week.` : `<br><button class="btn gold" id="oddsCur" style="margin-top:10px">Make week ${n} the current week</button>`}`;
    $('#oddsCur')?.addEventListener('click', () => makeCurrent(n));
    return;
  }
  const problems = oddsProblems(games);
  let thursday = guessThursday(n);
  const draw = async () => {
    out.innerHTML = `<p class="muted">Week ${n}: ${games.length} games from ${esc(source)}. Matching to ESPN…</p>`;
    let m; try { m = await matchEspn(games, weekDates(thursday), await aliasesJson()); }
    catch (err) { out.innerHTML = `<span class="err">ESPN lookup failed: ${esc(err.message)}. Try again in a minute.</span>`; return; }
    const groups = {}; for (const g of games) { const k = `${g.day || '?'} ${g.league === 'NFL' ? 'NFL' : 'college'}`; groups[k] = (groups[k] || 0) + 1; }
    const list = (h, xs, cls = '') => xs.length ? `<h4 style="margin:10px 0 4px">${h}</h4><div class="${cls}">${xs.map(esc).join('<br>')}</div>` : '';
    const tb = (info.tiebreakerText || '').toLowerCase();
    const tbGame = tb && games.find(g => tb.includes(g.fav.toLowerCase()) && tb.includes(g.dog.toLowerCase()));
    const flagged = m.unmatched.length || m.wrongDay.length || problems.length || !info.week;
    out.innerHTML = `<div class="upl-sum">${pill('new', `week ${n}: ${games.length} games`)} ${pill(m.unmatched.length ? 'bad' : 'same', `${games.length - m.unmatched.length}/${games.length} found on ESPN`)} ${problems.length ? pill('bad', problems.length + ' to check') : ''}</div>
      ${info.week ? '' : `<p class="err">The sheet doesn't say which week it is; assuming week ${n}.</p>`}
      <div class="tbl-wrap"><table class="upl"><tbody>${Object.entries(groups).map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td class="num">${v} game${v === 1 ? '' : 's'}</td></tr>`).join('')}</tbody></table></div>
      <p style="margin-top:8px">Pool numbers ${games[0].fav_no}–${games.at(-1).dog_no}. Tiebreaker: ${info.tiebreakerText ? esc(info.tiebreakerText) + (tbGame ? ` (#${tbGame.fav_no}–${tbGame.dog_no})` : ' <span class="err">(no game on the sheet matches that)</span>') : '<span class="err">not found on the sheet</span>'}.</p>
      <label style="display:flex;gap:8px;align-items:center;margin-top:6px">Thursday of week ${n}: <input type="date" id="oddsThu" value="${thursday}"></label>
      ${m.unmatched.length > games.length / 2 ? `<p class="err">Most games weren't found on ESPN. Is that Thursday right? Change it and the games are matched again.</p>` : ''}
      ${list('Not found on ESPN (these show without live scores)', m.unmatched.map(g => `#${g.fav_no} ${g.fav} v ${g.dog} (${g.day} ${g.league})`), 'err')}
      ${list('ESPN has these on a different day than the sheet', m.wrongDay.map(x => `#${x.g.fav_no} ${x.g.fav} v ${x.g.dog}: sheet says ${x.g.day}, ESPN says ${x.day}`))}
      ${list('Matched despite a misspelled team (check these are right)', m.typos.map(x => `#${x.g.fav_no} ${x.g.fav} v ${x.g.dog}: ${x.typo}`))}
      ${list('Sheet oddities', problems)}
      <label style="display:flex;gap:8px;margin-top:10px"><input type="checkbox" id="oddsMake" checked> Make week ${n} the current week now (untick if week ${cur} is still being played)</label>
      ${flagged ? `<label style="display:flex;gap:8px;margin-top:6px"><input type="checkbox" id="oddsAck"> I've checked the flagged items above and want to publish anyway</label>` : ''}
      <button class="btn gold" id="oddsGo" style="margin-top:10px">Publish week ${n}</button> <button class="btn ghost" id="oddsNo" style="margin-top:10px">Cancel</button>`;
    $('#oddsThu').onchange = e => { if (e.target.value) { thursday = e.target.value; draw(); } };
    $('#oddsNo').onclick = () => { out.innerHTML = 'Cancelled. Nothing was saved.'; };
    $('#oddsGo').onclick = async () => {
      if ($('#oddsAck') && !$('#oddsAck').checked) { alert('Please tick the box to confirm the flagged items.'); return; }
      const make = $('#oddsMake').checked; $('#oddsGo').disabled = true;
      try {
        if (await db.loadDataset(`week${n}`)) { out.innerHTML = `<span class="err">Week ${n} was saved meanwhile (another tab or person). Nothing was overwritten.</span>`; return; }
        await db.saveDataset(`week${n}`, { season: S.week?.season || new Date().getFullYear(), week: n, built: new Date().toISOString(), source: String(source).slice(0, 80),
          tiebreakerText: info.tiebreakerText, games, picks: {}, shadow: null, research: null });
        if (make) await makeCurrent(n);
        else out.innerHTML = `✅ Saved week ${n} (${games.length} games). When week ${cur} is done, drop the sheet again to make week ${n} the current week.`;
      } catch (err) { out.insertAdjacentHTML('beforeend', `<p class="err">Save failed: ${esc(err.message)}</p>`); if ($('#oddsGo')) $('#oddsGo').disabled = false; }
    };
  };
  await draw();
}
async function makeCurrent(n) {
  const out = $('#oddsOut');
  const latest = await db.loadDataset('settings') || S.settings || {};
  S.settings = { ...latest, currentWeek: n }; await db.saveDataset('settings', S.settings);
  out.innerHTML = `✅ Week ${n} is now the current week. Everyone switches over on their next refresh. Reloading this page…`;
  setTimeout(() => location.reload(), 2500);
}

async function uploadTotals(files) {
  const out = $('#totalsOut'); out.innerHTML = 'Reading…';
  if (files.length !== 1) { out.innerHTML = 'Drop one totals workbook at a time.'; return; }
  const probs = fileProblems(files); if (probs.length) { out.innerHTML = probs.map(esc).join('<br>'); return; }
  try {
    const { members, fileErrors, errors } = parseTotalsRows(await sheetRows(files[0]), files[0].name);
    if (fileErrors.length) { out.innerHTML = fileErrors.map(x => `<div class="err">${esc(x)}</div>`).join(''); return; }
    const latest = await db.loadDataset('league') || S.league || {};
    const d = diffTotals(latest.members, members);
    const list = (h, xs, cls = '') => xs.length ? `<h4 style="margin:10px 0 4px">${h}</h4><div class="${cls}">${xs.slice(0, 40).map(esc).join('<br>')}${xs.length > 40 ? `<br>…and ${xs.length - 40} more` : ''}</div>` : '';
    if (d.unchanged && !errors.length) { out.innerHTML = `${pill('same', 'already loaded')} This workbook matches the current standings (${members.length} entries). Nothing to save.`; return; }
    out.innerHTML = `<div class="upl-sum">${pill('new', members.length + ' entries')} ${d.filledWeeks.length ? pill('changed', 'new scores: week ' + d.filledWeeks.join(', ')) : ''} ${d.corrections.length ? pill('bad', d.corrections.length + ' past scores changed') : ''} ${d.bowls ? pill('changed', `bowl points for ${d.bowls}`) : ''} ${errors.length ? pill('bad', errors.length + ' problems') : ''}</div>
      ${list('Problems (these cells are left blank)', errors, 'err')}
      ${list('Past scores that would change (double-check these)', d.corrections)}
      ${list('New entries', d.added)}${list('Entries missing from this file (would be removed)', d.removed, 'err')}
      ${d.removed.length || d.corrections.length ? `<label style="display:flex;gap:8px;margin-top:10px"><input type="checkbox" id="totAck"> I've checked the changes above and want to save them</label>` : ''}
      <button class="btn gold" id="totGo" style="margin-top:10px">Save standings</button> <button class="btn ghost" id="totNo" style="margin-top:10px">Cancel</button>`;
    $('#totNo').onclick = () => { out.innerHTML = 'Cancelled. Nothing was saved.'; };
    $('#totGo').onclick = async () => {
      if ($('#totAck') && !$('#totAck').checked) { alert('Please tick the box to confirm the flagged changes.'); return; }
      $('#totGo').disabled = true;
      try {
        const fresh = await db.loadDataset('league') || {};
        const through = Math.max(0, ...members.map(m => m.weeks.reduce((w, v, i) => v != null ? i + 1 : w, 0)));
        S.league = { ...fresh, members, through, built: new Date().toISOString() };
        await db.saveDataset('league', S.league);
        out.innerHTML = `✅ Saved standings for ${members.length} entries (through week ${through}).`;
      } catch (err) { out.innerHTML = `<span class="err">Save failed: ${esc(err.message)}</span>`; }
    };
  } catch (err) { out.innerHTML = `<span class="err">Couldn't read that file: ${esc(err.message)}</span>`; }
}
