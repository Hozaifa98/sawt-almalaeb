// Build a throwaway copy of the page with one match flipped to "live",
// only to check how the live state renders. Not part of the deliverable.
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'docs');
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const m = html.match(/<script id="app-data" type="application\/json">([\s\S]*?)<\/script>/);
const data = JSON.parse(m[1]);
const target = data.matches.find((x) => x.league === 'uefa.champions' && x.dateKey === data.todayKey);
target.state = 'in';
target.live = true;
target.statusLabel = "63'";
target.home.score = '2';
target.away.score = '1';
data.matches[0].state = 'in';
html = html.replace(m[0], '<script id="app-data" type="application/json">' + JSON.stringify(data) + '</script>');
fs.writeFileSync(path.join(dir, '_live-test.html'), html);
console.log('wrote', target.home.id, target.away.id, target.statusLabel);
