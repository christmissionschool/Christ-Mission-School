// Vercel build: copy ONLY the public website files into vercel-public/.
// Mirrors PUBLIC_STATIC_FILES in server.js so server code, data and config are never published.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'vercel-public');
const files = [
  'index.html', 'about-us.html', 'academics.html', 'admissions.html', 'admission-status.html',
  'careers.html', 'careers-apply.html', 'contact.html', 'life-at-cms.html', 'news.html', 'our-mission.html',
  'payment.html', 'styles.css', 'script.js', 'favicon.ico', 'robots.txt', 'sitemap.xml',
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });

// Without a 404.html, unknown addresses return the home page with status 200.
fs.writeFileSync(
  path.join(out, '404.html'),
  `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex" />
  <title>Page not found — Christ Mission School, Purnea</title>
  <link rel="icon" href="/favicon.ico" />
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: Georgia, 'Times New Roman', serif; background: #f7f3ea; color: #13294b; text-align: center; padding: 24px; }
    h1 { font-size: 2rem; margin: 0 0 12px; }
    p { font-family: system-ui, sans-serif; margin: 0 0 24px; color: #4a5568; }
    a { display: inline-block; background: #13294b; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 999px; font-family: system-ui, sans-serif; }
  </style>
</head>
<body>
  <main>
    <h1>Page not found</h1>
    <p>The page you are looking for does not exist or has moved.</p>
    <a href="/">Go to the home page</a>
  </main>
</body>
</html>
`
);
// Blank page the Visual Page Editor writes its editing canvas into (served by Render too, at the same path).
// It must exist on this domain: the admin opened at www.…/admin loads it from here, not from Render.
fs.writeFileSync(
  path.join(out, 'studio-canvas.html'),
  '<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Studio canvas</title></head><body></body></html>'
);
console.log(`Copied ${files.length} files + assets/ + studio canvas to vercel-public/`);
