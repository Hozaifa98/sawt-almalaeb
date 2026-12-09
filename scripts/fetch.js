// Fetch ESPN scoreboards + standings into data/raw/*.json
// Free, no key. Undocumented endpoints: they can change without notice.
const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RAW = path.join(ROOT, 'data', 'raw');
const TZ = 'Africa/Cairo';

const LEAGUES = [
  { slug: 'eng.1', standings: true },
  { slug: 'esp.1', standings: true },
  { slug: 'uefa.champions', standings: false },
  // CAF plays in bursts (matchday, then two idle weeks), so it needs a longer
  // horizon than the domestic leagues or its page sits empty between rounds.
  { slug: 'caf.champions', standings: false, extraDays: 30 },
  { slug: 'ita.1', standings: true },
  { slug: 'ger.1', standings: true },
  { slug: 'fra.1', standings: true },
  { slug: 'uefa.europa', standings: false },
  { slug: 'tur.1', standings: true },
  { slug: 'ksa.1', standings: true },
];

function get(url) {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { 'user-agent': 'Mozilla/5.0' }, timeout: 25000 }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => resolve({ code: res.statusCode, body: d }));
    });
    req.on('error', () => resolve({ code: 0, body: '' }));
    req.on('timeout', () => { req.destroy(); resolve({ code: 0, body: '' }); });
  });
}

function todayKey() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).reduce((a, x) => (a[x.type] = x.value, a), {});
  return `${p.year}-${p.month}-${p.day}`;
}

function dayKey(offset) {
  const d = new Date(todayKey() + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

(async () => {
  fs.mkdirSync(RAW, { recursive: true });
  const baseDays = [];
  for (let i = -2; i <= 6; i++) baseDays.push(dayKey(i));

  const plan = LEAGUES.map((lg) => {
    const days = baseDays.slice();
    if (lg.extraDays) for (let i = 7; i <= lg.extraDays; i++) days.push(dayKey(i));
    return { lg, days };
  });

  // drop raw files outside each league's window so the build stays current
  const allowed = new Set();
  for (const p of plan) for (const d of p.days) allowed.add(`${p.lg.slug}_${d}.json`);
  for (const f of fs.readdirSync(RAW)) {
    if (/^.*_(\d{8})\.json$/.test(f) && !allowed.has(f)) fs.unlinkSync(path.join(RAW, f));
  }

  let ok = 0, fail = 0;
  for (const { lg, days } of plan) {
    for (const d of days) {
      const f = path.join(RAW, `${lg.slug}_${d}.json`);
      const { code, body } = await get(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg.slug}/scoreboard?dates=${d}`);
      if (code === 200 && body.length > 100) { fs.writeFileSync(f, body); ok++; } else { fail++; }
    }
    if (lg.standings) {
      const { code, body } = await get(`https://site.api.espn.com/apis/v2/sports/soccer/${lg.slug}/standings`);
      if (code === 200 && body.length > 100) { fs.writeFileSync(path.join(RAW, `standings_${lg.slug}.json`), body); ok++; } else { fail++; }
    }
  }
  console.log(`fetched ok=${ok} failed=${fail} leagues=${plan.length}`);
})();
