// Help content. Plain data so it's easy to edit: each topic has a title, keywords for search,
// and HTML body (trusted, written here, never user input).
export const HELP = [
  { group: 'Getting started', topics: [
    { id: 'what', title: 'What is this?', keys: 'about overview pool dashboard', body: `
      <p>This is the Smelley family's private dashboard for the A80 football pool. It shows everyone's picks with live scores graded against the pool's printed spreads, the league standings, head-to-head records, win odds and what-ifs for the week, how the family stacks up against the whole league, and a family chat with a resident commentator. It also has <b>past seasons rebuilt pick by pick</b> (2024 and 2025 complete, 2023 partial), and a <b>scouting report</b> on everyone in the league: tap any name. It all fits the family motto, <i>Nullum praesidium securum est</i>: no lead is safe.</p>
      <p>Only family members can sign in, and everything behind the login (picks, standings, history, scouting reports, chat) is private to the family.</p>` },
    { id: 'signin', title: 'Signing in', keys: 'login log in sign in email password forgot link magic', body: `
      <p>Use the email address Tarun added for you. There are two ways in:</p>
      <ul><li><b>Email + password</b>, if you've set a password.</li>
      <li><b>Email me a sign-in link</b>: type your email, tap the link under the button, then open the email on the same device and tap the link. It signs you straight in. No password needed.</li></ul>
      <p>You stay signed in on that device until you sign out.</p>` },
    { id: 'password', title: 'Setting or changing your password', keys: 'password change set new reset forgot forgotten account menu sign out', body: `
      <p>Once signed in, tap your name in the top-right corner. That menu has <b>Set or change password</b> (at least 8 characters) and <b>Sign out</b>.</p>
      <p>A password is optional: you can always use the emailed sign-in link instead. Forgot it? Tap <b>Forgot password?</b> on the sign-in page.</p>` },
    { id: 'phone', title: 'Put it on your phone’s home screen', keys: 'iphone android app icon home screen install', body: `
      <p><b>iPhone (Safari):</b> open the site, tap the Share button (square with an arrow), then <b>Add to Home Screen</b>.</p>
      <p><b>Android (Chrome or Firefox):</b> open the site, tap the ⋮ menu, then <b>Add to Home screen</b> (or <b>Install</b>).</p>
      <p>It then opens like an app, with the crest as its icon. <b>On iPhone, sign in once more inside the Home Screen app</b> (it keeps its own sign-in, separate from Safari): tap <b>Email me a sign-in link or code</b> and type the 6-digit code from the email, or use your password.</p>` },
    { id: 'notifications', title: 'Phone notifications', keys: 'notifications notify alerts push buzz phone android iphone ipad ios chrome firefox safari home screen mentions follow bell quiet hours mute', body: `
      <p>The dashboard can buzz your phone: <b>Android</b> (Chrome works best: install the app from Chrome; Firefox delivers notifications but opens taps in the regular browser), <b>iPhone and iPad</b> (iOS 16.4 or newer, from the Home Screen app) and computers.</p>
      <p><b>iPhone:</b> Apple only allows notifications from the Home Screen app. In Safari tap <b>Share → Add to Home Screen</b>, open <b>Smelley Pool</b> from the Home Screen, sign in there with the emailed 6-digit code (or your password), then follow the steps below. The Notifications screen walks you through it.</p>
      <p><b>Turn it on:</b> tap your name (top right) → <b>🔔 Notifications</b> → <b>Turn on notifications</b>, and allow it when the browser asks. Then tap <b>Send me a test</b>. Do this on each phone or computer you want buzzed.</p>
      <p><b>Choose what you get</b> on the same screen (it starts with the quiet choices):</p>
      <ul><li><b>Smack Talk:</b> off, only when someone @mentions or replies to you, or every message.</li>
      <li><b>The Commentator:</b> off, only when it asks or answers you, plus the weekend preview and weekly recap, or every post.</li>
      <li><b>My picks:</b> the final result of each pick, cover flips in the second half, late sweats in the last 6 minutes. If a game you picked is postponed or canceled, you always get an alert so you can swap it.</li>
      <li><b>Games I follow:</b> open any game and tap <b>🔕 Follow this game</b>; choose final score only, cover changes, or every score.</li>
      <li><b>The family race:</b> your week's total when your last game ends, and when the family lead changes hands.</li>
      <li><b>How much:</b> an hourly limit, quiet hours (alerts then are skipped), and hiding details on the lock screen.</li></ul>
      <p>Game alerts for the same game replace each other instead of piling up, and chat collapses into one "new messages" notification. Tapping a notification opens the right screen: chat opens Smack Talk, a game alert opens that game's card. These come from the dashboard's server, so they work even when Tarun's PC is off (the Commentator's own posts still need it).</p>
      <p><b>Not getting them?</b> Android: check the browser is allowed to notify (Settings → Apps → Chrome or Firefox → Notifications) and that battery saver isn't blocking it. iPhone: Settings → Notifications → Smelley Pool, and check Focus or Do Not Disturb isn't on. Then try the test button again.</p>` },
    { id: 'getting-around', title: 'Getting around (tabs, arrows, cards)', keys: 'navigation tabs arrows scroll swipe menu cards tap mobile phone', body: `
      <ul><li>The tabs run across the top: <b>Game Day, Standings, Head to Head, Pick Lab, Smack Talk, History, Help</b> (plus <b>Upload</b> for Tarun). On a phone they don't all fit: swipe the tab bar, or tap the <b>‹ ›</b> arrows that appear at its edges when more tabs are hidden that way.</li>
      <li>Almost everything opens a <b>card</b> with more detail: family cards, games, standings rows, head-to-head squares, what-ifs, charts, even the crest. On a phone, cards slide up from the bottom. Close with ×, by tapping outside, with the Esc key, or with your phone's back gesture or button.</li>
      <li>Everything refreshes on its own: live scores about every minute while games are live (every few minutes otherwise), newly uploaded picks and standings within about 3 minutes, and the chat instantly. Pull down (phone) or reload to refresh right away; you stay on the tab you're on.</li>
      <li>Right after the app opens, the win odds take a few seconds to work out: the race card and family cards say <b>Calculating…</b> until they're ready, and you can keep tapping around meanwhile.</li>
      <li>Game Day, Bowls, Standings, Head to Head and the Pick Lab each start with a short <b>ℹ️ How to read…</b> panel. It's open the first time you visit that screen and folded after that; tap its heading to open or close it.</li></ul>` },
  ]},
  { group: 'Sign-in trouble', topics: [
    { id: 'theme', title: 'Light or dark mode', keys: 'dark mode light mode theme night colors brightness sun moon', body: `
      <p>Tap the <b>🌙 / ☀️</b> button at the top right, next to your name, to switch between light and dark. It's also in the menu under your name.</p>
      <p>Until you choose, the dashboard follows your phone or computer's own light/dark setting. Your choice is remembered on that device; to go back to following the device, pick <b>Match my device's light/dark</b> from the menu under your name.</p>` },
    { id: 'noemail', title: 'The sign-in or reset email never arrived', keys: 'email not received spam junk missing link', body: `
      <ul><li>Check your spam or junk folder, and the Promotions tab in Gmail. It comes from Supabase, the service that runs the logins.</li>
      <li>Wait a few minutes. The free email service sends only a handful of emails per hour for the whole family, so a busy moment can delay it.</li>
      <li>Make sure you typed the same email Tarun added for you.</li>
      <li>Still nothing? Ask Tarun, who can set a starting password for you so no email is needed.</li></ul>` },
    { id: 'expired', title: '"Link expired" or the link opens a blank page', keys: 'expired invalid link blank otp token', body: `
      <p>Sign-in and reset links work once, for a limited time. If you tap an old link, or tap it twice, it won't work. Go back to the sign-in page and request a fresh one.</p>
      <p>Open the link on the <b>same device and browser</b> where you want to be signed in.</p>` },
    { id: 'notlist', title: '"That email isn’t on the family list"', keys: 'not on family list not allowed signup invite', body: `
      <p>The dashboard is invite-only, and that email hasn't been added. Maybe you have a second address? Ask Tarun to add the email you want to use. Nobody can sign themselves up.</p>` },
    { id: 'wrongpw', title: '"Wrong email or password"', keys: 'wrong password invalid credentials', body: `
      <p>Double-check the email for typos. If you've forgotten your password, tap <b>Forgot password?</b> to get a reset link, or tap <b>Email me a sign-in link</b> to skip the password entirely.</p>` },
    { id: 'toomany', title: '"Too many emails just now"', keys: 'rate limit too many emails', body: `
      <p>The free email service has an hourly limit. Wait a little while and try again, or sign in with your password if you have one.</p>` },
    { id: 'stuck', title: 'The page looks stuck, blank or out of date', keys: 'blank stuck loading refresh cache old update', body: `
      <ul><li>Pull down to refresh (phone), or press <b>Ctrl+F5</b> or <b>Cmd+Shift+R</b> (computer). After an update to the site, one refresh picks up the new version. If the dashboard has been open a while, a bar at the bottom says when a new version is ready; tap <b>Reload</b>.</li>
      <li>Still stuck? Sign out from the menu under your name and sign back in.</li>
      <li>"Couldn't load pool data" usually means a weak connection; try again in a minute.</li></ul>` },
  ]},
  { group: 'The tabs', topics: [
    { id: 'gameday', title: 'Game Day', keys: 'game day scoreboard pips banked live max expected slate lead watch win week league', body: `
      <p><b>Family scoreboard:</b> one card per person for this week. Tap a card for that person's full week.</p>
      <ul><li><b>pts banked</b>: points already won from finished games.</li>
      <li><b>Live +N</b>: points currently covering in games being played right now. Not locked in yet!</li>
      <li><b>Max</b>: the most you can still finish with (banked plus every pick not yet lost).</li>
      <li><b>Exp</b>: expected points, a best guess that blends each pick's chance of covering.</li>
      <li><b>🏆 Win week</b>: chance to win the family this week (once two or more family cards are loaded). Until then, <b>⚔️ Beats shadow</b> shows the head-to-head against Tarun's unofficial shadow card.</li>
      <li><b>🏟️ League</b>: likely rank among all league entries this week, and the chance of a top-10 week.</li>
      <li>The <b>row of numbered boxes</b> is your picks by confidence, 10 down to 1: solid green won, green outline winning right now, orange losing right now, crossed out lost, grey not started. See <b>Reading a family card</b> for the full legend.</li></ul>
      <p><b>Lead Watch</b> shows games in progress where a family pick is on the line, and whether each person is covering and by how much. "Not safe" means the cushion is less than a touchdown. Before games start, it shows what's kicking off next.</p>
      <p><b>The slate</b> lists every game on this week's sheet. Use the filters (Family picks, All, Live, NFL, College, Final). Tap any game for its card.</p>` },
    { id: 'family-card', title: 'Reading a family card (colors, crossed-out numbers)', keys: 'family card scoreboard colors color boxes numbers crossed out strikethrough green orange red grey outline pips legend banked live max exp win week league season T- shadow stripe', body: `
      <p>Each person's card on Game Day has ten small boxes: their picks in confidence order, <b>10 on the left down to 1 on the right</b>. The number in a box is the points riding on that pick; the color shows where it stands right now.</p>
      <div class="pips" style="max-width:360px;margin:8px 0 4px"><span class="pip lost">10</span><span class="pip won">9</span><span class="pip won">8</span><span class="pip">7</span><span class="pip losing">6</span><span class="pip won">5</span><span class="pip won">4</span><span class="pip lost">3</span><span class="pip">2</span><span class="pip winning">1</span></div>
      <ul><li><span class="pip won" style="display:inline-grid;width:26px;height:20px;vertical-align:middle">9</span> <b>Solid green: won.</b> The game is over and the pick covered; those points are banked.</li>
      <li><span class="pip lost" style="display:inline-grid;width:26px;height:20px;vertical-align:middle">10</span> <b>Red, crossed out: lost.</b> The game is over and the pick didn't cover.</li>
      <li><span class="pip winning" style="display:inline-grid;width:26px;height:20px;vertical-align:middle">1</span> <b>Green outline: covering right now.</b> Game in progress, currently on the right side of the spread.</li>
      <li><span class="pip losing" style="display:inline-grid;width:26px;height:20px;vertical-align:middle">6</span> <b>Orange outline: not covering right now.</b> Game in progress, currently on the wrong side.</li>
      <li><span class="pip" style="display:inline-grid;width:26px;height:20px;vertical-align:middle">7</span> <b>Plain grey: not started yet.</b></li></ul>
      <p>Outlined boxes can still change until the final whistle; solid and crossed-out ones are settled.</p>
      <p><b>The numbers under the name:</b></p>
      <ul><li><b>pts banked</b>: points already won from finished games (the solid green boxes).</li>
      <li><b>Live +N</b>: points on games in progress that are covering right now (the green outlines). They'd be added if the games ended this minute.</li>
      <li><b>Max</b>: the most they can still reach: banked plus every pick not yet lost.</li>
      <li><b>Exp</b>: the expected final score: banked plus each open pick's points times its chance to cover (from live scores and betting lines).</li>
      <li><b>🏆 Win week</b>: the chance of the top score in the family this week, from 5,000 simulated finishes of the weekend.</li>
      <li><b>🏟️ League: about #N this week · top-10 X%</b>: where they're likely to finish this week among all the league's entries, and the chance of a top-10 week.</li>
      <li><b>Season T-9 of 113 · 96 pts</b>: the official season standing so far ("T-" means tied), from the commissioner's weekly totals.</li></ul>
      <p><b>The colored stripe</b> down the left edge (and the circle color) is that person's color. <b>Tarun's shadow card</b> ("Shadow · Unofficial") is a practice card that isn't entered in the pool, so it has no family win odds or season line. <b>Tap any card</b> for the full list: every pick with its team, live status and chance to cover.</p>` },
    { id: 'reading-games', title: 'Reading a game row', keys: 'spread home number pool # chips hook cover bar', body: `
      <ul><li>The <b>favorite</b> is on the left with the minus spread; the <b>underdog</b> is on the right with the plus spread.</li>
      <li><b>HOME</b> marks the home team (the sheet prints home teams in CAPITALS).</li>
      <li><b>#</b> is the pool number you write on your pick sheet.</li>
      <li>The <b>little colored chips</b> under a team show who in the family picked that side, with how many confidence points. A dashed chip is Tarun's unofficial shadow card.</li>
      <li>The <b>thin bar</b> under a live score is the favorite's chance to cover right now.</li>
      <li>A team name turns <b>green</b> when that side is covering.</li>
      <li><b>DECIDED BY THE HOOK</b> means the game finished exactly half a point from the spread.</li></ul>` },
    { id: 'called-off', title: 'Postponed or canceled games (weather, hurricanes)', keys: 'postponed canceled cancelled called off hurricane weather storm swap replacement void', body: `
      <p>When ESPN lists a game as <b>postponed</b> or <b>canceled</b>, the dashboard picks it up within a minute or two: the game shows <b>POSTPONED</b> or <b>CANCELED</b> instead of a score, and picks on it show "swap it" with no points. Anyone with a pick on it gets a phone alert (if notifications are on).</p>
      <p>The league allows a <b>swap</b>: send the commissioner a replacement game. Once the swap is loaded, it's graded like any other pick. Until then the pick doesn't count, and it's left out of everyone's maximum and the win odds.</p>` },
    { id: 'bowls', title: 'The bowl pool (Bowls tab)', keys: 'bowl bowls pool playoff cfp college bowl season points game number deadline ladder bracket guru season tiebreaker liberty amended lines entry form', body: `
      <p>From mid-December to the national championship the league runs a <b>bowl pool</b> alongside the weekly pool, and the <b>Bowls</b> tab appears for it.</p>
      <ul><li><b>The rules:</b> pick a side in every bowl game against the commissioner's bowl spread. <b>Each game is worth its number in points</b>: game #1 is worth 1, the title game the most. Nothing gets ranked, and every spread ends in ½, so there are no pushes. The tiebreaker is total points in the game the sheet names.</li>
      <li><b>Deadlines:</b> picks go in by stages (most games first, the later playoff games once their lines are emailed). <b>A pick also has to be in before that game's scheduled kickoff</b>, or the game counts as a loss. <b>Picks due</b> shows the stages and where everyone in the family stands.</li>
      <li><b>The family bowl scoreboard:</b> points banked, points lost (including games played without a pick), the most anyone can still reach, and the expected total. Once the commissioner's bowl matrix is in, it shows each person's rank among all the bowl entries and their chance to win or finish top 10. Tap anyone for all their bowl picks.</li>
      <li><b>The ladder:</b> one row per person, one block per game, and <b>the wider the block, the more it's worth</b>. Green covered, light red lost, striped red no pick in time, grey still to play, outlined not picked yet. It shows at a glance that the early games are worth little and the playoff games a lot.</li>
      <li><b>Bowl Watch</b> and <b>the bowl slate</b> work like Lead Watch and the slate on Game Day: points badge, the bowl sheet's line, today's market line, live scores and who's on which side. Filters: up next, live, final, family splits, playoff, your own picks.</li>
      <li><b>Playoff path:</b> the College Football Playoff games in a bracket. The later games show "TBD" until the commissioner emails their lines.</li>
      <li><b>Weeks + bowls = the season:</b> the league's season standings (Guru Season) add bowl points to weekly points, and the bowl pool is worth about as much as a whole regular season. Standings shows a <b>Bowls</b> column; until the commissioner's bowl results are loaded it's marked <b>Bowls*</b> and is <b>provisional</b> (it compares the family only and doesn't change anyone's rank). After that, Standings adds a <b>Season</b> column and a <b>Weeks + bowls</b> sort.</li></ul>
      <p><b>One game, two pools.</b> Some bowls are on the weekly sheet too, sometimes with a different spread or even a different favorite. Each pool is graded against its own line, so the same final score can win a pick in one and lose it in the other. A game card shows both when that happens.</p>
      <p>The <b>Pick Lab</b> has a bowl section while picks are still being made: where the market has moved away from the bowl sheet (the better side to take at the sheet's line), where the family splits, and family picks against most of the league.</p>` },
    { id: 'standings', title: 'Standings', keys: 'standings league rank tie T- back pctl percentile sort games left this week season charts race family cup best ball family vs league around the league storylines movers climbers lead changes', body: `
      <p>The whole league's season totals, straight from the commissioner's weekly workbook. Switch between <b>Family only</b> and <b>Whole league</b>, or search a name. Tap a row for that person's card with their week-by-week scores and ranks.</p>
      <ul><li><b>T-9</b> means tied for 9th.</li>
      <li>The current week's column shows <b>live</b> points (marked *) for anyone whose picks are loaded. Official scores replace them when the commissioner posts totals.</li>
      <li><b>Sort by</b>: <b>Season</b> (the standings), <b>This week</b> (most points so far this week), <b>Games left</b> (most picks still to play this week, then the most points riding on them), or <b>Season + this week</b> (where everyone would stand if the week ended now). You can also tap the W, Left or Total (Weeks, during the bowls) column headings. The # column always shows the season rank, and entries whose picks aren't loaded go to the bottom of the weekly sorts. Your choice is remembered on your device.</li>
      <li><b>Left</b> (during the week): games still to play · confidence points riding on them. "3 · 17" means 3 games and 17 points still in play.</li>
      <li><b>Back</b>: points behind the league leader. <b>Pctl</b>: percentile (90 = better than 90% of the league). On a phone, the week-by-week and percentile columns are hidden to fit the screen; tap a row to see them.</li>
      <li>The <b>shadow card</b> row (striped) is Tarun's unofficial experiment. It isn't ranked.</li>
      <li>On a phone, tap the <b>#</b>, <b>Back</b>, <b>Pctl</b> or <b>Bowls*</b> heading and its meaning shows under the table.</li>
      <li><b>Bowl points</b> (mid-December on): the <b>Bowls</b> column shows bowl pool points. While only some bowl picks are loaded (usually just the family's) it reads <b>Bowls*</b> and is <b>provisional</b>: it doesn't change anyone's rank, because everyone else would count as 0. Once the commissioner's bowl results (or most of the league's bowl picks) are loaded, a <b>Season</b> column (weeks + bowls, the league's Guru Season total) and a <b>Weeks + bowls</b> sort appear.</li></ul>
      <p><b>Around the league</b>, right under the table, tells the season's story from the official scores: who leads and since when, every lead change, the latest week's top scores, the best single week of the season, the biggest climbers and drops, and each family member's rank movement (▲▼ since last week). Tap a name for their scouting report.</p>
      <p>Below that:</p>
      <ul><li><b>Every weekly score in the league</b>: each dot is one entry's week; the family is in color. Tap for week-by-week details.</li>
      <li><b>The race</b>: cumulative points against the league median and the 10th-place line.</li>
      <li><b>Season totals</b>: where each of us sits in the league's spread of scores.</li>
      <li><b>The Family Cup</b>: the family's season order with medals and weekly family wins. Tarun's shadow card appears at the bottom, clearly marked unofficial, and it's compared only on the weeks it has played.</li>
      <li><b>Family vs the league</b>: the family's average against everyone else's, week by week, plus <b>"Team Smelley" best-ball</b>: the family's best score each week added up as if it were one entry, and where that would rank.</li></ul>` },
    { id: 'h2h', title: 'Head to Head', keys: 'head to head matrix record swing grid rivalry all-time all time past seasons decides', body: `
      <p>The grid shows each pair's week-by-week record: read across a row, so "3–0" means that row's person outscored that column's person in 3 weeks. Green means the row leads, red means they trail. On a phone, the columns show avatars only so the whole grid fits.</p>
      <p>The buttons above the grid switch between <b>This season</b>, each past season, and <b>All-time</b> (every season on file plus this one). Tap a <b>name</b> to open that person's card.</p>
      <p>Tap a <b>record</b> for the <b>rivalry card</b>:</p>
      <ul><li>season totals, this season's and the all-time record, and the chance each outscores the other this week (from the simulation);</li>
      <li><b>What decides it this week</b>: only the games where their picks differ, with how many points each result swings between them. Games already over are summed up in one line;</li>
      <li>the all-time record season by season, and each one's biggest win over the other;</li>
      <li><b>How they pick</b>: their usual rates of underdogs, home teams, NFL games and big favorites side by side (habits, not a forecast);</li>
      <li>the running gap in season points, and the week-by-week scores.</li></ul>
      <p>The last row is Tarun's shadow card, compared only on the weeks it has played. <b>Swing games</b> are this week's games where the family is on opposite sides: the ones that decide bragging rights.</p>` },
    { id: 'lab', title: 'Pick Lab', keys: 'pick lab insights style consensus model race simulation what-if what if win odds chance league versus', body: `
      <p><b>This week's race</b> plays the rest of the week out 5,000 times, using every game's chance to cover (live during games). It shows each person's chance to win the family this week, expected score and likely range. With only one family card loaded, it's head to head against Tarun's shadow card.</p>
      <p><b>What-ifs that matter most</b> are the unfinished games that move those chances the most: "If Georgia covers, Jamie's chance goes from 32% to 53%." Think of them as a rooting guide. Tap one to open the game.</p>
      <p><b>Versus the league</b> ranks each of us among all the league's entries: likely rank this week, chance of a top-10 week, chance of a top-quarter week, and where the season ranking is headed after this week. <b>The family vs the league</b> pits the family's average against everyone else's, with its own what-ifs.</p>
      <p><b>Storylines</b>: boldest pick, loneliest pick, family consensus, what the model likes and doesn't, plus three drawn from history and the league:</p>
      <ul><li><b>Off-script</b>: someone picking very differently from their usual (say, twice their normal share of underdogs).</li>
      <li><b>For the record</b>: a 10-point pick next to that person's two-season record with 10s. Trivia, not a forecast.</li>
      <li><b>Against the crowd</b>: a family pick that most of the league's cards went the other way on, with how picks like that have done.</li></ul>
      <p><b>Pick styles</b> show this week's underdogs, home teams, NFL games and big favorites as a bar, with a gold tick at that person's usual rate over past seasons. "More/fewer than usual" flags a big departure.</p>
      <p><b>Why "usual" and not "hot streak"?</b> Across three seasons of this pool (2023–2025), how someone <i>picks</i> barely changes from year to year (underdog share correlates 0.85–0.87 from one season to the next), but how they <i>scored</i> doesn't carry over at all (weekly average 0.02–0.04, cover rate 0.04–0.09, 10s about 0). So the Lab treats style as real and past results as trivia, and the Commentator does too.</p>
      <p>The <b>consensus board</b> of every game with a family pick, and <b>the shadow card</b>, round it out.</p>` },
    { id: 'talk', title: 'Smack Talk', keys: 'chat smack talk message reactions emoji mention tag delete', body: `
      <ul><li>Type a message and press <b>Enter</b> (Shift+Enter for a new line), or tap Send (the gold ➤ on a phone). On a phone the chat fills the screen and stays above the keyboard.</li>
      <li>Type <b>@</b> to mention someone: a menu pops up with the family and the Commentator. <b>@all</b> reaches everyone at once (and the Commentator, which will chime in). Keep typing to narrow it down, then tap a name or press Enter or Tab. Mentions are highlighted, and yours get a gold outline.</li>
      <li><b>Game tag:</b> tap the 🏈 chip to attach a game. Tapping the tag on a message opens that game's card.</li>
      <li><b>Reactions:</b> tap <b>＋🙂</b> under any message, or on a pick in a card, to react. Tap your reaction again to remove it.</li>
      <li>You can delete your own messages (the "delete" link next to your name).</li>
      <li><b>New messages:</b> when someone posts while you're on another tab, Smack Talk gets a gold badge with the count (and a quick pulse), and the browser tab title shows it too, like "(3) Smelley Pool". If someone <b>@mentions you</b>, the badge turns rust-red with an "@". On a phone, if Smack Talk is scrolled out of view, the tab-bar arrow pointing to it gets a gold dot. Opening Smack Talk clears it. Each device keeps its own track of what you've read.</li>
      <li><b>Ask the Commentator</b>: tag <b>@Commentator</b> with a question. Blinking dots appear while it works, and the answer usually lands within half a minute. Untagged messages don't get an answer.</li></ul>` },
    { id: 'history', title: 'History (past seasons)', keys: 'history 2024 2025 last year past seasons archive champions week by week bowls lessons all seasons year over year held up flipped', body: `
      <p>The <b>History</b> tab rebuilds past seasons pick by pick from the commissioner's files, with every game graded against the final score. Seasons on file: 2025 and 2024, complete; about 98–99% of rebuilt cards match the official weekly scores exactly, and the official scores always win. <b>2023 is partial</b>: the files stop after week 18, so week 19 and the final result are missing; only some weeks have official scores (the rest are rebuilt and checked against the season totals); and some bowl results come from ESPN rather than the commissioner. Everything from 2023 is marked with an asterisk (*) and a note, and the Commentator says so when it uses 2023.)</p>
      <p>Use the season buttons at the top to switch years, or pick <b>All seasons</b>.</p>
      <ul><li><b>Champions</b> for the season, weeks 1–19 and the bowl pool.</li>
      <li><b>The family vs the league</b>: weeks the family beat the league average, and "Team Smelley" best-ball.</li>
      <li><b>The family's season</b>: finish, points, average, best week, weekly top-4 finishes, bowl rank and cover rate. Tap a name for the full scouting report.</li>
      <li><b>What worked league-wide</b>: patterns across every card in the league. ★ marks the ones big enough to be real rather than luck.</li>
      <li><b>All seasons</b>: champions by year, each family member's finish every season with their combined cover rate, 10s, underdog share and ordering, and <b>Did the lessons hold up?</b>, which checks each league-wide pattern year over year. A pattern that points the same way every year is marked ★ Held up. One that clearly reversed is marked ↔ Flipped (going against the crowd and taking home teams both worked in 2023 and 2025, then ran the other way in 2024), and one that showed up in only one season is marked ½ One year only. Scouting reports only quote the ones that held up.</li>
      <li><b>Week by week</b>: pick any week to see how the family scored and ranked, the league's top 4, and every game the family picked with the final score and who covered.</li></ul>` },
    { id: 'scouting', title: 'Scouting reports (tap any name)', keys: 'scouting report profile player name tap analysis trends quirks neighborhood strategy', body: `
      <p>Tap anyone's name (in Standings, History, or inside another report) to see how they pick:</p>
      <ul><li><b>The headline numbers</b>: this season's rank, last season's finish, weekly average, and a <b>season by season</b> table when they've played more than one year; cover rate, bowl rank, and how many points a week their confidence ordering adds or costs.</li>
      <li><b>What stands out</b> (from every season combined): only the habits that are clearly unusual compared with the rest of the league.</li>
      <li><b>How they pick</b>: underdogs, home teams, NFL, big favorites, big underdogs and contrarian picks, each against a gold tick for the league's typical rate, with how those picks did.</li>
      <li><b>By confidence</b>: how their high, middle and low confidence picks (and their 10s) covered.</li>
      <li><b>The neighborhood</b>: the players ranked just ahead of and behind them this season, with each one's finish in every past season, and <b>what separates them</b>, including whether that difference actually paid off league-wide or is just style.</li></ul>
      <p>Pick habits pool every season on file (about 520 picks per person across 2023–2025). The week-by-week chart has a button for each season. Useful for thinking about strategy, not guarantees.</p>` },
    { id: 'cards', title: 'Pop-up cards', keys: 'card popup modal tap click details gauge what it means news injuries headlines line movement', body: `
      <p>A <b>game card</b> has the live score, a gauge showing which side is covering (and by how much), the live chance of covering, the last play, the pool line next to the current market line and the model's cover chances, who in the family is on each side, <b>What it means for the race</b> (how that game moves the family race, the league race and the family-vs-league battle), and <b>News &amp; injuries</b>: each team's latest ESPN headlines (tap to read on ESPN), the NFL injury report (players out, doubtful or questionable; colleges don't publish one), and how far the betting line has moved since the commissioner's sheet. A big move usually means news: an injury, a suspension, the weather.</p>
      <p>A <b>person card</b> has their week (banked, max, expected), season total and percentile, a weekly chart against the league average, and every pick with its live status and chance to cover.</p>` },
  ]},
  { group: 'The numbers', topics: [
    { id: 'model', title: 'How cover chances are calculated', keys: 'model probability cover chance market draftkings juice vig line movement no market line key numbers', body: `
      <p>For every game on the sheet (NFL, Thursday and Friday college, and Saturday), the model:</p>
      <ol><li>takes the current DraftKings line and price from ESPN, and removes the sportsbook's built-in cut ("juice") to get the market's fair view;</li>
      <li>prices the pool's printed spread against it, giving extra weight to football's common margins (3, 7, 10, 14…).</li></ol>
      <p>It recalculates on every refresh, so it always uses the latest line; nothing is worked out ahead of time and left to go stale. The pool's spreads are fixed when the sheet is printed while the market keeps moving, and that gap is what shows up in the numbers: game details and the Pick Lab's consensus board show the market line now and how far it has moved since the sheet.</p>
      <p>If ESPN has no DraftKings line for a game yet (common early in the week, and for some small college games), it says <b>no market line yet</b> and treats the game as a coin flip.</p>
      <p>Once a game kicks off, its pregame line is frozen and the live score takes over. It isn't a crystal ball: even its favorite picks are only about 53–55% to cover.</p>` },
    { id: 'sim', title: 'Win odds, rankings and what-ifs', keys: 'simulation simulated 5000 projected field model league odds rank top 10 top quarter', body: `
      <p>Every refresh, the dashboard plays the rest of the week out 5,000 times with those cover chances (finished games are fixed; postponed or canceled games count for nothing until a swap is loaded). It runs in the background, so the screen stays responsive while it works. From that come each person's family win odds, head-to-head odds, likely score range, league rank and top-10 chances, and the what-ifs.</p>
      <p><b>League entries whose picks aren't uploaded</b>, and <b>family members whose picks aren't in yet</b> (marked "projected"), are simulated as an average league entry. That isn't laziness: across three seasons, a player's scores in one stretch said essentially nothing about the next (season-to-season averages correlate 0.02–0.04; a season's first half vs its second half, −0.12 to 0.04). As pick sheets are uploaded, real picks replace those guesses and everything sharpens.</p>` },
    { id: 'numbers', title: 'Where the data comes from', keys: 'data espn scores update frequency live delay time zone', body: `
      <ul><li><b>Scores and lines</b> come from ESPN's public scoreboard and refresh about every minute while games are live. They can lag a TV broadcast by 30 seconds or so.</li>
      <li><b>Times</b> are shown in Eastern Time.</li>
      <li><b>Picks and standings</b> are uploaded by Tarun from the commissioner's sheets. The league's official scores always win if anything disagrees.</li>
      <li><b>Past seasons</b> are rebuilt from the commissioner's odds sheets and pick matrices, with every game graded against ESPN's final score. About 98–99% of rebuilt weekly cards match the official scores exactly; where they differ, the official score is used.</li>
      <li><b>Chances, odds and rankings</b> are estimates, for fun, not guarantees.</li></ul>` },
  ]},
  { group: 'The Commentator', topics: [
    { id: 'commentator', title: 'Who is 🎙️ The Commentator?', keys: 'commentator bot ai claude color commentary', body: `
      <p>The Commentator is a chat bot powered by Claude (an AI) that posts cheeky color commentary in Smack Talk. It chimes in when:</p>
      <ul><li>a cover flips during a game, or a late game is within a score of the number ("no lead is safe");</li>
      <li>a game with family money on it goes final, especially bad beats by the half-point hook;</li>
      <li>someone takes the family lead for the week;</li>
      <li>a live game swings a storyline: the family race, someone's shot at a top-10 league week, or the family against the league (these <b>what-ifs</b> come at most every 40 minutes);</li>
      <li>the first family game of the day is about to kick off (a preview of the day's biggest stakes);</li>
      <li>big pre-game news hits a family game: the line moves 2½ points or more since the sheet, or a quarterback is ruled out or doubtful (at most one of these every few hours);</li>
      <li>once in a while (at most every hour and a half) a post ends with a <b>question for someone</b> with a stake in the moment, or for the whole family. Answer right in the chat: the Commentator reacts to your reply with an emoji (tag @Commentator if you want a real answer back);</li>
      <li>a week's official scores are in: the <b>weekly recap</b> (the lead, the week's best, the movers, each of us, the family vs the league);</li>
      <li>someone tags <b>@Commentator</b>. It notices within about 10 seconds and usually answers within half a minute. Blinking dots in the chat mean it is working on it. Only tagged messages get an answer; if the dots sit there for a while, it may be offline.</li></ul>
      <p><b>Ask it anything about the pool.</b> It answers from the same live data as the dashboard: everyone's picks and live status, win odds, head-to-heads, league and season rankings, and the family against the league. Try:</p>
      <ul><li>"@Commentator how is the family doing against the league?"</li>
      <li>"@Commentator what if Georgia covers and Penn State doesn't?" (it re-runs the simulation with those results locked in)</li>
      <li>"@Commentator what does Jamie need to win the week?"</li>
      <li>"@Commentator how does Wyatt Johnson pick?" or "who in the family is best with their 10s?" (it knows past seasons too)</li>
      <li>"@Commentator how did I do in 2024 compared with 2025?" or "does going contrarian actually work?"</li>
      <li>"@Commentator how often has Shannon picked against Georgia?" or "how has the family done on Eagles games?" (it checks every pick on that team's games in both past seasons and this week)</li>
      <li>"@Commentator how often do I cover when picking the underdog?", "does Bobby do better at home or on the road?" or "what team does Jamie do best with?" (every past pick, sliced by favorite/underdog, spread size, home/road, NFL/college, confidence, day and team)</li>
      <li>Any other question the data can answer, worked out fresh: "how often does Jamie put her 8 on an underdog?", "who in the family is best on Sunday NFL games?", "what was my worst week and where did I rank?" If the data doesn't cover it (say, seasons before 2023), it says so instead of guessing.</li></ul>
      <p>It also knows each week's <b>league storylines</b> and the <b>news</b> for games with family picks (ESPN headlines, NFL injuries, line moves).</p>
      <p><b>Real-world news questions</b> ("Is Jayden Daniels playing Sunday?", "Any injury news for Georgia?") get a quick web search of major sports sites (ESPN, AP, CBS, Fox, NFL.com and a few others). It says where the news came from, and if it can't confirm something, it says so. These answers take a little longer, about 15–30 seconds. It only searches for teams and players, never anyone's name from the family or the league.</p>
      <p>If the answer isn't in the data, it says so rather than guessing.</p>
      <p>It uses everyone's correct pronouns, sticks to the actual numbers, and teases the picks, not the people. It can only read the pool and post messages; it can't change picks or scores.</p>` },
    { id: 'preview', title: 'The weekend kickoff preview', keys: 'preview weekend kickoff hype summary storylines', body: `
      <p>Once every family pick sheet and nearly all of the league's are loaded, the Commentator posts one longer hype message for the weekend: Thursday's results so far, the family race, the family consensus and the big family "civil war", the boldest and most contrarian picks, each of us against the league, the family against the league, the biggest swing games from Saturday through Monday, and the tiebreaker guesses. It posts once per week.</p>` },
    { id: 'quiet', title: 'Why is the Commentator quiet?', keys: 'quiet silent muted not posting offline', body: `
      <p>It runs on Tarun's computer, so it's silent when that computer is off or asleep. It also caps its own game commentary (a few posts an hour, a handful per game) so it won't flood the chat; questions have a separate, bigger allowance, and Tarun can mute it. If it ever misses the mark, tell Tarun.</p>` },
  ]},
  { group: 'How the pool works', topics: [
    { id: 'rules', title: 'Scoring rules', keys: 'rules scoring confidence points ten picks tiebreaker', body: `
      <ul><li>Each week you pick <b>10 sides</b> from the sheet, from 10 different games, and give each a unique confidence value from <b>10</b> (most sure) down to <b>1</b>.</li>
      <li>If your side <b>covers the printed spread</b>, you earn that many points. Otherwise zero. Best possible week: 55.</li>
      <li>Every spread ends in ½, so there are no ties (no pushes).</li>
      <li>The tiebreaker is the total points in the Monday night NFL game.</li>
      <li>Picks are graded against the sheet's printed spread, not whatever the line moves to later.</li>
      <li><b>Canceled or postponed games:</b> the league lets you swap that pick for another game; send the commissioner your replacement. Until a swap is loaded, the dashboard shows the game as <b>POSTPONED</b> or <b>CANCELED</b> and the pick earns nothing.</li></ul>` },
    { id: 'glossary', title: 'Glossary', keys: 'glossary spread cover hook juice favorite underdog backdoor push line key number best ball percentile what-if shadow', body: `
      <dl class="gloss">
        <dt>Spread</dt><dd>The points the favorite gives away. Georgia −14½ must win by 15 or more to cover; Oklahoma +14½ covers by winning, or by losing by 14 or fewer.</dd>
        <dt>Cover</dt><dd>Beating the spread. That's what scores points here, not just winning the game.</dd>
        <dt>Favorite / underdog</dt><dd>The team expected to win (minus sign) and the team expected to lose (plus sign).</dd>
        <dt>Hook</dt><dd>The extra half point, as in "−3½". Losing "by the hook" means missing by exactly half a point.</dd>
        <dt>Key numbers</dt><dd>Common winning margins in football, especially 3, 7, 10 and 14. Getting +3½ instead of +3 matters more than most half points.</dd>
        <dt>Backdoor cover</dt><dd>A late, meaningless score that flips the cover (for example, a garbage-time touchdown by the losing team).</dd>
        <dt>Juice</dt><dd>The sportsbook's fee built into a price (like −110). The pool has no juice, but juice hints where the "real" line sits.</dd>
        <dt>Confidence</dt><dd>Your 10-to-1 ranking. Big confidence on a loser hurts most.</dd>
        <dt>What-if</dt><dd>How one game's result changes a chance: "if Georgia covers, 32% becomes 53%".</dd>
        <dt>Percentile</dt><dd>Share of the league you're ahead of: 90 means better than 90% of entries.</dd>
        <dt>Best-ball</dt><dd>Taking the family's single best score each week, as if the family were one entry.</dd>
        <dt>Projected</dt><dd>Simulated as an average league entry because their picks for this week aren't loaded yet.</dd>
        <dt>Cover rate</dt><dd>The share of someone's picks that covered. Around 50% is normal; a few points either way over one season is mostly luck.</dd>
        <dt>Contrarian pick</dt><dd>A side that under 35% of the league took that week.</dd>
        <dt>Ordering edge</dt><dd>Points a week gained (or lost) from where someone puts their confidence, compared with spreading the same picks' points at random.</dd>
        <dt>Scouting report</dt><dd>The card that opens when you tap a name: how that person picks, how it has gone, what stands out, and the players ranked around them.</dd>
        <dt>Held up / Flipped</dt><dd>History's check on league-wide patterns. Held up: the same direction every season. Flipped: clearly one way one year and the other way the next, so it's luck, not a strategy.</dd>
        <dt>Shadow card</dt><dd>Tarun's unofficial, data-driven practice card, tracked for fun and not entered in the pool.</dd>
      </dl>` },
  ]},
  { group: 'Privacy & safety', topics: [
    { id: 'privacy', title: 'Who can see what', keys: 'privacy who can see private data security', body: `
      <ul><li>Only signed-in family members can see picks, standings and the chat. Someone who finds the web address sees only the sign-in page.</li>
      <li>Accounts are invite-only; nobody can sign themselves up, and sign-in links only go to emails already on the list.</li>
      <li>Everyone in the family can read every chat message. You can delete your own.</li>
      <li>Tarun can see when you last had the dashboard open, what kind of device it was on (e.g. "Android · Chrome") and which tabs you opened. Nothing about what you read, typed or tapped. It's kept for 60 days and helps us see what's being used.</li>
      <li>Past seasons and scouting reports (including other league members' names and picks) are behind the same login and never in the public code.</li>
      <li>When The Commentator writes a comment, the relevant scores, picks, past-season stats and recent chat lines are sent to Claude to write it. For news questions it searches sports sites for team and player names only.</li></ul>` },
  ]},
  { group: 'For Tarun (admin)', admin: true, topics: [
    { id: 'upload', title: 'Uploading picks and standings', keys: 'upload admin xls picks totals workbook validate duplicate bowl bowls matrix entry form amended', body: `
      <p>On the <b>Upload</b> tab, drop in pick sheets (one or several <code>.xls</code> files, including a whole-league sheet), the yearly totals workbook, or next week's odds sheet (see <b>Starting a new week</b>). Nothing is saved until you check the preview and tap <b>Save</b>.</p>
      <p><b>Bowl pool files</b> have their own box: the bowl odds sheet (<code>.doc</code>, sets up every bowl and matches it to ESPN; an amended sheet later fills in the playoff lines without touching picks), entry forms (one person's bowl picks; a later form adds games and keeps the earlier picks) and the commissioner's bowl matrix (everyone's picks, and the official winners when it has them, which then replace ESPN's scores). A pick added after its game kicked off is flagged, since the commissioner counts a late pick as a loss. In bowl season the totals workbook's <b>Bowls</b> column is read too.</p>
      <p>A <b>partial card</b> (some picks sent early, say for the Thursday game, with the rest to come) loads with a warning. Its picks track live, and the missing ones count as a coin flip in Expected and the win odds. Upload the full sheet later and it shows as "changed".</p>
      <ul><li>Each entry is marked <b>new</b>, <b>changed</b> (with exactly what changed), <b>already loaded</b> (identical, skipped) or <b>rejected</b> (with the reason).</li>
      <li>Pick checks: 10 picks, confidences 10–1, every pool number on this week's sheet, no two picks from the same game, no duplicate names, tiebreaker 0–200.</li>
      <li>Totals checks: scores 0–55, no duplicate names. Past-week score changes and entries that would disappear are flagged, and you have to tick a box to confirm them.</li>
      <li>Only Excel files up to 5 MB are accepted. Names are cleaned of stray characters and markup.</li>
      <li>Saves merge into the newest saved copy, so two uploads can't erase each other. Win odds and league projections update right after a save.</li></ul>` },
    { id: 'admin-preview', title: 'Weekend preview and weekly recap controls', keys: 'weekend preview send now queue admin recap weekly', body: `
      <p>The <b>📣 Weekend kickoff preview</b> card shows how many family and league pick sheets are loaded. The preview posts automatically once all family sheets and 90% of the league's are in, or right away with <b>Send the weekend preview now</b>. It posts once per week, needs the Commentator running, and waits while the Commentator is muted.</p>
      <p>The <b>📰 Weekly recap</b> card works the same way: the recap posts by itself when a new week's official totals are uploaded, or right away with <b>Post the week N recap now</b>. One per week.</p>` },
    { id: 'chat-archive', title: 'Clearing the chat, and archives', keys: 'clear reset chat archive delete download smack talk admin', body: `
      <p>On the Upload tab, <b>💬 Smack Talk: clear &amp; archives</b> lets you start the chat fresh. <b>Clear chat</b> doesn't delete anything: it files every current message under the archive name you give it, and the chat empties for everyone.</p>
      <ul><li><b>View</b> opens an archive read-only. <b>Download</b> saves it as a text file.</li>
      <li><b>Delete</b> removes an archive and its reactions permanently. You have to type DELETE, and it can't be undone, so download it first if there's any chance you'll want it.</li>
      <li>Only you can see archives. Family members only ever see the live chat.</li></ul>` },
    { id: 'newweek', title: 'Starting a new week (the odds sheet)', keys: 'new week odds doc sheet upload publish current week espn tiebreaker', body: `
      <p>Drop the commissioner's weekly odds sheet (<code>.doc</code>) on the <b>🗓️ Next week's odds sheet</b> card on the Upload tab. Nothing is saved until you tap <b>Publish week N</b>.</p>
      <ul><li>The preview shows the week number (from the sheet's "WEEK N" heading), the games by day and league, the pool numbers, and the tiebreaker game.</li>
      <li>Every game is matched to ESPN for live scores. The week's <b>Thursday</b> is filled in for you; if most games aren't found, the date is probably off, so change it and the games are matched again.</li>
      <li>Flagged: games ESPN doesn't have, games ESPN lists on a different day than the sheet, gaps in the pool numbers, and spreads that aren't X½. To publish anyway, tick the box to confirm.</li>
      <li><b>Make week N the current week now</b> is ticked by default. Untick it if the current week is still being played (a Monday night game); drop the sheet again later and it offers <b>Make week N the current week</b>.</li>
      <li>A week that's already set up is never overwritten from here.</li>
      <li>If the file won't read (a <code>.docx</code>, or a damaged file), open it, copy all the text, and paste it under <b>File won't read?</b></li></ul>
      <p>Cover chances come from the live market lines, so there's nothing else to prepare. After that, pick sheets and totals go through the Upload tab as usual. (The computer route, <code>tools/build-week.mjs</code>, still works and uses the same reader.)</p>` },
    { id: 'addpeople', title: 'Adding people, and running the Commentator', keys: 'invite add user commentator mute start run', body: `
      <p>Add family members by listing them in <code>users.local.json</code> and running <code>npm run users</code> (an invite email, or a starting password so no email is needed).</p>
      <p><b>The Commentator</b> runs with <code>npm run commentator</code> on the PC and is muted or unmuted with the toggle on the Upload tab. Its log is <code>commentator.log</code>. It only calls Claude when it has something to post: about 1,300 tokens per post, and nothing while idle.</p>` },
  ]},
];
