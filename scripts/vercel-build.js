// Vercel build: copy ONLY the public website files into vercel-public/.
// Mirrors PUBLIC_STATIC_FILES in server.js so server code, data and config are never published.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'vercel-public');
const files = [
  'index.html', 'about-us.html', 'academics.html', 'admissions.html', 'admission-status.html',
  'careers.html', 'careers-apply.html', 'life-at-cms.html', 'news.html', 'our-mission.html',
  'payment.html', 'styles.css', 'script.js', 'favicon.ico',
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
console.log(`Copied ${files.length} files + assets/ to vercel-public/`);
