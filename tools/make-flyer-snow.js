/* Puts gently falling snow and a few twinkling stars over a finished flyer,
   for the animated header of a designed email.
   Usage: node tools/make-flyer-snow.js <flyer.jpg> <frames-dir> [size]
   then:  python3 tools/frames-to-gif.py <frames-dir> email/<name>.gif 110 255
   The first frame is the whole flyer with a little snow on it, because the
   older Outlook shows only that frame. Snow stays in the top 80% so the
   small print at the bottom is never covered. Each flake falls a whole
   number of screen-heights per loop, so the loop has no jump. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const [src, out, sizeArg] = process.argv.slice(2);
  if (!src || !out) { console.error('usage: make-flyer-snow.js <flyer.jpg> <frames-dir> [size]'); process.exit(1); }
  const N = Number(sizeArg || 640), FRAMES = 18;
  const img = 'data:image/jpeg;base64,' + fs.readFileSync(src).toString('base64');
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: N, height: N }, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    *{margin:0;padding:0}body{width:${N}px;height:${N}px;overflow:hidden;position:relative;background:#14213d}
    img{position:absolute;inset:0;width:${N}px;height:${N}px}
    #fx{position:absolute;inset:0}.s{position:absolute;border-radius:50%;background:#fff}
    .t{position:absolute;width:3px;height:3px;border-radius:50%;background:#fff;box-shadow:0 0 6px 2px rgba(255,255,255,.9)}
  </style></head><body><img src="${img}"><div id="fx"></div><script>
  window.draw = function(t){
    var rnd = function(i, k){ var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }, h = '', H = ${N} * 0.80;
    for (var i = 0; i < 46; i++){
      var loops = 1 + Math.floor(rnd(i, 2) * 2), y = ((rnd(i, 3) + t * loops) % 1) * (H + 20) - 10, r = (1.2 + rnd(i, 4) * 2.4) * ${N} / 640;
      var x = rnd(i, 1) * ${N} + Math.sin((t + rnd(i, 5)) * Math.PI * 2) * 8, fade = y > H - 40 ? Math.max(0, (H - y) / 40) : 1;
      h += '<div class="s" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + (r * 2).toFixed(1) + 'px;height:' + (r * 2).toFixed(1) + 'px;opacity:' + ((0.5 + rnd(i, 6) * 0.45) * fade).toFixed(2) + '"></div>';
    }
    for (var j = 0; j < 9; j++){   // stars in the night sky, each brightening and dimming once a loop
      var o = 0.5 + 0.5 * Math.sin((t + rnd(j, 21)) * Math.PI * 2);
      h += '<div class="t" style="left:' + (rnd(j, 22) * ${N}).toFixed(0) + 'px;top:' + (${N} * (0.04 + rnd(j, 23) * 0.30)).toFixed(0) + 'px;opacity:' + (o * o).toFixed(2) + '"></div>';
    }
    document.getElementById('fx').innerHTML = h;
  };</script></body></html>`);
  await p.waitForTimeout(500);
  for (let f = 0; f < FRAMES; f++) { await p.evaluate(t => window.draw(t), f / FRAMES); await p.screenshot({ path: path.join(out, 'f' + String(f).padStart(2, '0') + '.png') }); }
  await b.close(); console.log(FRAMES + ' frames, ' + N + 'px');
})();
