/* The animated header for the litter box exchange email: the used box
   slides off the porch, a clean one slides in, and it sparkles.
   Usage: node tools/make-litter-hero.js <frames-dir>
   then:  python3 tools/frames-to-gif.py <frames-dir> email/litter-2026.gif 140 128
   The FIRST frame is the finished picture (the clean box, sparkling),
   because classic Outlook on Windows shows only that one. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const W = 600, H = 420, FRAMES = 28, SCALE = Number(process.env.HERO_SCALE || 1.5);
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'images', 'logo.png')).toString('base64');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:'Inter',Arial,sans-serif;background:#0B5A46}
  .sky{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 0%,#2FB58A 0%,#188663 36%,#0F6E56 70%,#0A4F3E 100%)}
  .logo{position:absolute;z-index:3;left:50%;top:12px;width:62px;height:62px;margin-left:-31px;border-radius:50%;background:#fff;box-shadow:0 3px 12px rgba(0,40,25,.4);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .logo img{width:55px;height:55px;object-fit:contain}
  .txt{position:absolute;z-index:3;left:0;right:0;top:82px;text-align:center;color:#fff}
  .small{font-size:9.5px;letter-spacing:.22em;font-weight:700;color:#FFE08A}
  .big{font-family:'Bitstream Charter','Caladea','DejaVu Serif',Georgia,serif;font-size:44px;font-style:italic;font-weight:700;line-height:1.05;margin-top:6px;text-shadow:0 3px 14px rgba(0,40,25,.5)}
  #pill{position:absolute;z-index:4;left:50%;top:154px;width:250px;margin-left:-125px;height:52px;border-radius:27px;background:#FFD23F;color:#0A4F3E;text-align:center;font-weight:900;font-size:27px;line-height:52px;box-shadow:0 5px 0 #D9A400,0 9px 18px rgba(0,30,20,.35)}
  #sub{position:absolute;z-index:4;left:0;right:0;top:218px;text-align:center;color:#EAFBF3;font-size:13.5px;font-weight:600}
  .porch{position:absolute;z-index:1;left:0;right:0;bottom:0;height:74px;background:#C9A77A;border-top:6px solid #A9865A}
  .plank{position:absolute;z-index:1;bottom:0;width:2px;height:68px;background:#B8956A}
  .mat{position:absolute;z-index:2;left:50%;bottom:54px;width:210px;margin-left:-105px;height:16px;border-radius:8px;background:#0A4F3E;opacity:.55}
  .box{position:absolute;z-index:3;bottom:62px;width:150px;height:64px}
  .box .rim{position:absolute;left:0;right:0;top:0;height:14px;border-radius:8px}
  .box .tub{position:absolute;left:8px;right:8px;top:10px;bottom:0;border-radius:0 0 14px 14px}
  .box .fill{position:absolute;left:14px;right:14px;top:4px;height:12px;border-radius:6px}
  .clean .rim{background:#7FD8F2}.clean .tub{background:#4DB8DA}.clean .fill{background:#FFFDF4}
  .used .rim{background:#9AA5A0}.used .tub{background:#7B8783}.used .fill{background:#A58F6C}
  .e{position:absolute;z-index:5;font-family:'Noto Color Emoji'}
  .tag{position:absolute;z-index:5;height:22px;border-radius:11px;background:#fff;color:#0F6E56;font-weight:900;font-size:11.5px;line-height:22px;padding:0 10px;box-shadow:0 2px 6px rgba(0,30,20,.35);white-space:nowrap}
</style></head><body>
  <div class="sky"></div><div class="porch"></div><div class="mat"></div>
  <div class="logo"><img src="${logo}"></div>
  <div class="txt"><div class="small">NEW FROM CL PROFESSIONAL PET SERVICES</div><div class="big">Litter Box Exchange</div></div>
  <div id="pill">From $20 a week</div><div id="sub"></div><div id="fx"></div>
<script>
  var W = ${W}, F = ${FRAMES}, C = W / 2 - 75;
  for (var k = 1; k < 8; k++){ var d = document.createElement('div'); d.className = 'plank'; d.style.left = (k * 75) + 'px'; document.body.appendChild(d); }
  var box = function(cls, x){ return '<div class="box ' + cls + '" style="left:' + x.toFixed(0) + 'px"><div class="tub"></div><div class="rim"></div><div class="fill"></div></div>'; };
  var ease = function(t){ return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); };
  /* 0-3 the finished picture; 4-9 the used box sits there; 10-17 it slides out left as the clean one slides in; 18-27 sparkles */
  window.draw = function(f){
    var h = '', sub = '', phase = f < 4 ? 'done' : f < 10 ? 'used' : f < 18 ? 'swap' : 'done';
    if (phase === 'used'){
      h += box('used', C);
      for (var i = 0; i < 3; i++) h += '<div class="e" style="left:' + (C + 30 + i * 38) + 'px;bottom:' + (122 + ((f + i) % 3) * 4) + 'px;font-size:15px;opacity:.85">\\ud83d\\udca8</div>';
      h += '<div class="tag" style="left:' + (C + 28) + 'px;bottom:146px;color:#7a5c00">Used box out</div>';
      sub = 'You set the used box on the porch';
    } else if (phase === 'swap'){
      var t = ease((f - 10) / 7);
      h += '<div style="opacity:' + (1 - t).toFixed(2) + '">' + box('used', C - t * 110) + '</div>' + box('clean', W + 20 - t * (W + 20 - C));
      sub = 'We swap it for a clean, filled one';
    } else {
      h += box('clean', C);
      var s = f < 4 ? f + 10 : f - 18;
      [[-14, 118, 20], [150, 120, 20], [164, 90, 14], [-24, 86, 15]].forEach(function(p, i){ var on = (s + i * 2) % 5; h += '<div class="e" style="left:' + (C + p[0]) + 'px;bottom:' + (p[1] + on) + 'px;font-size:' + (p[2] + (on === 2 ? 5 : 0)) + 'px;opacity:' + (on === 4 ? .45 : 1) + '">\\u2728</div>'; });
      h += '<div class="tag" style="left:' + (C + 22) + 'px;bottom:146px">Clean box in &#10003;</div>';
      sub = 'Clean box in. Used box out. Nobody comes inside.';
    }
    // the cat watches from the right and hops when the clean box lands
    var hop = phase === 'done' && f >= 18 && f < 21 ? [6, 10, 4][f - 18] : 0;
    h += '<div class="e" style="left:26px;bottom:' + (60 + hop) + 'px;font-size:46px">\\ud83d\\udc08</div>';
    h += '<div class="e" style="left:' + (W - 84) + 'px;bottom:60px;font-size:34px;z-index:2">\\ud83e\\udeb4</div>';
    document.getElementById('fx').innerHTML = h;
    document.getElementById('sub').textContent = sub;
    document.getElementById('pill').style.transform = (f === 18 || f === 0) ? 'scale(1.06)' : 'none';
  };
</script></body></html>`;
(async () => {
  const out = process.argv[2];
  if (!out) { console.error('usage: make-litter-hero.js <frames-dir>'); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await p.setContent(HTML); await p.waitForTimeout(400);
  for (let f = 0; f < FRAMES; f++) { await p.evaluate(n => window.draw(n), f); await p.screenshot({ path: path.join(out, 'f' + String(f).padStart(2, '0') + '.png') }); }
  await b.close(); console.log(FRAMES + ' frames in ' + out);
})();
