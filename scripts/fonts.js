// Download the Cairo webfont once into docs/assets/fonts and write a local @font-face sheet.
// Run once; the files are committed with the site so the page needs no third-party font call.
const https = require('https');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'docs', 'assets', 'fonts');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const CSS_URL = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400..800&display=swap';

function get(url, binary) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'user-agent': UA }, timeout: 25000 }, (res) => {
      if (res.statusCode !== 200) return reject(new Error(url + ' -> ' + res.statusCode));
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(binary ? Buffer.concat(chunks) : Buffer.concat(chunks).toString('utf8')));
    }).on('error', reject);
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const css = await get(CSS_URL, false);
  const blocks = css.split('@font-face').slice(1);
  let out = '';
  let n = 0;
  for (const b of blocks) {
    const url = (b.match(/url\((https:[^)]+)\)/) || [])[1];
    const range = (b.match(/unicode-range:\s*([^;]+);/) || [])[1] || '';
    const weight = (b.match(/font-weight:\s*([^;]+);/) || [])[1] || '400 800';
    const style = (b.match(/font-style:\s*([^;]+);/) || [])[1] || 'normal';
    if (!url) continue;
    const name = 'cairo-' + (n++) + '.woff2';
    const buf = await get(url, true);
    fs.writeFileSync(path.join(OUT, name), buf);
    out += `@font-face{font-family:'Cairo';font-style:${style};font-weight:${weight};font-display:swap;src:url(${name}) format('woff2');unicode-range:${range}}\n`;
  }
  fs.writeFileSync(path.join(OUT, 'fonts.css'), out);
  console.log('fonts:', n, 'files');
})();
