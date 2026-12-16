// Regenerates the chifoumi arms (white shirt sleeve, beginner and expert robot arms)
// from the photo frames in client/src/assets/hands.
// Needs playwright and sharp (npm i -D playwright sharp); frames are written as lossless WebP. Usage: node tools/hands/arms.cjs tools/hands/arms.html client/src/assets/hands client/src/assets/hands
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('fs'), path = require('path');
const [, , page, handsDir, outDir] = process.argv.map((a, i) => (i > 1 ? path.resolve(a) : a));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.route('http://render.local/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.startsWith('/hands/')) return r.fulfill({ path: path.join(handsDir, path.basename(u.pathname)), contentType: 'image/png' });
    return r.fulfill({ path: page, contentType: 'text/html' });
  });
  await p.goto('http://render.local/');
  const out = await p.evaluate(() => window.run());
  for (const [k, v] of Object.entries(out)) {
    const [dir, name] = k.split('__'); fs.mkdirSync(path.join(outDir, dir), { recursive: true });
    await sharp(Buffer.from(v.split(',')[1], 'base64')).webp({ lossless: true, effort: 6 }).toFile(path.join(outDir, dir, name + '.webp'));
  }
  console.log(Object.keys(out).length, 'images'); await b.close();
})();
