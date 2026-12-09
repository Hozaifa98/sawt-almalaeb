#!/usr/bin/env node
// Build the Arabic RTL football page from ESPN data captured in data/raw/*.json
const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = __dirname;
const RAW = path.join(ROOT, 'data', 'raw');
const DIST = path.join(ROOT, 'docs');
const TZ = 'Africa/Cairo';

// chip order is the user's: England, Spain, Champions League, CAF Champions League,
// then the rest, with Turkey and Saudi kept at the end of the row.
const LEAGUES = [
  { slug: 'eng.1',          ar: 'الدوري الإنجليزي',   country: 'إنجلترا',  short: 'إنجلترا',    order: 1, standings: true },
  { slug: 'esp.1',          ar: 'الدوري الإسباني',    country: 'إسبانيا',  short: 'إسبانيا',    order: 2, standings: true },
  { slug: 'uefa.champions', ar: 'دوري أبطال أوروبا',  country: 'أوروبا',   short: 'الأبطال',    order: 3, standings: false },
  { slug: 'caf.champions',  ar: 'دوري أبطال أفريقيا', country: 'أفريقيا',  short: 'أفريقيا',    order: 4, standings: false },
  { slug: 'ita.1',          ar: 'الدوري الإيطالي',    country: 'إيطاليا',  short: 'إيطاليا',    order: 5, standings: true },
  { slug: 'ger.1',          ar: 'الدوري الألماني',    country: 'ألمانيا',  short: 'ألمانيا',    order: 6, standings: true },
  { slug: 'fra.1',          ar: 'الدوري الفرنسي',     country: 'فرنسا',    short: 'فرنسا',      order: 7, standings: true },
  { slug: 'uefa.europa',    ar: 'الدوري الأوروبي',    country: 'أوروبا',   short: 'الأوروبي',   order: 8, standings: false },
  { slug: 'tur.1',          ar: 'الدوري التركي',      country: 'تركيا',    short: 'تركيا',      order: 9, standings: true },
  { slug: 'ksa.1',          ar: 'الدوري السعودي',     country: 'السعودية', short: 'السعودية',   order: 10, standings: true },
];

// crests that are near-black on a dark page: ESPN ships a light variant under /500-dark/
const DARK_VARIANT = new Set(['111', '367', '20024', '118']);
// crests that stay low-contrast even in the light variant: drawn on a light plate
const PLATE = new Set(['929', '22028']);

const NAMES = JSON.parse(fs.readFileSync(path.join(ROOT, 'names-ar.json'), 'utf8'));

// Arabic stand-in for a crest when ESPN has none: first two letters of the club's
// identifying word, article and a generic leading word dropped (الهلال السوداني -> هل).
function arabicMono(ar) {
  let s = String(ar || '').trim();
  s = s.replace(/^(النادي|نادي|نادى|فريق)\s+/, '');
  s = s.replace(/^ال/, '');
  return Array.from(s.replace(/\s+/g, '')).slice(0, 2).join('');
}
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const WEEKDAYS = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

const STATUS_AR = {
  STATUS_SCHEDULED: 'لم تبدأ', STATUS_IN_PROGRESS: 'مباشر', STATUS_HALFTIME: 'بين الشوطين',
  STATUS_FULL_TIME: 'انتهت', STATUS_FINAL: 'انتهت', STATUS_POSTPONED: 'مؤجلة', STATUS_CANCELED: 'ملغاة',
  STATUS_DELAYED: 'متأخرة', STATUS_RAIN_DELAY: 'تأجيل بسبب الأمطار', STATUS_SUSPENDED: 'متوقفة مؤقتاً',
  STATUS_ABANDONED: 'أُلغيت', STATUS_FORFEIT: 'انسحاب', STATUS_EXTRA_TIME: 'وقت إضافي',
  STATUS_PENALTY: 'ضربات ترجيح', STATUS_SHOOTOUT: 'ضربات ترجيح', STATUS_END_PERIOD: 'نهاية الشوط',
};

function cairoParts(iso) {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date(iso)).reduce((a, x) => (a[x.type] = x.value, a), {});
  let h = parseInt(p.hour, 10) % 24;
  const m = p.minute;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const ap = h < 12 ? 'ص' : 'م';
  return {
    dateKey: `${p.year}-${p.month}-${p.day}`,
    time: `${h12}:${m} ${ap}`,
    weekday: new Date(`${p.year}-${p.month}-${p.day}T12:00:00Z`).getUTCDay(),
    y: +p.year, mo: +p.month, d: +p.day,
  };
}

function arDate(parts) { return `${parts.d} ${MONTHS[parts.mo - 1]} ${parts.y}`; }
function arDayName(parts) { return WEEKDAYS[parts.weekday]; }

function download(url, dest) {
  return new Promise((resolve) => {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 500) return resolve(true);
    const req = https.get(url, { headers: { 'user-agent': 'Mozilla/5.0' }, timeout: 20000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve(false); }
      const tmp = dest + '.tmp';
      const out = fs.createWriteStream(tmp);
      res.pipe(out);
      out.on('finish', () => out.close(() => { fs.renameSync(tmp, dest); resolve(true); }));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// ---------- load raw ----------
function readRaw() {
  const files = fs.existsSync(RAW) ? fs.readdirSync(RAW) : [];
  const scoreboards = {};
  let standings = {};
  for (const f of files) {
    const j = JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
    if (f.startsWith('standings_')) {
      const slug = f.replace('standings_', '').replace('.json', '');
      standings[slug] = j;
    } else {
      const m = f.match(/^(.*)_(\d{8})\.json$/);
      if (!m) continue;
      scoreboards[m[1]] = scoreboards[m[1]] || {};
      scoreboards[m[1]][m[2]] = j;
    }
  }
  return { scoreboards, standings };
}

const TEAM_META = {}; // id -> {name, ar, abbr, logo}
function teamOf(t) {
  const id = String(t.id);
  if (!TEAM_META[id]) {
    TEAM_META[id] = {
      id,
      en: t.displayName || t.name,
      ar: NAMES[id] || t.displayName || t.name,
      abbr: t.abbreviation || '',
      logo: t.logo || t.logos?.[0]?.href || null,
    };
  }
  return id;
}

function buildMatches(scoreboards) {
  const out = [];
  const seen = new Set();
  for (const lg of LEAGUES) {
    const byDate = scoreboards[lg.slug] || {};
    for (const day of Object.keys(byDate)) {
      for (const e of byDate[day].events || []) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        const c = e.competitions[0];
        const home = c.competitors.find((x) => x.homeAway === 'home');
        const away = c.competitors.find((x) => x.homeAway === 'away');
        if (!home || !away) continue;
        const cp = cairoParts(e.date);
        const st = c.status?.type || {};
        const state = st.state || 'pre';
        const name = st.name || '';
        let statusLabel = '';
        if (state === 'pre') statusLabel = cp.time;
        else if (state === 'in') statusLabel = name === 'STATUS_HALFTIME' ? 'بين الشوطين' : (c.status.displayClock || 'مباشر');
        else statusLabel = STATUS_AR[name] || 'انتهت';
        out.push({
          id: e.id,
          league: lg.slug,
          dateKey: cp.dateKey,
          time: cp.time,
          dayName: arDayName(cp),
          dateLabel: arDate(cp),
          iso: e.date,
          state,
          statusName: name,
          statusLabel,
          live: state === 'in',
          home: { id: teamOf(home.team), score: state === 'pre' ? null : (home.score ?? null), winner: !!home.winner },
          away: { id: teamOf(away.team), score: state === 'pre' ? null : (away.score ?? null), winner: !!away.winner },
          venue: c.venue?.fullName || '',
          note: c.altGameNote || '',
        });
      }
    }
  }
  out.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));
  return out;
}

function buildStandings(standings) {
  const res = {};
  for (const lg of LEAGUES) {
    if (!lg.standings) continue;
    const j = standings[lg.slug];
    if (!j) continue;
    const entries = (j.children?.[0]?.standings?.entries) || [];
    const rows = entries.map((e, i) => {
      const stat = (n) => {
        const s = (e.stats || []).find((x) => x.name === n);
        return s ? s.value : null;
      };
      const teamId = teamOf(e.team);
      return {
        rank: stat('rank') ?? i + 1,
        team: teamId,
        played: stat('gamesPlayed'),
        wins: stat('wins'),
        ties: stat('ties'),
        losses: stat('losses'),
        gd: stat('pointDifferential'),
        pts: stat('points'),
        note: e.note?.description || '',
      };
    });
    rows.sort((a, b) => a.rank - b.rank);
    res[lg.slug] = rows;
  }
  return res;
}

// ---------- html ----------
const CSS = fs.readFileSync(path.join(ROOT, 'src', 'styles.css'), 'utf8');
const JS = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

(async () => {
  const { scoreboards, standings } = readRaw();
  const matches = buildMatches(scoreboards);
  const tables = buildStandings(standings);

  // league logos
  fs.mkdirSync(path.join(DIST, 'assets', 'logos'), { recursive: true });
  fs.mkdirSync(path.join(DIST, 'assets', 'leagues'), { recursive: true });
  for (const lg of LEAGUES) {
    const any = Object.values(scoreboards[lg.slug] || {})[0];
    const logos = any?.leagues?.[0]?.logos || [];
    const dark = logos.find((l) => (l.rel || []).includes('dark'));
    const def = logos.find((l) => (l.rel || []).includes('default'));
    const pick = dark || def;
    if (pick) await download(pick.href, path.join(DIST, 'assets', 'leagues', `${lg.slug}.png`));
  }
  let logos = 0, missing = [];
  for (const id of Object.keys(TEAM_META)) {
    const t = TEAM_META[id];
    if (!t.logo) { missing.push(id); continue; }
    const url = DARK_VARIANT.has(id) ? t.logo.replace('/500/', '/500-dark/') : t.logo;
    const ok = await download(url, path.join(DIST, 'assets', 'logos', `${id}.png`));
    if (ok) logos++; else missing.push(id);
  }

  const nowParts = cairoParts(new Date().toISOString());
  const todayKey = nowParts.dateKey;
  const teams = {};
  for (const id of Object.keys(TEAM_META)) {
    const t = TEAM_META[id];
    teams[id] = { ar: t.ar, en: t.en, abbr: t.abbr, mono: arabicMono(t.ar), logo: missing.includes(id) ? null : `${id}.png`, plate: PLATE.has(id) };
  }

  const data = {
    generatedAt: new Date().toISOString(),
    generatedAtCairo: `${nowParts.time}`,
    generatedDateCairo: arDate(nowParts),
    generatedWeekday: arDayName(nowParts),
    todayKey,
    leagues: LEAGUES.map((l) => ({
      slug: l.slug, ar: l.ar, country: l.country, short: l.short, order: l.order,
      standings: l.standings && tables[l.slug] ? tables[l.slug] : null,
      hasLogo: fs.existsSync(path.join(DIST, 'assets', 'leagues', `${l.slug}.png`)),
    })),
    matches,
    teams,
    source: 'ESPN',
  };

  const json = JSON.stringify(data);
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a1120">
<title>صوت الملعب — مباريات اليوم ونتائج أمس</title>
<link rel="stylesheet" href="assets/fonts/fonts.css">
<link rel="icon" href="assets/icons/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="assets/icons/icon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="assets/icons/icon-16.png">
<link rel="apple-touch-icon" sizes="180x180" href="assets/icons/icon-180.png">
<link rel="manifest" href="manifest.json">
<style>${CSS}</style>
</head>
<body>
<div id="app"></div>
<script id="app-data" type="application/json">${json}</script>
<script>${JS}</script>
</body>
</html>`;
  // app icons: the logo file the user supplied, exported at fixed sizes, copied in
  // from src/icons so a rebuild never loses them. No cropping or recolouring.
  const ICON_SRC = path.join(ROOT, 'src', 'icons');
  const ICON_DST = path.join(DIST, 'assets', 'icons');
  fs.mkdirSync(ICON_DST, { recursive: true });
  for (const f of fs.readdirSync(ICON_SRC)) fs.copyFileSync(path.join(ICON_SRC, f), path.join(ICON_DST, f));
  fs.writeFileSync(path.join(DIST, 'manifest.json'), JSON.stringify({
    name: 'صوت الملعب',
    short_name: 'صوت الملعب',
    lang: 'ar',
    dir: 'rtl',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#070d19',
    theme_color: '#070d19',
    icons: [
      { src: 'assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }, null, 2));

  fs.writeFileSync(path.join(DIST, 'index.html'), html);
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
  console.log(`matches=${matches.length} leagues=${LEAGUES.length} teams=${Object.keys(teams).length} logos=${logos} missingLogos=${missing.length} html=${(html.length / 1024).toFixed(0)}KB`);
  if (missing.length) console.log('missing logos:', missing.join(','));
})();
